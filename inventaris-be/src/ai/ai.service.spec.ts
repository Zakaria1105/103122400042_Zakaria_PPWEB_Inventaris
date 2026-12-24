import { BadGatewayException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { AiService } from './ai.service.js';

function createGeminiResponse(text: string) {
  return {
    ok: true,
    status: 200,
    json: vi.fn().mockResolvedValue({
      candidates: [
        {
          content: {
            parts: [{ text }],
          },
        },
      ],
    }),
  };
}

describe('AiService', () => {
  let prisma: {
    category: {
      findMany: ReturnType<typeof vi.fn>;
    };
  };

  async function buildService(env: Record<string, string | undefined>) {
    const configService = {
      get: vi.fn((key: string) => env[key]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: ConfigService, useValue: configService },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    return module.get<AiService>(AiService);
  }

  beforeEach(() => {
    prisma = {
      category: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'cat-makanan', name: 'Makanan' },
          { id: 'cat-minuman', name: 'Minuman' },
        ]),
      },
    };
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('melempar BadGatewayException saat GEMINI_API_KEY kosong', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = await buildService({ GEMINI_API_KEY: '   ' });

    await expect(service.parseProduct('Tambah Indomie')).rejects.toThrow(
      new BadGatewayException('GEMINI_API_KEY belum diset di server'),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('melempar BadGatewayException saat GEMINI_API_KEY masih placeholder', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = await buildService({
      GEMINI_API_KEY: 'GANTI_DENGAN_API_KEY_GEMINI_ANDA',
    });

    await expect(service.parseProduct('Tambah Indomie')).rejects.toThrow(
      new BadGatewayException('GEMINI_API_KEY belum diset di server'),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('mengembalikan ParsedProduct ter-normalize dan mengirim header x-goog-api-key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createGeminiResponse(
        JSON.stringify({
          name: '  Indomie Goreng  ',
          sku: ' ind-001 ',
          description: ' Mi instan rasa original ',
          price: 3500,
          stock: 50,
          minStock: 10,
          categoryId: 'cat-makanan',
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const service = await buildService({
      GEMINI_API_KEY: 'test-gemini-key',
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
    });

    const result = await service.parseProduct(
      'Tambah Indomie Goreng stok 50 harga 3500 kategori makanan, sku IND-001, stok minimum 10',
    );

    expect(result).toEqual({
      name: 'Indomie Goreng',
      sku: 'IND-001',
      description: 'Mi instan rasa original',
      price: 3500,
      stock: 50,
      minStock: 10,
      categoryId: 'cat-makanan',
    });

    expect(prisma.category.findMany).toHaveBeenCalledWith({
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    );
    expect(url).not.toContain('?key=');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      'x-goog-api-key': 'test-gemini-key',
    });
  });

  it('mensanitasi nilai halusinasi dan memakai fallback yang valid', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createGeminiResponse(
        JSON.stringify({
          name: '',
          sku: '   ',
          description: '',
          price: -500,
          stock: 'banyak',
          minStock: 2.6,
          categoryId: 'id-palsu',
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const service = await buildService({
      GEMINI_API_KEY: 'test-gemini-key',
    });

    const result = await service.parseProduct('Kopi Susu Botol');

    expect(result.name).toBe('Kopi Susu Botol');
    expect(result.sku).toBeUndefined();
    expect(result.description).toBeUndefined();
    expect(result.price).toBeUndefined();
    expect(result.stock).toBeUndefined();
    expect(result.minStock).toBe(3);
    expect(result.categoryId).toBeUndefined();
  });

  it('membersihkan markdown code fence sebelum parse JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createGeminiResponse(
        '```json\n{"name":"Teh Kotak","sku":"tk-01","description":null,"price":4000,"stock":20,"minStock":5,"categoryId":"cat-minuman"}\n```',
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const service = await buildService({
      GEMINI_API_KEY: 'test-gemini-key',
    });

    const result = await service.parseProduct('Teh Kotak 4000');

    expect(result).toEqual({
      name: 'Teh Kotak',
      sku: 'TK-01',
      price: 4000,
      stock: 20,
      minStock: 5,
      categoryId: 'cat-minuman',
    });
  });

  it('melempar BadGatewayException saat Gemini API membalas HTTP 500', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    });
    vi.stubGlobal('fetch', fetchMock);

    const service = await buildService({
      GEMINI_API_KEY: 'test-gemini-key',
    });

    await expect(service.parseProduct('Tambah Teh Botol')).rejects.toThrow(
      new BadGatewayException('Layanan AI sedang bermasalah, coba lagi nanti'),
    );
  });

  it('melempar BadGatewayException saat gagal menghubungi Gemini API (network error)', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);

    const service = await buildService({
      GEMINI_API_KEY: 'test-gemini-key',
    });

    await expect(service.parseProduct('Tambah Teh Botol')).rejects.toThrow(
      new BadGatewayException('Gagal menghubungi layanan AI'),
    );
  });

  it('melempar BadGatewayException saat Gemini API membalas JSON rusak', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(createGeminiResponse('{ rusak bukan json'));
    vi.stubGlobal('fetch', fetchMock);

    const service = await buildService({
      GEMINI_API_KEY: 'test-gemini-key',
    });

    await expect(service.parseProduct('Tambah Teh Botol')).rejects.toThrow(
      new BadGatewayException('Layanan AI membalas format yang tidak terduga'),
    );
  });
});
