import { env } from '@/server/config/env';
import { withRequestContext } from '@/server/http/route-handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withRequestContext((_request, context) => {
  return Response.json({
    environment: env.NODE_ENV,
    requestId: context.requestId,
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  });
});
