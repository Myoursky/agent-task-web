import type { Logger } from 'pino';

import { AppError } from '@/server/errors/app-error';
import { logger } from '@/server/logger';
import { resolveRequestId } from '@/server/http/request-id';

export interface RequestContext {
  logger: Logger;
  requestId: string;
}

type RouteHandler = (
  request: Request,
  context: RequestContext,
) => Promise<Response> | Response;

interface ErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

function errorResponse(error: unknown, requestId: string): Response {
  if (error instanceof AppError) {
    const body: ErrorBody = {
      error: {
        code: error.code,
        message: error.message,
        requestId,
        ...(error.details === undefined ? {} : { details: error.details }),
      },
    };

    return Response.json(body, { status: error.status });
  }

  return Response.json(
    {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: '服务暂时不可用',
        requestId,
      },
    } satisfies ErrorBody,
    { status: 500 },
  );
}

export function withRequestContext(
  handler: RouteHandler,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const requestId = resolveRequestId(request.headers);
    const requestLogger = logger.child({ requestId });
    const startedAt = performance.now();

    try {
      const response = await handler(request, {
        logger: requestLogger,
        requestId,
      });

      response.headers.set('x-request-id', requestId);
      requestLogger.info(
        {
          durationMs: Math.round(performance.now() - startedAt),
          method: request.method,
          path: new URL(request.url).pathname,
          status: response.status,
        },
        'request completed',
      );

      return response;
    } catch (error) {
      const response = errorResponse(error, requestId);
      response.headers.set('x-request-id', requestId);
      requestLogger.error(
        {
          durationMs: Math.round(performance.now() - startedAt),
          error,
          method: request.method,
          path: new URL(request.url).pathname,
          status: response.status,
        },
        'request failed',
      );

      return response;
    }
  };
}
