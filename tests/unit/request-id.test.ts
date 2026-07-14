import { describe, expect, it } from 'vitest';

import { resolveRequestId } from '@/server/http/request-id';

describe('resolveRequestId', () => {
  it('preserves a valid incoming UUID', () => {
    const requestId = 'c3479ccd-914d-4db9-a58b-843c078fe711';

    expect(resolveRequestId(new Headers({ 'x-request-id': requestId }))).toBe(
      requestId,
    );
  });

  it('replaces an invalid incoming value', () => {
    expect(
      resolveRequestId(new Headers({ 'x-request-id': 'not-a-uuid' })),
    ).toMatch(/^[0-9a-f-]{36}$/);
  });
});
