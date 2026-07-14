import { z } from 'zod';
import { describe, expect, it } from 'vitest';

import { AppError } from '@/server/errors/app-error';
import { parseInput } from '@/server/schemas/input';

describe('parseInput', () => {
  const schema = z.object({ name: z.string().min(1) });

  it('returns validated input', () => {
    expect(parseInput(schema, { name: 'agent' })).toEqual({ name: 'agent' });
  });

  it('maps Zod failures to a public application error', () => {
    expect(() => parseInput(schema, { name: '' })).toThrowError(AppError);
  });
});
