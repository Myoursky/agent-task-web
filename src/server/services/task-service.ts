import { AppError } from '@/server/errors/app-error';
import type {
  Task,
  TaskCursorPosition,
  TaskPriority,
  TaskRepository,
  TaskStatus,
} from '@/server/repositories/task-repository';

export interface CreateTaskCommand {
  userId: string;
  title: string;
  description?: string;
  priority: TaskPriority;
}

export interface ListTasksQuery {
  userId: string;
  limit: number;
  cursor?: TaskCursorPosition;
  status?: TaskStatus;
}

export interface ListTasksResult {
  tasks: Task[];
  nextCursor: TaskCursorPosition | null;
}

export interface UpdateTaskCommand {
  id: string;
  userId: string;
  title?: string;
  description?: string | null;
}

function taskNotFound(): AppError {
  return new AppError({
    code: 'TASK_NOT_FOUND',
    message: '任务不存在',
    status: 404,
  });
}

function taskStateConflict(code: string, message: string): AppError {
  return new AppError({ code, message, status: 409 });
}

export class TaskService {
  constructor(private readonly taskRepository: TaskRepository) {}

  create(command: CreateTaskCommand): Promise<Task> {
    return this.taskRepository.create(command);
  }

  async list(query: ListTasksQuery): Promise<ListTasksResult> {
    const tasks = await this.taskRepository.list({
      ...query,
      limit: query.limit + 1,
    });
    const hasNextPage = tasks.length > query.limit;
    const visibleTasks = hasNextPage ? tasks.slice(0, query.limit) : tasks;
    const lastTask = visibleTasks.at(-1);

    return {
      tasks: visibleTasks,
      nextCursor:
        hasNextPage && lastTask !== undefined
          ? { createdAt: lastTask.createdAt, id: lastTask.id }
          : null,
    };
  }

  async get(id: string, userId: string): Promise<Task> {
    const task = await this.taskRepository.findById(id, userId);

    if (task === null) {
      throw taskNotFound();
    }

    return task;
  }

  async update(command: UpdateTaskCommand): Promise<Task> {
    const currentTask = await this.get(command.id, command.userId);

    if (
      currentTask.status === 'completed' ||
      currentTask.status === 'failed' ||
      currentTask.status === 'cancelled'
    ) {
      throw taskStateConflict('TASK_NOT_MUTABLE', '终态任务不能修改');
    }

    const task = await this.taskRepository.updateMutable(command);

    if (task !== null) {
      return task;
    }

    const latestTask = await this.taskRepository.findById(
      command.id,
      command.userId,
    );

    if (latestTask === null) {
      throw taskNotFound();
    }

    throw taskStateConflict('TASK_NOT_MUTABLE', '终态任务不能修改');
  }

  async cancel(id: string, userId: string): Promise<Task> {
    const currentTask = await this.get(id, userId);

    if (currentTask.status !== 'pending' && currentTask.status !== 'running') {
      throw taskStateConflict('TASK_NOT_CANCELLABLE', '当前任务状态不能取消');
    }

    const task = await this.taskRepository.cancelCancellable(id, userId);

    if (task !== null) {
      return task;
    }

    const latestTask = await this.taskRepository.findById(id, userId);

    if (latestTask === null) {
      throw taskNotFound();
    }

    throw taskStateConflict('TASK_NOT_CANCELLABLE', '当前任务状态不能取消');
  }
}
