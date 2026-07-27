import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as login } from '@/app/api/auth/login/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { POST as register } from '@/app/api/auth/register/route';
import { GET as health } from '@/app/api/health/route';
import { POST as cancelTask } from '@/app/api/tasks/[id]/cancel/route';
import {
  GET as getTask,
  PATCH as updateTask,
} from '@/app/api/tasks/[id]/route';
import { GET as listTasks, POST as createTask } from '@/app/api/tasks/route';
import { closeDatabase, database } from '@/server/db/client';
import { users } from '@/server/db/schema';
import { AppError } from '@/server/errors/app-error';
import { withRequestContext } from '@/server/http/route-handler';

const emptyRouteContext = {
  params: Promise.resolve({} satisfies Record<string, never>),
};

function jsonRequest(
  url: string,
  body: unknown,
  options: { cookie?: string; requestId?: string; method?: string } = {},
): Request {
  const headers = new Headers({ 'content-type': 'application/json' });

  if (options.cookie !== undefined) {
    headers.set('cookie', options.cookie);
  }

  if (options.requestId !== undefined) {
    headers.set('x-request-id', options.requestId);
  }

  return new Request(url, {
    method: options.method ?? 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

async function responseBody(
  response: Response,
): Promise<Record<string, unknown>> {
  const body: unknown = await response.json();

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new Error('Expected an object response body');
  }

  return Object.fromEntries(Object.entries(body));
}

function readErrorCode(body: Record<string, unknown>): string | undefined {
  const error = body.error;

  return typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
    ? error.code
    : undefined;
}

async function registerAndLogin(email: string): Promise<string> {
  const password = 'password-123';
  const registerResponse = await register(
    jsonRequest('http://localhost/api/auth/register', {
      email,
      password,
    }),
    emptyRouteContext,
  );
  expect(registerResponse.status).toBe(201);

  const loginResponse = await login(
    jsonRequest('http://localhost/api/auth/login', {
      email,
      password,
    }),
    emptyRouteContext,
  );
  const setCookie = loginResponse.headers.get('set-cookie');

  expect(loginResponse.status).toBe(200);
  expect(setCookie).toContain('HttpOnly');

  if (setCookie === null) {
    throw new Error('Login response did not set a session cookie');
  }

  return setCookie.split(';', 1)[0] ?? '';
}

function taskContext(id: string): {
  params: Promise<{ id: string }>;
} {
  return { params: Promise.resolve({ id }) };
}

function readTaskId(body: Record<string, unknown>): string {
  const data = body.data;

  if (
    typeof data !== 'object' ||
    data === null ||
    !('id' in data) ||
    typeof data.id !== 'string'
  ) {
    throw new Error('Task response did not contain an ID');
  }

  return data.id;
}

function readTaskUpdatedAt(body: Record<string, unknown>): string {
  const data = body.data;

  if (
    typeof data !== 'object' ||
    data === null ||
    !('updatedAt' in data) ||
    typeof data.updatedAt !== 'string'
  ) {
    throw new Error('Task response did not contain updatedAt');
  }

  return data.updatedAt;
}

beforeAll(async () => {
  await migrate(database, {
    migrationsFolder: fileURLToPath(
      new URL('../../src/server/db/migrations', import.meta.url),
    ),
  });
});

beforeEach(async () => {
  await database.delete(users);
});

afterAll(async () => {
  await closeDatabase();
});

describe('Agent Task API', () => {
  it('reports process and database health', async () => {
    const requestId = 'c3479ccd-914d-4db9-a58b-843c078fe711';
    const response = await health(
      new Request('http://localhost/api/health', {
        headers: { 'x-request-id': requestId },
      }),
      emptyRouteContext,
    );
    const body = await responseBody(response);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBe(requestId);
    expect(body).toMatchObject({
      database: 'up',
      requestId,
      status: 'ok',
    });
  });

  it('registers normalized emails and rejects duplicates', async () => {
    const firstResponse = await register(
      jsonRequest('http://localhost/api/auth/register', {
        email: '  User@Example.COM ',
        password: 'password-123',
      }),
      emptyRouteContext,
    );
    const firstBody = await responseBody(firstResponse);
    const serializedBody = JSON.stringify(firstBody);

    expect(firstResponse.status).toBe(201);
    expect(serializedBody).toContain('user@example.com');
    expect(serializedBody).not.toContain('password');

    const duplicateResponse = await register(
      jsonRequest('http://localhost/api/auth/register', {
        email: 'user@example.com',
        password: 'password-123',
      }),
      emptyRouteContext,
    );

    expect(duplicateResponse.status).toBe(409);
    expect(readErrorCode(await responseBody(duplicateResponse))).toBe(
      'EMAIL_ALREADY_REGISTERED',
    );
  });

  it('rejects invalid credentials without setting a cookie', async () => {
    const response = await login(
      jsonRequest('http://localhost/api/auth/login', {
        email: 'missing@example.com',
        password: 'wrong-password',
      }),
      emptyRouteContext,
    );

    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(readErrorCode(await responseBody(response))).toBe(
      'INVALID_CREDENTIALS',
    );
  });

  it('requires authentication for task APIs', async () => {
    const response = await listTasks(
      new Request('http://localhost/api/tasks'),
      emptyRouteContext,
    );

    expect(response.status).toBe(401);
    expect(readErrorCode(await responseBody(response))).toBe(
      'AUTHENTICATION_REQUIRED',
    );
  });

  it('supports task CRUD, cursor pagination, isolation and cancellation', async () => {
    const userCookie = await registerAndLogin('owner@example.com');
    const otherCookie = await registerAndLogin('other@example.com');
    const firstCreateResponse = await createTask(
      jsonRequest(
        'http://localhost/api/tasks',
        {
          title: '第一个任务',
          description: '初始描述',
          priority: 'high',
        },
        { cookie: userCookie },
      ),
      emptyRouteContext,
    );
    const firstCreateBody = await responseBody(firstCreateResponse);
    const firstTaskId = readTaskId(firstCreateBody);
    const initialUpdatedAt = readTaskUpdatedAt(firstCreateBody);

    await delay(5);

    const secondCreateResponse = await createTask(
      jsonRequest(
        'http://localhost/api/tasks',
        { title: '第二个任务' },
        { cookie: userCookie },
      ),
      emptyRouteContext,
    );
    const secondTaskId = readTaskId(await responseBody(secondCreateResponse));

    const firstPageResponse = await listTasks(
      new Request('http://localhost/api/tasks?limit=1&status=pending', {
        headers: { cookie: userCookie },
      }),
      emptyRouteContext,
    );
    const firstPage = await responseBody(firstPageResponse);
    const pagination = firstPage.pagination;

    expect(firstPageResponse.status).toBe(200);
    expect(JSON.stringify(firstPage)).toContain(secondTaskId);
    expect(JSON.stringify(firstPage)).not.toContain('userId');

    if (
      typeof pagination !== 'object' ||
      pagination === null ||
      !('nextCursor' in pagination) ||
      typeof pagination.nextCursor !== 'string'
    ) {
      throw new Error('First page did not return a next cursor');
    }

    const secondPageResponse = await listTasks(
      new Request(
        `http://localhost/api/tasks?limit=1&cursor=${encodeURIComponent(pagination.nextCursor)}`,
        { headers: { cookie: userCookie } },
      ),
      emptyRouteContext,
    );
    expect(JSON.stringify(await responseBody(secondPageResponse))).toContain(
      firstTaskId,
    );

    const isolatedResponse = await getTask(
      new Request(`http://localhost/api/tasks/${firstTaskId}`, {
        headers: { cookie: otherCookie },
      }),
      taskContext(firstTaskId),
    );
    expect(isolatedResponse.status).toBe(404);
    expect(readErrorCode(await responseBody(isolatedResponse))).toBe(
      'TASK_NOT_FOUND',
    );

    await delay(5);

    const updateResponse = await updateTask(
      jsonRequest(
        `http://localhost/api/tasks/${firstTaskId}`,
        { title: '已更新任务', description: null },
        { cookie: userCookie, method: 'PATCH' },
      ),
      taskContext(firstTaskId),
    );
    const updateBody = await responseBody(updateResponse);

    expect(updateResponse.status).toBe(200);
    expect(JSON.stringify(updateBody)).toContain('已更新任务');
    expect(readTaskUpdatedAt(updateBody)).not.toBe(initialUpdatedAt);

    const cancelResponse = await cancelTask(
      new Request(`http://localhost/api/tasks/${firstTaskId}/cancel`, {
        method: 'POST',
        headers: { cookie: userCookie },
      }),
      taskContext(firstTaskId),
    );

    expect(cancelResponse.status).toBe(200);
    expect(JSON.stringify(await responseBody(cancelResponse))).toContain(
      'cancelled',
    );

    const repeatedCancelResponse = await cancelTask(
      new Request(`http://localhost/api/tasks/${firstTaskId}/cancel`, {
        method: 'POST',
        headers: { cookie: userCookie },
      }),
      taskContext(firstTaskId),
    );
    expect(repeatedCancelResponse.status).toBe(409);

    const terminalUpdateResponse = await updateTask(
      jsonRequest(
        `http://localhost/api/tasks/${firstTaskId}`,
        { title: '不能修改' },
        { cookie: userCookie, method: 'PATCH' },
      ),
      taskContext(firstTaskId),
    );
    expect(terminalUpdateResponse.status).toBe(409);
  });

  it('returns validation errors with the same request ID', async () => {
    const cookie = await registerAndLogin('validation@example.com');
    const requestId = '550e8400-e29b-41d4-a716-446655440000';
    const response = await createTask(
      jsonRequest(
        'http://localhost/api/tasks',
        { title: '' },
        { cookie, requestId },
      ),
      emptyRouteContext,
    );
    const body = await responseBody(response);

    expect(response.status).toBe(400);
    expect(response.headers.get('x-request-id')).toBe(requestId);
    expect(JSON.stringify(body)).toContain(requestId);
    expect(readErrorCode(body)).toBe('VALIDATION_ERROR');
  });

  it('clears the session cookie on logout', async () => {
    const response = await logout(
      new Request('http://localhost/api/auth/logout', { method: 'POST' }),
      emptyRouteContext,
    );

    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('rolls back failed database transactions', async () => {
    const email = 'rollback@example.com';

    await expect(
      database.transaction(async (transaction) => {
        await transaction.insert(users).values({
          email,
          passwordHash: 'not-a-real-password-hash',
        });
        throw new Error('force rollback');
      }),
    ).rejects.toThrow('force rollback');

    const remainingUsers = await database
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));

    expect(remainingUsers).toEqual([]);
  });

  it('preserves the standardized error response wrapper', async () => {
    const handler = withRequestContext(() => {
      throw new AppError({
        code: 'RESOURCE_NOT_FOUND',
        message: '资源不存在',
        status: 404,
      });
    });
    const response = await handler(
      new Request('http://localhost/api/example'),
      emptyRouteContext,
    );
    const body = await responseBody(response);

    expect(response.status).toBe(404);
    expect(readErrorCode(body)).toBe('RESOURCE_NOT_FOUND');
  });
});
