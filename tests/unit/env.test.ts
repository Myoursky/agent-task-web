import { describe, expect, it } from 'vitest';

import { parseEnv } from '@/server/config/env';

const requiredEnv = {
  DATABASE_URL: 'postgresql://app:secret@localhost:5432/app',
  SESSION_SECRET: 'unit-test-session-secret-at-least-32-characters',
};

describe('parseEnv', () => {
  it('applies defaults only to non-sensitive settings', () => {
    expect(parseEnv(requiredEnv)).toEqual({
      DATABASE_URL: requiredEnv.DATABASE_URL,
      LOG_LEVEL: 'info',
      NODE_ENV: 'development',
      SESSION_SECRET: requiredEnv.SESSION_SECRET,
      SESSION_TTL_SECONDS: 604800,
    });
  });

  it('rejects unsupported values', () => {
    expect(() => parseEnv({ ...requiredEnv, LOG_LEVEL: 'verbose' })).toThrow(
      'Invalid environment variables',
    );
  });

  it('requires a database URL', () => {
    expect(() =>
      parseEnv({ SESSION_SECRET: requiredEnv.SESSION_SECRET }),
    ).toThrow('DATABASE_URL');
  });

  it('requires a session secret', () => {
    expect(() => parseEnv({ DATABASE_URL: requiredEnv.DATABASE_URL })).toThrow(
      'SESSION_SECRET',
    );
  });

  it('requires a dedicated database URL in test', () => {
    expect(() => parseEnv({ ...requiredEnv, NODE_ENV: 'test' })).toThrow(
      'TEST_DATABASE_URL',
    );
  });

  it('accepts a dedicated test database URL in test', () => {
    const testDatabaseUrl = 'postgresql://app:secret@localhost:5433/app_test';

    expect(
      parseEnv({
        NODE_ENV: 'test',
        SESSION_SECRET: requiredEnv.SESSION_SECRET,
        TEST_DATABASE_URL: testDatabaseUrl,
      }),
    ).toEqual({
      LOG_LEVEL: 'info',
      NODE_ENV: 'test',
      SESSION_SECRET: requiredEnv.SESSION_SECRET,
      SESSION_TTL_SECONDS: 604800,
      TEST_DATABASE_URL: testDatabaseUrl,
    });
  });
});
