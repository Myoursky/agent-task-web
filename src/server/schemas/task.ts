import { z } from 'zod';

export const taskPrioritySchema = z.enum(['low', 'medium', 'high']);
export const taskStatusSchema = z.enum([
  'pending',
  'running',
  'completed',
  'failed',
  'cancelled',
]);

const taskTitleSchema = z.string().trim().min(1).max(200);
const taskDescriptionSchema = z.string().trim().max(5000);

export const createTaskInputSchema = z.strictObject({
  title: taskTitleSchema,
  description: taskDescriptionSchema.optional(),
  priority: taskPrioritySchema.default('medium'),
});

export const taskOutputSchema = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  priority: taskPrioritySchema,
  status: taskStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const createTaskResponseSchema = z.strictObject({
  data: taskOutputSchema,
  requestId: z.uuid(),
});

export const taskDetailResponseSchema = createTaskResponseSchema;

export const taskListResponseSchema = z.strictObject({
  data: z.array(taskOutputSchema),
  pagination: z.strictObject({
    nextCursor: z.string().nullable(),
  }),
  requestId: z.uuid(),
});

export const taskPathSchema = z.strictObject({
  id: z.uuid(),
});

const taskCursorPayloadSchema = z.strictObject({
  createdAt: z.iso.datetime(),
  id: z.uuid(),
});

const taskCursorSchema = z.string().transform((value, context) => {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    );
    const result = taskCursorPayloadSchema.safeParse(decoded);

    if (result.success) {
      return result.data;
    }
  } catch {
    // The validation issue below intentionally hides cursor parsing details.
  }

  context.addIssue({
    code: 'custom',
    message: '游标无效',
  });

  return z.NEVER;
});

export const listTasksQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: taskCursorSchema.optional(),
  status: taskStatusSchema.optional(),
});

export const updateTaskInputSchema = z
  .strictObject({
    title: taskTitleSchema.optional(),
    description: taskDescriptionSchema.nullable().optional(),
  })
  .refine(
    (value) => value.title !== undefined || value.description !== undefined,
    {
      message: '至少提供一个需要更新的字段',
    },
  );

export interface TaskForOutput {
  id: string;
  title: string;
  description: string | null;
  priority: z.output<typeof taskPrioritySchema>;
  status: z.output<typeof taskStatusSchema>;
  createdAt: Date;
  updatedAt: Date;
}

export function toTaskOutput(
  task: TaskForOutput,
): z.output<typeof taskOutputSchema> {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    priority: task.priority,
    status: task.status,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

export function encodeTaskCursor(cursor: {
  createdAt: Date;
  id: string;
}): string {
  return Buffer.from(
    JSON.stringify({
      createdAt: cursor.createdAt.toISOString(),
      id: cursor.id,
    }),
  ).toString('base64url');
}

export type CreateTaskInput = z.output<typeof createTaskInputSchema>;
export type CreateTaskResponse = z.output<typeof createTaskResponseSchema>;
export type TaskOutput = z.output<typeof taskOutputSchema>;
export type TaskListResponse = z.output<typeof taskListResponseSchema>;
export type TaskDetailResponse = z.output<typeof taskDetailResponseSchema>;
