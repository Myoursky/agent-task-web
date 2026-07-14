import pino from 'pino';

import { env } from '@/server/config/env';

export const logger = pino({
  level: env.LOG_LEVEL,
  base: {
    service: 'agent-task-web',
    environment: env.NODE_ENV,
  },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'request.headers.authorization',
      'request.headers.cookie',
    ],
    censor: '[REDACTED]',
  },
});

export type AppLogger = typeof logger;
