import { createExpiredSessionCookie } from '@/server/auth/session';
import { withRequestContext } from '@/server/http/route-handler';

export const runtime = 'nodejs';

export const POST = withRequestContext(() => {
  return new Response(null, {
    status: 204,
    headers: {
      'cache-control': 'no-store',
      'set-cookie': createExpiredSessionCookie(),
    },
  });
});
