import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { validateEnv } from '../config/validate-env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService & validateEnv', () => {
  let service: AuthService;
  const users = new Map<
    string,
    { id: string; email: string; passwordHash: string }
  >();

  const prismaMock = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { email?: string } }) => {
        if (where.email) return users.get(where.email) ?? null;
        return null;
      }),
      create: vi.fn(
        async ({ data }: { data: { email: string; passwordHash: string } }) => {
          const user = {
            id: 'user-uuid-1',
            email: data.email,
            passwordHash: data.passwordHash,
          };
          users.set(user.email, user);
          return user;
        },
      ),
    },
  };

  const jwtMock = {
    sign: vi.fn(
      (payload: { sub: string; email: string }) =>
        `token:${payload.sub}:${payload.email}`,
    ),
  };

  beforeEach(async () => {
    users.clear();
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('validateEnv throws when JWT_SECRET is missing or blank', () => {
    expect(() => validateEnv({})).toThrow();
    expect(() => validateEnv({ JWT_SECRET: '   ' })).toThrow();
    expect(validateEnv({ JWT_SECRET: 'valid-secret' })).toEqual({
      JWT_SECRET: 'valid-secret',
    });
  });

  it('registers with normalized email and bcrypt password hash', async () => {
    const result = await service.register({
      email: '  Budi@Example.COM ',
      password: 'rahasia123',
    });

    expect(result).toEqual({
      accessToken: 'token:user-uuid-1:budi@example.com',
      user: { id: 'user-uuid-1', email: 'budi@example.com' },
    });

    const stored = users.get('budi@example.com');
    expect(stored).toBeDefined();
    expect(stored?.passwordHash).not.toBe('rahasia123');
    expect(await bcrypt.compare('rahasia123', stored!.passwordHash)).toBe(true);
  });

  it('throws ConflictException when registering duplicate email', async () => {
    await service.register({
      email: 'budi@example.com',
      password: 'rahasia123',
    });

    await expect(
      service.register({
        email: 'BUDI@example.com',
        password: 'rahasia123',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('logs in valid user and rejects wrong password or unknown email uniformly', async () => {
    await service.register({
      email: 'budi@example.com',
      password: 'rahasia123',
    });

    const loginRes = await service.login({
      email: '  BUDI@Example.com ',
      password: 'rahasia123',
    });
    expect(loginRes.user.email).toBe('budi@example.com');

    await expect(
      service.login({ email: 'budi@example.com', password: 'wrong' }),
    ).rejects.toThrow(new UnauthorizedException('Email atau password salah'));

    await expect(
      service.login({ email: 'tidakada@example.com', password: 'rahasia123' }),
    ).rejects.toThrow(new UnauthorizedException('Email atau password salah'));
  });
});
