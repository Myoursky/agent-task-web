import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1).optional(),
    TEST_DATABASE_URL: z.string().min(1).optional(),
    SESSION_SECRET: z.string().min(32),
    SESSION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(300)
      .max(60 * 60 * 24 * 30)
      .default(60 * 60 * 24 * 7),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV !== 'test' && value.DATABASE_URL === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'is required unless NODE_ENV is test',
      });
    }

    if (value.NODE_ENV === 'test' && value.TEST_DATABASE_URL === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['TEST_DATABASE_URL'],
        message: 'is required when NODE_ENV is test',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(
  source: Readonly<Record<string, string | undefined>>,
): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');

    throw new Error(`Invalid environment variables: ${issues}`);
  }

  return result.data;
}

export const env = parseEnv(process.env);

function resolveDatabaseUrl(config: Env): string {
  if (config.NODE_ENV === 'test') {
    if (config.TEST_DATABASE_URL === undefined) {
      throw new Error(
        'Invalid environment variables: TEST_DATABASE_URL is required in test',
      );
    }

    return config.TEST_DATABASE_URL;
  }

  if (config.DATABASE_URL === undefined) {
    throw new Error(
      'Invalid environment variables: DATABASE_URL is required outside test',
    );
  }

  return config.DATABASE_URL;
}

export const databaseUrl = resolveDatabaseUrl(env);
