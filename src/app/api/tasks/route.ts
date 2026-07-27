import { requireUser } from '@/server/auth/session';
import { taskService } from '@/server/container';
import { readJsonBody } from '@/server/http/json-body';
import { withRequestContext } from '@/server/http/route-handler';
import { parseInput } from '@/server/schemas/input';
import {
  createTaskInputSchema,
  encodeTaskCursor,
  listTasksQuerySchema,
  toTaskOutput,
  type CreateTaskResponse,
  type TaskListResponse,
} from '@/server/schemas/task';

export const runtime = 'nodejs';

export const POST = withRequestContext(async (request, context) => {
  const user = requireUser(request);
  const input = parseInput(createTaskInputSchema, await readJsonBody(request));
  const task = await taskService.create({
    userId: user.id,
    title: input.title,
    ...(input.description === undefined
      ? {}
      : { description: input.description }),
    priority: input.priority,
  });
  const body = {
    data: toTaskOutput(task),
    requestId: context.requestId,
  } satisfies CreateTaskResponse;

  return Response.json(body, { status: 201 });
});

export const GET = withRequestContext(async (request, context) => {
  const user = requireUser(request);
  const rawQuery = Object.fromEntries(
    new URL(request.url).searchParams.entries(),
  );
  const query = parseInput(listTasksQuerySchema, rawQuery);
  const result = await taskService.list({
    userId: user.id,
    limit: query.limit,
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(query.cursor === undefined
      ? {}
      : {
          cursor: {
            createdAt: new Date(query.cursor.createdAt),
            id: query.cursor.id,
          },
        }),
  });
  const body = {
    data: result.tasks.map(toTaskOutput),
    pagination: {
      nextCursor:
        result.nextCursor === null ? null : encodeTaskCursor(result.nextCursor),
    },
    requestId: context.requestId,
  } satisfies TaskListResponse;

  return Response.json(body);
});
