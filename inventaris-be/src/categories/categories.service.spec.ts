import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { CategoriesService } from './categories.service.js';

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('mock error', {
    code,
    clientVersion: 'test',
  });
}

describe('CategoriesService', () => {
  let service: CategoriesService;
  let prisma: {
    category: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    product: {
      count: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prisma = {
      category: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      product: {
        count: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<CategoriesService>(CategoriesService);
  });

  describe('findAll', () => {
    it('mengembalikan daftar kategori terurut nama ascending beserta jumlah produk', async () => {
      const mockCategories = [
        { id: 'cat-1', name: 'Alat Tulis', _count: { products: 2 } },
        { id: 'cat-2', name: 'Elektronik', _count: { products: 5 } },
      ];
      prisma.category.findMany.mockResolvedValue(mockCategories);

      const result = await service.findAll();

      expect(result).toEqual(mockCategories);
      expect(prisma.category.findMany).toHaveBeenCalledWith({
        orderBy: { name: 'asc' },
        include: { _count: { select: { products: true } } },
      });
    });
  });

  describe('findOne', () => {
    it('mengembalikan kategori saat ditemukan', async () => {
      const category = { id: 'cat-1', name: 'Elektronik' };
      prisma.category.findUnique.mockResolvedValue(category);

      const result = await service.findOne('cat-1');

      expect(result).toEqual(category);
      expect(prisma.category.findUnique).toHaveBeenCalledWith({
        where: { id: 'cat-1' },
      });
    });

    it('melempar NotFoundException saat kategori tidak ditemukan', async () => {
      prisma.category.findUnique.mockResolvedValue(null);

      await expect(service.findOne('tidak-ada')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('membuat kategori baru saat data valid', async () => {
      const created = { id: 'cat-1', name: 'Minuman' };
      prisma.category.create.mockResolvedValue(created);

      const result = await service.create({ name: 'Minuman' });

      expect(result).toEqual(created);
      expect(prisma.category.create).toHaveBeenCalledWith({
        data: { name: 'Minuman' },
      });
    });

    it('mengubah error Prisma P2002 menjadi ConflictException', async () => {
      prisma.category.create.mockRejectedValue(prismaError('P2002'));

      await expect(service.create({ name: 'Minuman' })).rejects.toThrow(
        ConflictException,
      );
    });

    it('melempar ulang error non-Prisma tanpa mengubahnya', async () => {
      const unexpectedError = new Error('koneksi terputus');
      prisma.category.create.mockRejectedValue(unexpectedError);

      await expect(service.create({ name: 'Minuman' })).rejects.toThrow(
        unexpectedError,
      );
    });
  });

  describe('update', () => {
    it('memperbarui kategori saat ditemukan', async () => {
      const updated = { id: 'cat-1', name: 'Minuman Dingin' };
      prisma.category.update.mockResolvedValue(updated);

      const result = await service.update('cat-1', { name: 'Minuman Dingin' });

      expect(result).toEqual(updated);
      expect(prisma.category.update).toHaveBeenCalledWith({
        where: { id: 'cat-1' },
        data: { name: 'Minuman Dingin' },
      });
    });

    it('mengubah error Prisma P2025 menjadi NotFoundException', async () => {
      prisma.category.update.mockRejectedValue(prismaError('P2025'));

      await expect(
        service.update('tidak-ada', { name: 'Baru' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('melempar ConflictException dan tidak memanggil delete jika kategori masih dipakai produk', async () => {
      prisma.product.count.mockResolvedValue(3);

      await expect(service.remove('cat-1')).rejects.toThrow(ConflictException);
      expect(prisma.product.count).toHaveBeenCalledWith({
        where: { categoryId: 'cat-1' },
      });
      expect(prisma.category.delete).not.toHaveBeenCalled();
    });

    it('menghapus kategori jika tidak ada produk yang memakainya', async () => {
      prisma.product.count.mockResolvedValue(0);
      prisma.category.delete.mockResolvedValue({ id: 'cat-1' });

      await service.remove('cat-1');

      expect(prisma.product.count).toHaveBeenCalledWith({
        where: { categoryId: 'cat-1' },
      });
      expect(prisma.category.delete).toHaveBeenCalledWith({
        where: { id: 'cat-1' },
      });
    });

    it('mengubah error Prisma P2025 menjadi NotFoundException', async () => {
      prisma.product.count.mockResolvedValue(0);
      prisma.category.delete.mockRejectedValue(prismaError('P2025'));

      await expect(service.remove('tidak-ada')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
