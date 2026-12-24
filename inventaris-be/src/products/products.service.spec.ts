import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProductsService } from './products.service.js';

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('mock error', {
    code,
    clientVersion: 'test',
  });
}

describe('ProductsService', () => {
  let service: ProductsService;
  const minStockRef = { _ref: 'minStock' };
  let prisma: {
    product: {
      fields: { minStock: typeof minStockRef };
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prisma = {
      product: {
        fields: { minStock: minStockRef },
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [ProductsService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
  });

  describe('findAll', () => {
    it('menggunakan pagination default (skip 0, take 20) saat query kosong', async () => {
      const mockProducts = [
        { id: 'prod-1', name: 'Pulpen', stock: 10, minStock: 5 },
      ];
      prisma.product.findMany.mockResolvedValue(mockProducts);

      const result = await service.findAll({});

      expect(result).toEqual(mockProducts);
      expect(prisma.product.findMany).toHaveBeenCalledWith({
        where: {
          categoryId: undefined,
          name: undefined,
          stock: undefined,
        },
        include: { category: true },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
      });
    });

    it('meneruskan filter categoryId, search case-insensitive, dan pagination kustom', async () => {
      prisma.product.findMany.mockResolvedValue([]);

      await service.findAll({
        categoryId: 'cat-1',
        search: 'pulpen',
        skip: 10,
        take: 5,
      });

      expect(prisma.product.findMany).toHaveBeenCalledWith({
        where: {
          categoryId: 'cat-1',
          name: { contains: 'pulpen', mode: 'insensitive' },
          stock: undefined,
        },
        include: { category: true },
        orderBy: { createdAt: 'desc' },
        skip: 10,
        take: 5,
      });
    });

    it('meneruskan filter DB stock <= minStock saat lowStock true', async () => {
      prisma.product.findMany.mockResolvedValue([]);

      await service.findAll({ lowStock: true });

      expect(prisma.product.findMany).toHaveBeenCalledWith({
        where: {
          categoryId: undefined,
          name: undefined,
          stock: { lte: minStockRef },
        },
        include: { category: true },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
      });
    });

    it('meneruskan hasil database apa adanya tanpa filter JavaScript', async () => {
      const dbRows = [
        { id: 'prod-1', name: 'Aman', stock: 100, minStock: 5 },
      ];
      prisma.product.findMany.mockResolvedValue(dbRows);

      const result = await service.findAll({ lowStock: true });

      expect(result).toBe(dbRows);
    });
  });

  describe('findOne', () => {
    it('mengembalikan produk beserta kategori saat ditemukan', async () => {
      const product = {
        id: 'prod-1',
        name: 'Pulpen',
        category: { id: 'cat-1', name: 'Alat Tulis' },
      };
      prisma.product.findUnique.mockResolvedValue(product);

      const result = await service.findOne('prod-1');

      expect(result).toEqual(product);
      expect(prisma.product.findUnique).toHaveBeenCalledWith({
        where: { id: 'prod-1' },
        include: { category: true },
      });
    });

    it('melempar NotFoundException saat produk tidak ditemukan', async () => {
      prisma.product.findUnique.mockResolvedValue(null);

      await expect(service.findOne('tidak-ada')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    const dto = {
      name: 'Pulpen Hitam',
      sku: 'ATK-001',
      price: 5000,
      stock: 10,
      minStock: 5,
      categoryId: 'cat-1',
    };

    it('membuat produk baru beserta relasi kategori', async () => {
      const created = { id: 'prod-1', ...dto, category: { id: 'cat-1' } };
      prisma.product.create.mockResolvedValue(created);

      const result = await service.create(dto);

      expect(result).toEqual(created);
      expect(prisma.product.create).toHaveBeenCalledWith({
        data: dto,
        include: { category: true },
      });
    });

    it('mengubah error Prisma P2002 menjadi ConflictException', async () => {
      prisma.product.create.mockRejectedValue(prismaError('P2002'));

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });

    it('mengubah error Prisma P2003 menjadi BadRequestException', async () => {
      prisma.product.create.mockRejectedValue(prismaError('P2003'));

      await expect(service.create(dto)).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('memperbarui produk beserta relasi kategori', async () => {
      const updated = {
        id: 'prod-1',
        name: 'Pulpen Biru',
        category: { id: 'cat-1' },
      };
      prisma.product.update.mockResolvedValue(updated);

      const result = await service.update('prod-1', { name: 'Pulpen Biru' });

      expect(result).toEqual(updated);
      expect(prisma.product.update).toHaveBeenCalledWith({
        where: { id: 'prod-1' },
        data: { name: 'Pulpen Biru' },
        include: { category: true },
      });
    });

    it('mengubah error Prisma P2025 menjadi NotFoundException', async () => {
      prisma.product.update.mockRejectedValue(prismaError('P2025'));

      await expect(
        service.update('tidak-ada', { name: 'Pulpen Biru' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('menghapus produk berdasarkan id', async () => {
      prisma.product.delete.mockResolvedValue({ id: 'prod-1' });

      await service.remove('prod-1');

      expect(prisma.product.delete).toHaveBeenCalledWith({
        where: { id: 'prod-1' },
      });
    });

    it('mengubah error Prisma P2025 menjadi NotFoundException', async () => {
      prisma.product.delete.mockRejectedValue(prismaError('P2025'));

      await expect(service.remove('tidak-ada')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
