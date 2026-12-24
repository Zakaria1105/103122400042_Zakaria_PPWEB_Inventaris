import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';

describe('ProductsController', () => {
  let controller: ProductsController;
  let productsService: {
    findAll: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    productsService = {
      findAll: vi.fn(),
      findOne: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [{ provide: ProductsService, useValue: productsService }],
    }).compile();

    controller = module.get<ProductsController>(ProductsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('meneruskan query findAll ke ProductsService dan mengembalikan hasilnya', async () => {
    const query = { categoryId: 'cat-1', search: 'pulpen', lowStock: true };
    const products = [{ id: 'prod-1', name: 'Pulpen' }];
    productsService.findAll.mockResolvedValue(products);

    const result = await controller.findAll(query);

    expect(productsService.findAll).toHaveBeenCalledWith(query);
    expect(result).toEqual(products);
  });

  it('meneruskan id pada remove ke ProductsService', async () => {
    productsService.remove.mockResolvedValue(undefined);

    const result = await controller.remove('prod-1');

    expect(productsService.remove).toHaveBeenCalledWith('prod-1');
    expect(result).toBeUndefined();
  });

  it('dilindungi oleh JwtAuthGuard di level controller', () => {
    const guards = new Reflector().get<unknown[]>(
      '__guards__',
      ProductsController,
    );

    expect(guards).toEqual([JwtAuthGuard]);
  });
});
