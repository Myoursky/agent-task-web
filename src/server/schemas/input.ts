import type { z } from 'zod';

import { AppError } from '@/server/errors/app-error';

export function parseInput<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: '请求参数校验失败',
      status: 400,
      details: result.error.flatten(),
    });
  }

  return result.data;
}
