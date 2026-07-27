import {
  hashPassword,
  invalidPasswordHash,
  verifyPassword,
} from '@/server/auth/password';
import { database } from '@/server/db/client';
import { DrizzleTaskRepository } from '@/server/repositories/task-repository';
import { DrizzleUserRepository } from '@/server/repositories/user-repository';
import { AuthService } from '@/server/services/auth-service';
import { TaskService } from '@/server/services/task-service';

const userRepository = new DrizzleUserRepository(database);
const taskRepository = new DrizzleTaskRepository(database);

export const authService = new AuthService(userRepository, {
  hash: hashPassword,
  verify: verifyPassword,
  invalidHash: invalidPasswordHash,
});

export const taskService = new TaskService(taskRepository);
