import type {
  Task,
  TaskPriority,
  TaskRepository,
} from '@/server/repositories/task-repository';

export interface CreateTaskCommand {
  title: string;
  priority: TaskPriority;
}

export type CreateTaskResult = Task;

export class CreateTaskService {
  constructor(private readonly taskRepository: TaskRepository) {}

  execute(command: CreateTaskCommand): Promise<CreateTaskResult> {
    return this.taskRepository.create({
      title: command.title,
      priority: command.priority,
    });
  }
}
