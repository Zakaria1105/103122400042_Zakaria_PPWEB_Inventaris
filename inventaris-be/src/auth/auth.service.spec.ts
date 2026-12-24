import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
  };
  let jwtService: {
    sign: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
    };
    jwtService = {
      sign: vi.fn().mockReturnValue('signed-token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('melempar ConflictException dan tidak memanggil create jika email sudah terpakai', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'budi@example.com',
        passwordHash: 'hashed',
      });

      await expect(
        service.register({
          email: 'budi@example.com',
          password: 'password123',
        }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('menghash password dengan bcrypt dan menerbitkan JWT untuk user baru', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(
        async ({ data }: { data: { email: string; passwordHash: string } }) => ({
          id: 'user-1',
          email: data.email,
          passwordHash: data.passwordHash,
        }),
      );

      const result = await service.register({
        email: '  Budi@Example.COM ',
        password: 'password123',
      });

      expect(prisma.user.create).toHaveBeenCalledTimes(1);
      const createArg = prisma.user.create.mock.calls[0][0] as {
        data: { email: string; passwordHash: string };
      };
      expect(createArg.data.email).toBe('budi@example.com');
      expect(createArg.data.passwordHash).not.toBe('password123');
      expect(
        await bcrypt.compare('password123', createArg.data.passwordHash),
      ).toBe(true);

      expect(jwtService.sign).toHaveBeenCalledWith({
        sub: 'user-1',
        email: 'budi@example.com',
      });
      expect(result).toEqual({
        accessToken: 'signed-token',
        user: { id: 'user-1', email: 'budi@example.com' },
      });
    });
  });

  describe('login', () => {
    it('melempar UnauthorizedException jika user tidak ditemukan', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'tidakada@example.com',
          password: 'password123',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('melempar UnauthorizedException dan tidak memanggil jwtService.sign jika password salah', async () => {
      const passwordHash = await bcrypt.hash('password-benar', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'budi@example.com',
        passwordHash,
      });

      await expect(
        service.login({
          email: 'budi@example.com',
          password: 'password-salah',
        }),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtService.sign).not.toHaveBeenCalled();
    });

    it('mengembalikan accessToken dan user saat kredensial benar', async () => {
      const passwordHash = await bcrypt.hash('password-benar', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'budi@example.com',
        passwordHash,
      });

      const result = await service.login({
        email: '  BUDI@Example.com ',
        password: 'password-benar',
      });

      expect(jwtService.sign).toHaveBeenCalledWith({
        sub: 'user-1',
        email: 'budi@example.com',
      });
      expect(result).toEqual({
        accessToken: 'signed-token',
        user: { id: 'user-1', email: 'budi@example.com' },
      });
    });
  });
});
