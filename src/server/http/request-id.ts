import { randomUUID } from 'node:crypto';

import { z } from 'zod';

const requestIdSchema = z.uuid();

export function resolveRequestId(headers: Headers): string {
  const candidate = headers.get('x-request-id');
  const result = requestIdSchema.safeParse(candidate);

  return result.success ? result.data : randomUUID();
}
