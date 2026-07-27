import { env } from '@/server/config/env';
import { checkDatabase } from '@/server/db/client';
import { withRequestContext } from '@/server/http/route-handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withRequestContext(async (_request, context) => {
  try {
    await checkDatabase();

    return Response.json({
      database: 'up',
      environment: env.NODE_ENV,
      requestId: context.requestId,
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  } catch {
    context.logger.warn('database health check failed');

    return Response.json(
      {
        database: 'down',
        environment: env.NODE_ENV,
        requestId: context.requestId,
        status: 'unavailable',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.floor(process.uptime()),
      },
      { status: 503 },
    );
  }
});
