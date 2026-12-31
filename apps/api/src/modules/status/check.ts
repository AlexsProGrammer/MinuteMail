const TIMEOUT_MS = 2000;

// A database that is down can leave a query waiting instead of failing.
export async function check(probe: () => Promise<unknown>): Promise<'ok' | 'issue'> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timeout')), TIMEOUT_MS);
  });

  try {
    await Promise.race([probe(), timeout]);
    return 'ok';
  } catch {
    return 'issue';
  } finally {
    clearTimeout(timer);
  }
}
