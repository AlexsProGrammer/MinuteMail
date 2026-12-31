import { Logger } from '@nestjs/common';

/**
 * Logs what failed. Messages of database and mail errors can quote addresses, so
 * they appear at the debug level only.
 */
export function logFailure(logger: Logger, message: string, error: unknown) {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  // Only where it happened: the stack starts with the message.
  const frames = (error as Error)?.stack?.split('\n').filter((line) => /^\s+at /.test(line)) ?? [];
  logger.error([`${message} (${code ?? name ?? 'unknown error'})`, ...frames].join('\n'));
  logger.debug((error as Error)?.stack ?? String(error));
}
