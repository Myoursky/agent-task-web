import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';
import { z } from 'zod';

config({ path: '.env.local' });
config();

const drizzleEnv = z
  .object({
    DATABASE_URL: z.string().min(1),
  })
  .parse(process.env);

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './src/server/db/migrations',
  dbCredentials: {
    url: drizzleEnv.DATABASE_URL,
  },
  strict: true,
});
