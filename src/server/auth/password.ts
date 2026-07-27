import { argon2id, hash as argon2Hash, verify as argon2Verify } from 'argon2';

export const invalidPasswordHash =
  '$argon2id$v=19$m=65536,p=4,t=3$abyJPzJFLpo0UNYbjlqySA$axnivBE1XjVzjO7UjcwiGcNHiDqvNP9LtxkxfG5kMrQ';

export function hashPassword(password: string): Promise<string> {
  return argon2Hash(password, { type: argon2id });
}

export function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  return argon2Verify(passwordHash, password);
}
