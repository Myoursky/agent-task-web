import { describe, expect, it } from 'vitest';

import {
  createExpiredSessionCookie,
  createSessionCookie,
  createSessionToken,
  requireUser,
  sessionCookieName,
  verifySessionToken,
} from '@/server/auth/session';

const userId = 'c3479ccd-914d-4db9-a58b-843c078fe711';
const now = Date.parse('2026-07-27T08:00:00.000Z');

describe('session', () => {
  it('signs and verifies an unexpired session', () => {
    const token = createSessionToken(userId, now);

    expect(verifySessionToken(token, now + 1000)).toEqual({ id: userId });
    expect(verifySessionToken(`${token}tampered`, now + 1000)).toBeNull();
  });

  it('rejects expired sessions', () => {
    const token = createSessionToken(userId, now);

    expect(verifySessionToken(token, now + 8 * 24 * 60 * 60 * 1000)).toBeNull();
  });

  it('creates HttpOnly cookies and authenticates requests', () => {
    const token = createSessionToken(userId, now);
    const cookie = createSessionCookie(token);
    const request = new Request('http://localhost/api/tasks', {
      headers: { cookie: `${sessionCookieName}=${token}` },
    });

    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(createExpiredSessionCookie()).toContain('Max-Age=0');
    expect(requireUser(request)).toEqual({ id: userId });
  });

  it('returns a stable authentication error without a cookie', () => {
    expect(() =>
      requireUser(new Request('http://localhost/api/tasks')),
    ).toThrow(
      expect.objectContaining({
        code: 'AUTHENTICATION_REQUIRED',
        status: 401,
      }),
    );
  });
});
