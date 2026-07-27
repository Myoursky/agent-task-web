import { describe, expect, it } from 'vitest';

import { InMemoryTaskRepository } from '@/server/repositories/task-repository';
import { CreateTaskService } from '@/server/services/create-task';

describe('CreateTaskService', () => {
  it('creates a task through the injected repository', async () => {
    const createdAt = new Date('2026-07-27T08:00:00.000Z');
    const repository = new InMemoryTaskRepository({
      createId: () => 'c3479ccd-914d-4db9-a58b-843c078fe711',
      now: () => createdAt,
    });
    const service = new CreateTaskService(repository);

    const task = await service.execute({
      title: '学习 Node.js',
      priority: 'high',
    });

    expect(task).toEqual({
      id: 'c3479ccd-914d-4db9-a58b-843c078fe711',
      title: '学习 Node.js',
      priority: 'high',
      createdAt,
    });
    expect(repository.getAll()).toEqual([task]);
  });
});
