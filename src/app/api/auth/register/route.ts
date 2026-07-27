import { authService } from '@/server/container';
import { readJsonBody } from '@/server/http/json-body';
import { withRequestContext } from '@/server/http/route-handler';
import { type AuthResponse, registerInputSchema } from '@/server/schemas/auth';
import { parseInput } from '@/server/schemas/input';

export const runtime = 'nodejs';

export const POST = withRequestContext(async (request, context) => {
  const input = parseInput(registerInputSchema, await readJsonBody(request));
  const user = await authService.register(input);
  const body = {
    data: {
      user: {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt.toISOString(),
      },
    },
    requestId: context.requestId,
  } satisfies AuthResponse;

  return Response.json(body, {
    status: 201,
    headers: { 'cache-control': 'no-store' },
  });
});
