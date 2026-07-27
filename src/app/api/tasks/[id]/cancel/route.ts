import { requireUser } from '@/server/auth/session';
import { taskService } from '@/server/container';
import { withRequestContext } from '@/server/http/route-handler';
import { parseInput } from '@/server/schemas/input';
import {
  taskPathSchema,
  toTaskOutput,
  type TaskDetailResponse,
} from '@/server/schemas/task';

export const runtime = 'nodejs';

interface TaskCancelRouteContext {
  params: Promise<{ id: string }>;
}

export const POST = withRequestContext<TaskCancelRouteContext>(
  async (request, context, routeContext) => {
    const user = requireUser(request);
    const { id } = parseInput(taskPathSchema, await routeContext.params);
    const task = await taskService.cancel(id, user.id);
    const body = {
      data: toTaskOutput(task),
      requestId: context.requestId,
    } satisfies TaskDetailResponse;

    return Response.json(body);
  },
);
