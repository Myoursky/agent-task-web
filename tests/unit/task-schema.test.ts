import { describe, expect, it } from 'vitest';

import {
  createTaskInputSchema,
  encodeTaskCursor,
  listTasksQuerySchema,
  taskListResponseSchema,
  updateTaskInputSchema,
} from '@/server/schemas/task';

describe('task schemas', () => {
  it('normalizes input and applies a default priority', () => {
    expect(
      createTaskInputSchema.parse({
        title: '  学习 Node.js  ',
        description: '  完成 API 练习  ',
      }),
    ).toEqual({
      title: '学习 Node.js',
      description: '完成 API 练习',
      priority: 'medium',
    });
  });

  it.each([
    { title: '' },
    { title: '学习 Node.js', priority: 'urgent' },
    { title: '学习 Node.js', internal: true },
  ])('rejects invalid create-task input: %o', (input) => {
    expect(createTaskInputSchema.safeParse(input).success).toBe(false);
  });

  it('requires at least one mutable field for updates', () => {
    expect(updateTaskInputSchema.safeParse({}).success).toBe(false);
    expect(updateTaskInputSchema.safeParse({ description: null }).success).toBe(
      true,
    );
  });

  it('validates cursor pagination query parameters', () => {
    const cursor = encodeTaskCursor({
      createdAt: new Date('2026-07-27T08:00:00.000Z'),
      id: 'c3479ccd-914d-4db9-a58b-843c078fe711',
    });

    expect(
      listTasksQuerySchema.parse({
        cursor,
        limit: '10',
        status: 'pending',
      }),
    ).toEqual({
      cursor: {
        createdAt: '2026-07-27T08:00:00.000Z',
        id: 'c3479ccd-914d-4db9-a58b-843c078fe711',
      },
      limit: 10,
      status: 'pending',
    });
    expect(listTasksQuerySchema.safeParse({ cursor: 'invalid' }).success).toBe(
      false,
    );
  });

  it('defines the list response DTO without internal user fields', () => {
    expect(
      taskListResponseSchema.safeParse({
        data: [
          {
            id: 'c3479ccd-914d-4db9-a58b-843c078fe711',
            title: '学习 Node.js',
            description: null,
            priority: 'high',
            status: 'pending',
            createdAt: '2026-07-27T08:00:00.000Z',
            updatedAt: '2026-07-27T08:00:00.000Z',
          },
        ],
        pagination: { nextCursor: null },
        requestId: '550e8400-e29b-41d4-a716-446655440000',
      }).success,
    ).toBe(true);
  });
});
