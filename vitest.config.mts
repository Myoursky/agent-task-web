import { fileURLToPath } from 'node:url';

import { config } from 'dotenv';
import { defineConfig } from 'vitest/config';

const fileEnv: Record<string, string> = {};

config({ path: '.env.test.local', processEnv: fileEnv, quiet: true });
config({ path: '.env.local', processEnv: fileEnv, quiet: true });
config({ path: '.env.test', processEnv: fileEnv, quiet: true });
config({ processEnv: fileEnv, quiet: true });

function requireTestEnv(name: 'SESSION_SECRET' | 'TEST_DATABASE_URL'): string {
  const value = process.env[name] ?? fileEnv[name];

  if (value === undefined || value.length === 0) {
    throw new Error(
      `${name} must be configured in the process environment or an environment file`,
    );
  }

  return value;
}

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    env: {
      SESSION_SECRET: requireTestEnv('SESSION_SECRET'),
      TEST_DATABASE_URL: requireTestEnv('TEST_DATABASE_URL'),
    },
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
    },
  },
});
