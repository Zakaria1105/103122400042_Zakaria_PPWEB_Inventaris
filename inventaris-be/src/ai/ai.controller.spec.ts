import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';

describe('AiController', () => {
  let controller: AiController;
  let aiService: {
    parseProduct: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    aiService = {
      parseProduct: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AiController],
      providers: [{ provide: AiService, useValue: aiService }],
    }).compile();

    controller = module.get<AiController>(AiController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('meneruskan dto.text ke AiService.parseProduct dan mengembalikan hasilnya', async () => {
    const parsed = {
      name: 'Indomie Goreng',
      sku: 'IND-001',
      price: 3500,
      stock: 50,
      minStock: 10,
      categoryId: 'cat-1',
    };
    aiService.parseProduct.mockResolvedValue(parsed);

    const text =
      'Tambah Indomie Goreng stok 50 harga 3500 kategori makanan, sku IND-001, stok minimum 10';
    const result = await controller.parseProduct({ text });

    expect(aiService.parseProduct).toHaveBeenCalledWith(text);
    expect(result).toEqual(parsed);
  });

  it('dilindungi oleh JwtAuthGuard di level controller', () => {
    const guards = new Reflector().get<unknown[]>('__guards__', AiController);

    expect(guards).toEqual([JwtAuthGuard]);
  });
});
