/** The message the API sent with a failed request, or the fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  // Validation errors arrive as a list.
  const text = Array.isArray(message) ? message.join(', ') : message;
  return typeof text === 'string' && text ? text : fallback;
}

/** Seconds the API asks to wait, or 0. */
export function retryAfter(error: unknown): number {
  const seconds = (error as { response?: { data?: { retryAfter?: unknown } } })?.response?.data?.retryAfter;
  return typeof seconds === 'number' ? seconds : 0;
}
