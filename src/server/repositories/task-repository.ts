import { randomUUID } from 'node:crypto';

export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  priority: TaskPriority;
  createdAt: Date;
}

export interface NewTask {
  title: string;
  priority: TaskPriority;
}

export interface TaskRepository {
  create(input: NewTask): Promise<Task>;
}

interface InMemoryTaskRepositoryOptions {
  createId?: () => string;
  now?: () => Date;
}

/**
 * Temporary in-memory adapter for local wiring and a deterministic test fake.
 * It does not provide durable storage and should be replaced by a database adapter.
 */
export class InMemoryTaskRepository implements TaskRepository {
  private readonly createId: () => string;
  private readonly now: () => Date;
  private readonly tasks: Task[] = [];

  constructor(options: InMemoryTaskRepositoryOptions = {}) {
    this.createId = options.createId ?? randomUUID;
    this.now = options.now ?? (() => new Date());
  }

  create(input: NewTask): Promise<Task> {
    const task: Task = {
      id: this.createId(),
      title: input.title,
      priority: input.priority,
      createdAt: this.now(),
    };

    this.tasks.push(task);

    return Promise.resolve({ ...task, createdAt: new Date(task.createdAt) });
  }

  getAll(): readonly Task[] {
    return this.tasks.map((task) => ({
      ...task,
      createdAt: new Date(task.createdAt),
    }));
  }
}
