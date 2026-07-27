import { requireUser } from '@/server/auth/session';
import { taskService } from '@/server/container';
import { readJsonBody } from '@/server/http/json-body';
import { withRequestContext } from '@/server/http/route-handler';
import { parseInput } from '@/server/schemas/input';
import {
  taskPathSchema,
  toTaskOutput,
  updateTaskInputSchema,
  type TaskDetailResponse,
} from '@/server/schemas/task';

export const runtime = 'nodejs';

interface TaskRouteContext {
  params: Promise<{ id: string }>;
}

async function parseTaskId(routeContext: TaskRouteContext): Promise<string> {
  return parseInput(taskPathSchema, await routeContext.params).id;
}

export const GET = withRequestContext<TaskRouteContext>(
  async (request, context, routeContext) => {
    const user = requireUser(request);
    const task = await taskService.get(
      await parseTaskId(routeContext),
      user.id,
    );
    const body = {
      data: toTaskOutput(task),
      requestId: context.requestId,
    } satisfies TaskDetailResponse;

    return Response.json(body);
  },
);

export const PATCH = withRequestContext<TaskRouteContext>(
  async (request, context, routeContext) => {
    const user = requireUser(request);
    const id = await parseTaskId(routeContext);
    const input = parseInput(
      updateTaskInputSchema,
      await readJsonBody(request),
    );
    const task = await taskService.update({
      id,
      userId: user.id,
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.description === undefined
        ? {}
        : { description: input.description }),
    });
    const body = {
      data: toTaskOutput(task),
      requestId: context.requestId,
    } satisfies TaskDetailResponse;

    return Response.json(body);
  },
);
