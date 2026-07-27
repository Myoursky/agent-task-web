import { describe, expect, it } from 'vitest';

import {
  createTaskInputSchema,
  createTaskResponseSchema,
} from '@/server/schemas/task';

describe('task schemas', () => {
  it('normalizes valid create-task input', () => {
    expect(
      createTaskInputSchema.parse({
        title: '  学习 Node.js  ',
        priority: 'high',
      }),
    ).toEqual({
      title: '学习 Node.js',
      priority: 'high',
    });
  });

  it.each([
    { title: '', priority: 'high' },
    { title: '学习 Node.js', priority: 'urgent' },
    { title: '学习 Node.js', priority: 'high', internal: true },
  ])('rejects invalid create-task input: %o', (input) => {
    expect(createTaskInputSchema.safeParse(input).success).toBe(false);
  });

  it('defines the public success response contract', () => {
    expect(
      createTaskResponseSchema.safeParse({
        data: {
          id: 'c3479ccd-914d-4db9-a58b-843c078fe711',
          title: '学习 Node.js',
          priority: 'high',
          createdAt: '2026-07-27T08:00:00.000Z',
        },
        requestId: '550e8400-e29b-41d4-a716-446655440000',
      }).success,
    ).toBe(true);
  });
});
