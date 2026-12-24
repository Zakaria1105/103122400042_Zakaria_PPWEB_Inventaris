import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CategoriesController } from './categories.controller.js';
import { CategoriesService } from './categories.service.js';

describe('CategoriesController', () => {
  let controller: CategoriesController;
  let categoriesService: {
    findAll: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    categoriesService = {
      findAll: vi.fn(),
      findOne: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CategoriesController],
      providers: [
        { provide: CategoriesService, useValue: categoriesService },
      ],
    }).compile();

    controller = module.get<CategoriesController>(CategoriesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('meneruskan findAll ke CategoriesService dan mengembalikan hasilnya', async () => {
    const categories = [{ id: 'cat-1', name: 'Alat Tulis' }];
    categoriesService.findAll.mockResolvedValue(categories);

    const result = await controller.findAll();

    expect(categoriesService.findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual(categories);
  });

  it('meneruskan argumen create ke CategoriesService dan mengembalikan hasilnya', async () => {
    const dto = { name: 'Elektronik' };
    const created = { id: 'cat-2', name: 'Elektronik' };
    categoriesService.create.mockResolvedValue(created);

    const result = await controller.create(dto);

    expect(categoriesService.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual(created);
  });

  it('dilindungi oleh JwtAuthGuard di level controller', () => {
    const guards = new Reflector().get<unknown[]>(
      '__guards__',
      CategoriesController,
    );

    expect(guards).toEqual([JwtAuthGuard]);
  });
});
