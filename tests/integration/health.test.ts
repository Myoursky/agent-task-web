import { describe, expect, it } from 'vitest';

import { GET } from '@/app/api/health/route';
import { AppError } from '@/server/errors/app-error';
import { withRequestContext } from '@/server/http/route-handler';

describe('GET /api/health', () => {
  it('returns service health and a traceable request ID', async () => {
    const requestId = 'c3479ccd-914d-4db9-a58b-843c078fe711';
    const response = await GET(
      new Request('http://localhost/api/health', {
        headers: { 'x-request-id': requestId },
      }),
    );
    const body = (await response.json()) as {
      requestId: string;
      status: string;
    };

    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBe(requestId);
    expect(body).toMatchObject({ requestId, status: 'ok' });
  });

  it('includes the request ID in standardized error responses', async () => {
    const handler = withRequestContext(() => {
      throw new AppError({
        code: 'RESOURCE_NOT_FOUND',
        message: '资源不存在',
        status: 404,
      });
    });
    const response = await handler(new Request('http://localhost/api/example'));
    const body = (await response.json()) as {
      error: { code: string; requestId: string };
    };

    expect(response.status).toBe(404);
    expect(body.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(response.headers.get('x-request-id')).toBe(body.error.requestId);
  });
});
