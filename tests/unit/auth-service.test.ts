import { describe, expect, it } from 'vitest';

import { InMemoryUserRepository } from '@/server/repositories/user-repository';
import { AuthService } from '@/server/services/auth-service';

function createService(): AuthService {
  const repository = new InMemoryUserRepository(
    () => 'c3479ccd-914d-4db9-a58b-843c078fe711',
    () => new Date('2026-07-27T08:00:00.000Z'),
  );

  return new AuthService(repository, {
    hash: (password) => Promise.resolve(`hashed:${password}`),
    verify: (passwordHash, password) =>
      Promise.resolve(passwordHash === `hashed:${password}`),
    invalidHash: 'hashed:invalid-placeholder',
  });
}

describe('AuthService', () => {
  it('registers and authenticates a user without returning raw passwords', async () => {
    const service = createService();
    const user = await service.register({
      email: 'user@example.com',
      password: 'password-123',
    });

    expect(user).toMatchObject({
      email: 'user@example.com',
      passwordHash: 'hashed:password-123',
    });
    await expect(
      service.login({
        email: 'user@example.com',
        password: 'password-123',
      }),
    ).resolves.toMatchObject({ id: user.id });
  });

  it('maps duplicate email and invalid credentials to public errors', async () => {
    const service = createService();
    const command = {
      email: 'user@example.com',
      password: 'password-123',
    };

    await service.register(command);
    await expect(service.register(command)).rejects.toMatchObject({
      code: 'EMAIL_ALREADY_REGISTERED',
      status: 409,
    });
    await expect(
      service.login({ ...command, password: 'wrong-password' }),
    ).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
      status: 401,
    });
  });
});
