import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import { env } from '@/server/config/env';
import { AppError } from '@/server/errors/app-error';

export const sessionCookieName = 'agent_task_session';

const sessionPayloadSchema = z.strictObject({
  userId: z.uuid(),
  expiresAt: z.number().int().positive(),
});

export interface AuthenticatedUser {
  id: string;
}

function sign(encodedPayload: string): string {
  return createHmac('sha256', env.SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
}

export function createSessionToken(
  userId: string,
  nowMilliseconds = Date.now(),
): string {
  const encodedPayload = Buffer.from(
    JSON.stringify({
      userId,
      expiresAt: Math.floor(nowMilliseconds / 1000) + env.SESSION_TTL_SECONDS,
    }),
  ).toString('base64url');

  return `${encodedPayload}.${sign(encodedPayload)}`;
}

export function verifySessionToken(
  token: string,
  nowMilliseconds = Date.now(),
): AuthenticatedUser | null {
  const [encodedPayload, incomingSignature, extraPart] = token.split('.');

  if (
    encodedPayload === undefined ||
    incomingSignature === undefined ||
    extraPart !== undefined
  ) {
    return null;
  }

  const expectedSignature = sign(encodedPayload);
  const incomingBuffer = Buffer.from(incomingSignature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (
    incomingBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(incomingBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    );
    const result = sessionPayloadSchema.safeParse(decoded);

    if (
      !result.success ||
      result.data.expiresAt <= Math.floor(nowMilliseconds / 1000)
    ) {
      return null;
    }

    return { id: result.data.userId };
  } catch {
    return null;
  }
}

function readCookie(headers: Headers, name: string): string | null {
  const cookieHeader = headers.get('cookie');

  if (cookieHeader === null) {
    return null;
  }

  for (const item of cookieHeader.split(';')) {
    const separatorIndex = item.indexOf('=');

    if (separatorIndex === -1) {
      continue;
    }

    const cookieName = item.slice(0, separatorIndex).trim();

    if (cookieName === name) {
      return item.slice(separatorIndex + 1).trim();
    }
  }

  return null;
}

export function createSessionCookie(token: string): string {
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';

  return `${sessionCookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${env.SESSION_TTL_SECONDS}${secure}`;
}

export function createExpiredSessionCookie(): string {
  const secure = env.NODE_ENV === 'production' ? '; Secure' : '';

  return `${sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function requireUser(request: Request): AuthenticatedUser {
  const token = readCookie(request.headers, sessionCookieName);
  const user = token === null ? null : verifySessionToken(token);

  if (user === null) {
    throw new AppError({
      code: 'AUTHENTICATION_REQUIRED',
      message: '请先登录',
      status: 401,
    });
  }

  return user;
}
