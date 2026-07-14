import { describe, expect, it } from 'vitest';

import { parseEnv } from '@/server/config/env';

describe('parseEnv', () => {
  it('applies safe defaults', () => {
    expect(parseEnv({})).toEqual({
      LOG_LEVEL: 'info',
      NODE_ENV: 'development',
    });
  });

  it('rejects unsupported values', () => {
    expect(() => parseEnv({ LOG_LEVEL: 'verbose' })).toThrow(
      'Invalid environment variables',
    );
  });
});
