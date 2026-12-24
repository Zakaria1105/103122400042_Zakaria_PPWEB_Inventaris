import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ParsedProduct } from './interfaces/parsed-product.interface.js';

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        thought?: boolean;
      }>;
    };
  }>;
}

const PLACEHOLDER_API_KEY = 'GANTI_DENGAN_API_KEY_GEMINI_ANDA';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly apiKey: string;
  private readonly model: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.apiKey = (
      this.configService.get<string>('GEMINI_API_KEY') ?? ''
    ).trim();
    this.model =
      this.configService.get<string>('GEMINI_MODEL')?.trim() ||
      DEFAULT_GEMINI_MODEL;
  }

  async parseProduct(text: string): Promise<ParsedProduct> {
    if (!this.apiKey || this.apiKey === PLACEHOLDER_API_KEY) {
      throw new BadGatewayException('GEMINI_API_KEY belum diset di server');
    }

    const categories = await this.prisma.category.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });

    const categoryLines =
      categories.length > 0
        ? categories.map((c) => `- id: "${c.id}", name: "${c.name}"`).join('\n')
        : '(tidak ada kategori tersedia)';

    const systemPrompt = [
      'Anda adalah asisten ekstraksi data produk untuk aplikasi inventaris toko.',
      'Ekstrak kalimat bebas dari pengguna menjadi JSON murni tanpa teks lain, tanpa komentar, dan tanpa markdown.',
      'Gunakan skema JSON persis seperti berikut:',
      '{"name": string, "sku": string | null, "description": string | null, "price": number | null, "stock": number | null, "minStock": number | null, "categoryId": string | null}',
      'Ketentuan:',
      '- Jika informasi untuk suatu field tidak disebutkan, isi null.',
      '- price, stock, dan minStock harus berupa angka non-negatif (angka rupiah penuh untuk price).',
      '- Untuk categoryId, HANYA pilih id yang ada di daftar kategori berikut jika cocok; jika tidak ada yang cocok, isi null.',
      'Daftar kategori yang tersedia:',
      categoryLines,
    ].join('\n');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0,
          },
        }),
      });
    } catch (error) {
      this.logger.error(
        `Gagal menghubungi Gemini API: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new BadGatewayException('Gagal menghubungi layanan AI');
    }

    if (!response.ok) {
      this.logger.error(
        `Gemini API merespons dengan status HTTP ${response.status}`,
      );
      throw new BadGatewayException(
        'Layanan AI sedang bermasalah, coba lagi nanti',
      );
    }

    let body: GeminiGenerateContentResponse;
    try {
      body = (await response.json()) as GeminiGenerateContentResponse;
    } catch {
      this.logger.warn('Gagal membaca body JSON dari Gemini API');
      throw new BadGatewayException(
        'Layanan AI membalas format yang tidak terduga',
      );
    }

    const parts = body.candidates?.[0]?.content?.parts ?? [];
    const rawContent =
      parts.find((part) => !part.thought && typeof part.text === 'string')
        ?.text ?? parts[0]?.text;
    if (typeof rawContent !== 'string' || !rawContent.trim()) {
      throw new BadGatewayException('Layanan AI tidak mengembalikan hasil');
    }

    return this.normalize(
      rawContent,
      text,
      new Set(categories.map((c) => c.id)),
    );
  }

  private normalize(
    rawContent: string,
    fallbackName: string,
    validCategoryIds: Set<string>,
  ): ParsedProduct {
    const cleaned = rawContent
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      this.logger.warn('Output Gemini tidak dapat diparse sebagai JSON');
      throw new BadGatewayException(
        'Layanan AI membalas format yang tidak terduga',
      );
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      this.logger.warn('Output Gemini bukan objek JSON');
      throw new BadGatewayException(
        'Layanan AI membalas format yang tidak terduga',
      );
    }

    const data = parsed as Record<string, unknown>;

    const rawName = typeof data.name === 'string' ? data.name.trim() : '';
    const name = (rawName || fallbackName.trim()).slice(0, 100);

    const rawSku = typeof data.sku === 'string' ? data.sku.trim() : '';
    const sku = rawSku ? rawSku.toUpperCase().slice(0, 50) : undefined;

    const rawDescription =
      typeof data.description === 'string' ? data.description.trim() : '';
    const description = rawDescription || undefined;

    const price = this.toNonNegativeInt(data.price);
    const stock = this.toNonNegativeInt(data.stock);
    const minStock = this.toNonNegativeInt(data.minStock);

    const categoryId =
      typeof data.categoryId === 'string' &&
      validCategoryIds.has(data.categoryId)
        ? data.categoryId
        : undefined;

    const result: ParsedProduct = { name };
    if (sku !== undefined) result.sku = sku;
    if (description !== undefined) result.description = description;
    if (price !== undefined) result.price = price;
    if (stock !== undefined) result.stock = stock;
    if (minStock !== undefined) result.minStock = minStock;
    if (categoryId !== undefined) result.categoryId = categoryId;

    return result;
  }

  private toNonNegativeInt(value: unknown): number | undefined {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      return Math.round(value);
    }
    return undefined;
  }
}
