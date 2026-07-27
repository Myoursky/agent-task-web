import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { databaseUrl, env } from '@/server/config/env';
import * as schema from '@/server/db/schema';

const globalDatabase = globalThis as typeof globalThis & {
  agentTaskPostgresClient?: ReturnType<typeof postgres>;
};

const postgresClient =
  globalDatabase.agentTaskPostgresClient ??
  postgres(databaseUrl, {
    connect_timeout: 5,
    idle_timeout: 20,
    max: env.NODE_ENV === 'test' ? 4 : 10,
    prepare: false,
  });

if (env.NODE_ENV !== 'production') {
  globalDatabase.agentTaskPostgresClient = postgresClient;
}

export const database = drizzle(postgresClient, { schema });

export type Database = typeof database;

export async function checkDatabase(): Promise<void> {
  await database.execute(sql`select 1`);
}

export async function closeDatabase(): Promise<void> {
  await postgresClient.end({ timeout: 5 });
}
