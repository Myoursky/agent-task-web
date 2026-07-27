import { describe, expect, it } from 'vitest';

import { InMemoryTaskRepository } from '@/server/repositories/task-repository';
import { TaskService } from '@/server/services/task-service';

const userId = 'c3479ccd-914d-4db9-a58b-843c078fe711';
const otherUserId = '550e8400-e29b-41d4-a716-446655440000';

function createService(): {
  repository: InMemoryTaskRepository;
  service: TaskService;
} {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
  ];
  let now = Date.parse('2026-07-27T08:00:00.000Z');
  const repository = new InMemoryTaskRepository({
    createId: () => {
      const id = ids.shift();

      if (id === undefined) {
        throw new Error('No fake task ID available');
      }

      return id;
    },
    now: () => {
      now += 1000;
      return new Date(now);
    },
  });

  return { repository, service: new TaskService(repository) };
}

describe('TaskService', () => {
  it('creates pending tasks and paginates them', async () => {
    const { service } = createService();

    await service.create({
      userId,
      title: '第一个任务',
      priority: 'high',
    });
    await service.create({
      userId,
      title: '第二个任务',
      priority: 'medium',
    });

    const firstPage = await service.list({ userId, limit: 1 });

    expect(firstPage.tasks).toHaveLength(1);
    expect(firstPage.tasks[0]).toMatchObject({
      status: 'pending',
      title: '第二个任务',
    });
    expect(firstPage.nextCursor).not.toBeNull();

    const secondPage = await service.list({
      userId,
      limit: 1,
      ...(firstPage.nextCursor === null
        ? {}
        : { cursor: firstPage.nextCursor }),
    });

    expect(secondPage.tasks[0]?.title).toBe('第一个任务');
    expect(secondPage.nextCursor).toBeNull();
  });

  it('hides tasks owned by another user', async () => {
    const { service } = createService();
    const task = await service.create({
      userId,
      title: '私有任务',
      priority: 'low',
    });

    await expect(service.get(task.id, otherUserId)).rejects.toMatchObject({
      code: 'TASK_NOT_FOUND',
      status: 404,
    });
  });

  it('rejects repeated cancellation as a state conflict', async () => {
    const { service } = createService();
    const task = await service.create({
      userId,
      title: '需要取消',
      priority: 'medium',
    });

    await expect(service.cancel(task.id, userId)).resolves.toMatchObject({
      status: 'cancelled',
    });
    await expect(service.cancel(task.id, userId)).rejects.toMatchObject({
      code: 'TASK_NOT_CANCELLABLE',
      status: 409,
    });
  });
});
