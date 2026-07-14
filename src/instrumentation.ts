export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') {
    return;
  }

  const { logger } = await import('@/server/logger');
  logger.info('server initialized');
}
