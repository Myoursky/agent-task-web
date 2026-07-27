import { randomUUID } from 'node:crypto';

import { and, desc, eq, inArray, lt, or, type SQL } from 'drizzle-orm';

import type { Database } from '@/server/db/client';
import { tasks } from '@/server/db/schema';
import type {
  TaskRow,
  taskPriorityValues,
  taskStatusValues,
} from '@/server/db/schema';

export type TaskPriority = (typeof taskPriorityValues)[number];
export type TaskStatus = (typeof taskStatusValues)[number];
export type Task = TaskRow;

export interface NewTask {
  userId: string;
  title: string;
  description?: string;
  priority: TaskPriority;
}

export interface TaskCursorPosition {
  createdAt: Date;
  id: string;
}

export interface ListTasks {
  userId: string;
  limit: number;
  cursor?: TaskCursorPosition;
  status?: TaskStatus;
}

export interface UpdateTask {
  id: string;
  userId: string;
  title?: string;
  description?: string | null;
}

export interface TaskRepository {
  create(input: NewTask): Promise<Task>;
  findById(id: string, userId: string): Promise<Task | null>;
  list(input: ListTasks): Promise<Task[]>;
  updateMutable(input: UpdateTask): Promise<Task | null>;
  cancelCancellable(id: string, userId: string): Promise<Task | null>;
}

const mutableTaskStatuses: TaskStatus[] = ['pending', 'running'];

export class DrizzleTaskRepository implements TaskRepository {
  constructor(private readonly database: Database) {}

  async create(input: NewTask): Promise<Task> {
    const [task] = await this.database
      .insert(tasks)
      .values({
        userId: input.userId,
        title: input.title,
        description: input.description,
        priority: input.priority,
      })
      .returning();

    if (task === undefined) {
      throw new Error('Task insert returned no row');
    }

    return task;
  }

  async findById(id: string, userId: string): Promise<Task | null> {
    const [task] = await this.database
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .limit(1);

    return task ?? null;
  }

  async list(input: ListTasks): Promise<Task[]> {
    const conditions: SQL[] = [eq(tasks.userId, input.userId)];

    if (input.status !== undefined) {
      conditions.push(eq(tasks.status, input.status));
    }

    if (input.cursor !== undefined) {
      const cursorCondition = or(
        lt(tasks.createdAt, input.cursor.createdAt),
        and(
          eq(tasks.createdAt, input.cursor.createdAt),
          lt(tasks.id, input.cursor.id),
        ),
      );

      if (cursorCondition !== undefined) {
        conditions.push(cursorCondition);
      }
    }

    return this.database
      .select()
      .from(tasks)
      .where(and(...conditions))
      .orderBy(desc(tasks.createdAt), desc(tasks.id))
      .limit(input.limit);
  }

  async updateMutable(input: UpdateTask): Promise<Task | null> {
    const changes: {
      title?: string;
      description?: string | null;
      updatedAt: Date;
    } = { updatedAt: new Date() };

    if (input.title !== undefined) {
      changes.title = input.title;
    }

    if (input.description !== undefined) {
      changes.description = input.description;
    }

    const [task] = await this.database
      .update(tasks)
      .set(changes)
      .where(
        and(
          eq(tasks.id, input.id),
          eq(tasks.userId, input.userId),
          inArray(tasks.status, mutableTaskStatuses),
        ),
      )
      .returning();

    return task ?? null;
  }

  async cancelCancellable(id: string, userId: string): Promise<Task | null> {
    const [task] = await this.database
      .update(tasks)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(
        and(
          eq(tasks.id, id),
          eq(tasks.userId, userId),
          inArray(tasks.status, mutableTaskStatuses),
        ),
      )
      .returning();

    return task ?? null;
  }
}

interface InMemoryTaskRepositoryOptions {
  createId?: () => string;
  now?: () => Date;
}

export class InMemoryTaskRepository implements TaskRepository {
  private readonly createId: () => string;
  private readonly now: () => Date;
  private readonly tasks: Task[] = [];

  constructor(options: InMemoryTaskRepositoryOptions = {}) {
    this.createId = options.createId ?? randomUUID;
    this.now = options.now ?? (() => new Date());
  }

  create(input: NewTask): Promise<Task> {
    const now = this.now();
    const task: Task = {
      id: this.createId(),
      userId: input.userId,
      conversationId: null,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.push(task);

    return Promise.resolve(this.clone(task));
  }

  findById(id: string, userId: string): Promise<Task | null> {
    const task = this.tasks.find(
      (candidate) => candidate.id === id && candidate.userId === userId,
    );

    return Promise.resolve(task === undefined ? null : this.clone(task));
  }

  list(input: ListTasks): Promise<Task[]> {
    const result = this.tasks
      .filter((task) => task.userId === input.userId)
      .filter(
        (task) => input.status === undefined || task.status === input.status,
      )
      .filter((task) => {
        if (input.cursor === undefined) {
          return true;
        }

        return (
          task.createdAt < input.cursor.createdAt ||
          (task.createdAt.getTime() === input.cursor.createdAt.getTime() &&
            task.id < input.cursor.id)
        );
      })
      .sort(
        (left, right) =>
          right.createdAt.getTime() - left.createdAt.getTime() ||
          right.id.localeCompare(left.id),
      )
      .slice(0, input.limit)
      .map((task) => this.clone(task));

    return Promise.resolve(result);
  }

  async updateMutable(input: UpdateTask): Promise<Task | null> {
    const task = this.findStored(input.id, input.userId);

    if (task === undefined || !mutableTaskStatuses.includes(task.status)) {
      return null;
    }

    if (input.title !== undefined) {
      task.title = input.title;
    }

    if (input.description !== undefined) {
      task.description = input.description;
    }

    task.updatedAt = this.now();
    return this.clone(task);
  }

  async cancelCancellable(id: string, userId: string): Promise<Task | null> {
    const task = this.findStored(id, userId);

    if (task === undefined || !mutableTaskStatuses.includes(task.status)) {
      return null;
    }

    task.status = 'cancelled';
    task.updatedAt = this.now();
    return this.clone(task);
  }

  getAll(): readonly Task[] {
    return this.tasks.map((task) => this.clone(task));
  }

  private findStored(id: string, userId: string): Task | undefined {
    return this.tasks.find((task) => task.id === id && task.userId === userId);
  }

  private clone(task: Task): Task {
    return {
      ...task,
      createdAt: new Date(task.createdAt),
      updatedAt: new Date(task.updatedAt),
    };
  }
}
