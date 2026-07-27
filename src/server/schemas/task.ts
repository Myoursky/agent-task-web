import { z } from 'zod';

export const taskPrioritySchema = z.enum(['low', 'medium', 'high']);

export const createTaskInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  priority: taskPrioritySchema,
});

export const taskOutputSchema = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  priority: taskPrioritySchema,
  createdAt: z.iso.datetime(),
});

export const createTaskResponseSchema = z.strictObject({
  data: taskOutputSchema,
  requestId: z.uuid(),
});

export type CreateTaskInput = z.output<typeof createTaskInputSchema>;
export type CreateTaskResponse = z.output<typeof createTaskResponseSchema>;
export type TaskOutput = z.output<typeof taskOutputSchema>;
