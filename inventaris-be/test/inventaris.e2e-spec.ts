import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Inventaris API (e2e)', () => {
  const runId = randomUUID();
  const email = `e2e-${runId}@example.com`;
  const password = 'password123';
  const categoryName = `Kategori E2E ${runId}`;
  const sku = `SKU-${runId}`;

  let app: INestApplication<App>;
  let prisma: PrismaService;
  let accessToken = '';
  let categoryId = '';
  let productId = '';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.product.deleteMany({ where: { sku } });
      await prisma.category.deleteMany({ where: { name: categoryName } });
      await prisma.user.deleteMany({ where: { email } });
    }
    if (app) {
      await app.close();
    }
  });

  describe('proteksi & autentikasi', () => {
    it('GET /products tanpa token mengembalikan 401', async () => {
      await request(app.getHttpServer()).get('/products').expect(401);
    });

    it('GET /categories tanpa token mengembalikan 401', async () => {
      await request(app.getHttpServer()).get('/categories').expect(401);
    });

    it('POST /auth/register membuat user baru (201) tanpa menyertakan passwordHash', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email, password })
        .expect(201);

      expect(typeof res.body.accessToken).toBe('string');
      expect(res.body.user).toMatchObject({ email });
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(res.body).not.toHaveProperty('passwordHash');
    });

    it('POST /auth/register dengan email duplikat mengembalikan 409', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email, password })
        .expect(409);

      expect(res.body.message.message).toBe('Email sudah terdaftar');
    });

    it('POST /auth/register dengan password terlalu pendek mengembalikan 400', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: `short-${runId}@example.com`, password: '123' })
        .expect(400);
    });

    it('POST /auth/login dengan password salah mengembalikan 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: 'password-salah' })
        .expect(401);

      expect(res.body.message.message).toBe('Email atau password salah');
    });

    it('POST /auth/login dengan kredensial benar mengembalikan 200 dan accessToken', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password })
        .expect(200);

      expect(typeof res.body.accessToken).toBe('string');
      expect(res.body.user).toMatchObject({ email });
      accessToken = res.body.accessToken;
    });

    it('GET /products dengan token yang diubah mengembalikan 401', async () => {
      await request(app.getHttpServer())
        .get('/products')
        .set('Authorization', `Bearer ${accessToken}x`)
        .expect(401);
    });
  });

  describe('categories', () => {
    it('POST /categories dengan nama kosong mengembalikan 400', async () => {
      await request(app.getHttpServer())
        .post('/categories')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: '' })
        .expect(400);
    });

    it('POST /categories dengan nama valid mengembalikan 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/categories')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: categoryName })
        .expect(201);

      expect(res.body.name).toBe(categoryName);
      expect(typeof res.body.id).toBe('string');
      categoryId = res.body.id;
    });

    it('POST /categories dengan nama sama mengembalikan 409', async () => {
      await request(app.getHttpServer())
        .post('/categories')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: categoryName })
        .expect(409);
    });
  });

  describe('products', () => {
    it('POST /products dengan stok negatif mengembalikan 400', async () => {
      await request(app.getHttpServer())
        .post('/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Produk Negatif',
          sku: `NEG-${runId}`,
          price: 10000,
          stock: -1,
          categoryId,
        })
        .expect(400);
    });

    it('POST /products dengan field asing foo mengembalikan 400', async () => {
      await request(app.getHttpServer())
        .post('/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Produk Asing',
          sku: `FOO-${runId}`,
          price: 10000,
          stock: 5,
          categoryId,
          foo: 'bar',
        })
        .expect(400);
    });

    it('POST /products dengan kategori yang tidak ada mengembalikan 400', async () => {
      await request(app.getHttpServer())
        .post('/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Produk Kategori Hilang',
          sku: `NOCAT-${runId}`,
          price: 10000,
          stock: 5,
          categoryId: randomUUID(),
        })
        .expect(400);
    });

    it('POST /products dengan data valid (stock 3) mengembalikan 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: `Produk E2E ${runId}`,
          sku,
          price: 15000,
          stock: 3,
          minStock: 5,
          categoryId,
        })
        .expect(201);

      expect(res.body.sku).toBe(sku);
      expect(res.body.stock).toBe(3);
      expect(typeof res.body.id).toBe('string');
      productId = res.body.id;
    });

    it('POST /products dengan SKU sama mengembalikan 409', async () => {
      await request(app.getHttpServer())
        .post('/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Produk SKU Duplikat',
          sku,
          price: 15000,
          stock: 10,
          categoryId,
        })
        .expect(409);
    });

    it('GET /products mengembalikan array JSON yang memuat productId', async () => {
      const res = await request(app.getHttpServer())
        .get('/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.some((p: { id: string }) => p.id === productId)).toBe(
        true,
      );
    });

    it('GET /products?lowStock=true memuat productId saat stock <= minStock', async () => {
      const res = await request(app.getHttpServer())
        .get('/products?lowStock=true')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.some((p: { id: string }) => p.id === productId)).toBe(
        true,
      );
    });

    it('PATCH /products/:id mengubah stock menjadi 50 (200)', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/products/${productId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ stock: 50 })
        .expect(200);

      expect(res.body.stock).toBe(50);
    });

    it('GET /products?lowStock=true tidak lagi memuat productId setelah stock 50', async () => {
      const res = await request(app.getHttpServer())
        .get('/products?lowStock=true')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.some((p: { id: string }) => p.id === productId)).toBe(
        false,
      );
    });
  });

  describe('pagination (skip/take)', () => {
    it('GET /products?take=1 mengembalikan maksimal 1 produk', async () => {
      const res = await request(app.getHttpServer())
        .get('/products?take=1')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(1);
    });

    it('GET /products?categoryId=...&skip=0&take=1 memuat productId', async () => {
      const res = await request(app.getHttpServer())
        .get(`/products?categoryId=${categoryId}&skip=0&take=1`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].id).toBe(productId);
    });

    it('GET /products?categoryId=...&skip=1 mengembalikan array kosong', async () => {
      const res = await request(app.getHttpServer())
        .get(`/products?categoryId=${categoryId}&skip=1`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body).toEqual([]);
    });

    it('GET /products?take=101 mengembalikan 400', async () => {
      await request(app.getHttpServer())
        .get('/products?take=101')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(400);
    });

    it('GET /products?skip=-1 mengembalikan 400', async () => {
      await request(app.getHttpServer())
        .get('/products?skip=-1')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(400);
    });

    it('GET /products?take=abc mengembalikan 400', async () => {
      await request(app.getHttpServer())
        .get('/products?take=abc')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(400);
    });
  });

  describe('penghapusan', () => {
    it('DELETE /categories/:id saat masih dipakai produk mengembalikan 409', async () => {
      await request(app.getHttpServer())
        .delete(`/categories/${categoryId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(409);
    });

    it('DELETE /products/:id mengembalikan 204', async () => {
      await request(app.getHttpServer())
        .delete(`/products/${productId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(204);
    });

    it('GET /products/:id setelah dihapus mengembalikan 404', async () => {
      await request(app.getHttpServer())
        .get(`/products/${productId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);
    });

    it('DELETE /categories/:id setelah produk dihapus mengembalikan 204', async () => {
      await request(app.getHttpServer())
        .delete(`/categories/${categoryId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(204);
    });

    it('GET /categories/:id setelah dihapus mengembalikan 404', async () => {
      await request(app.getHttpServer())
        .get(`/categories/${categoryId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);
    });
  });
});
