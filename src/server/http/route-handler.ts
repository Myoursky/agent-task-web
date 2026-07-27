import type { Logger } from 'pino';

import { AppError } from '@/server/errors/app-error';
import { logger } from '@/server/logger';
import { resolveRequestId } from '@/server/http/request-id';

export interface RequestContext {
  logger: Logger;
  requestId: string;
}

type RouteHandler<TRouteContext> = (
  request: Request,
  context: RequestContext,
  routeContext: TRouteContext,
) => Promise<Response> | Response;

interface ErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

function safeErrorForLog(error: unknown): {
  name: string;
  code?: string;
  status?: number;
} {
  if (error instanceof AppError) {
    return {
      name: error.name,
      code: error.code,
      status: error.status,
    };
  }

  if (error instanceof Error) {
    return { name: error.name };
  }

  return { name: 'UnknownError' };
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

interface EmptyRouteContext {
  params: Promise<Record<string, never>>;
}

export function withRequestContext<TRouteContext = EmptyRouteContext>(
  handler: RouteHandler<TRouteContext>,
): (request: Request, routeContext: TRouteContext) => Promise<Response> {
  return async (request, routeContext) => {
    const requestId = resolveRequestId(request.headers);
    const requestLogger = logger.child({ requestId });
    const startedAt = performance.now();

    try {
      const response = await handler(
        request,
        {
          logger: requestLogger,
          requestId,
        },
        routeContext,
      );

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
          error: safeErrorForLog(error),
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
