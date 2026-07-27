import { AppError } from '@/server/errors/app-error';
import { withRequestContext } from '@/server/http/route-handler';
import { InMemoryTaskRepository } from '@/server/repositories/task-repository';
import {
  createTaskInputSchema,
  type CreateTaskResponse,
} from '@/server/schemas/task';
import { parseInput } from '@/server/schemas/input';
import { CreateTaskService } from '@/server/services/create-task';

export const runtime = 'nodejs';

const maximumBodySizeBytes = 16 * 1024;
const taskRepository = new InMemoryTaskRepository();
const createTaskService = new CreateTaskService(taskRepository);

function assertJsonContentType(headers: Headers): void {
  const contentType = headers.get('content-type');
  const mediaType = contentType?.split(';', 1)[0]?.trim().toLowerCase();

  if (mediaType !== 'application/json') {
    throw new AppError({
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: '请求体必须使用 application/json',
      status: 415,
    });
  }
}

async function readJsonBody(request: Request): Promise<unknown> {
  assertJsonContentType(request.headers);

  const reader = request.body?.getReader();

  if (reader === undefined) {
    throw new AppError({
      code: 'INVALID_JSON',
      message: '请求体必须是有效的 JSON',
      status: 400,
    });
  }

  const decoder = new TextDecoder();
  let body = '';
  let bodySizeBytes = 0;

  while (true) {
    const chunk = await reader.read();

    if (chunk.done) {
      body += decoder.decode();
      break;
    }

    bodySizeBytes += chunk.value.byteLength;

    if (bodySizeBytes > maximumBodySizeBytes) {
      await reader.cancel();
      throw new AppError({
        code: 'PAYLOAD_TOO_LARGE',
        message: '请求体超过大小限制',
        status: 413,
      });
    }

    body += decoder.decode(chunk.value, { stream: true });
  }

  try {
    const input: unknown = JSON.parse(body);
    return input;
  } catch (error) {
    throw new AppError({
      code: 'INVALID_JSON',
      message: '请求体必须是有效的 JSON',
      status: 400,
      cause: error,
    });
  }
}

export const POST = withRequestContext(async (request, context) => {
  const input = parseInput(createTaskInputSchema, await readJsonBody(request));
  const task = await createTaskService.execute({
    title: input.title,
    priority: input.priority,
  });
  const responseBody = {
    data: {
      id: task.id,
      title: task.title,
      priority: task.priority,
      createdAt: task.createdAt.toISOString(),
    },
    requestId: context.requestId,
  } satisfies CreateTaskResponse;

  return Response.json(responseBody, { status: 201 });
});
