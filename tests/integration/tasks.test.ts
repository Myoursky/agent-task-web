import { describe, expect, it } from 'vitest';

import { POST } from '@/app/api/tasks/route';
import { createTaskResponseSchema } from '@/server/schemas/task';

function createJsonRequest(body: string, requestId?: string): Request {
  const headers = new Headers({ 'content-type': 'application/json' });

  if (requestId !== undefined) {
    headers.set('x-request-id', requestId);
  }

  return new Request('http://localhost/api/tasks', {
    method: 'POST',
    headers,
    body,
  });
}

describe('POST /api/tasks', () => {
  it('creates a task and returns the traceable success contract', async () => {
    const requestId = '550e8400-e29b-41d4-a716-446655440000';
    const response = await POST(
      createJsonRequest(
        JSON.stringify({
          title: '学习 Node.js',
          priority: 'high',
        }),
        requestId,
      ),
    );
    const body: unknown = await response.json();
    const parsedBody = createTaskResponseSchema.parse(body);

    expect(response.status).toBe(201);
    expect(response.headers.get('x-request-id')).toBe(requestId);
    expect(parsedBody).toMatchObject({
      data: {
        title: '学习 Node.js',
        priority: 'high',
      },
      requestId,
    });
  });

  it('returns VALIDATION_ERROR for invalid input', async () => {
    const response = await POST(
      createJsonRequest(
        JSON.stringify({
          title: '',
          priority: 'urgent',
        }),
      ),
    );
    const body = (await response.json()) as {
      error: { code: string; requestId: string };
    };

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(response.headers.get('x-request-id')).toBe(body.error.requestId);
  });

  it('returns INVALID_JSON for a malformed JSON body', async () => {
    const response = await POST(createJsonRequest('{"title":'));
    const body = (await response.json()) as {
      error: { code: string };
    };

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('INVALID_JSON');
  });

  it('rejects unsupported content types', async () => {
    const response = await POST(
      new Request('http://localhost/api/tasks', {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: '学习 Node.js',
      }),
    );
    const body = (await response.json()) as {
      error: { code: string };
    };

    expect(response.status).toBe(415);
    expect(body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('rejects request bodies larger than 16 KiB', async () => {
    const response = await POST(
      createJsonRequest(
        JSON.stringify({
          title: 'a'.repeat(17 * 1024),
          priority: 'high',
        }),
      ),
    );
    const body = (await response.json()) as {
      error: { code: string };
    };

    expect(response.status).toBe(413);
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
