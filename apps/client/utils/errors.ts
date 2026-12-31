import i18n from '../i18n';

interface ErrorBody {
  code?: string;
  retryAfter?: number;
  errors?: { field: string; rule: string }[];
}

const body = (error: unknown) => (error as { response?: { data?: ErrorBody } })?.response?.data;

/** A waiting time in words, rounded up. */
function wait(seconds = 0) {
  if (seconds <= 120) return i18n.t('units.seconds', { count: seconds });
  if (seconds <= 2 * 3600) return i18n.t('units.minutes', { count: Math.ceil(seconds / 60) });
  return i18n.t('units.hours', { count: Math.ceil(seconds / 3600) });
}

/** The text for an error code, or undefined if there is none. */
export const codeMessage = (code: string | undefined, values: object = {}): string | undefined =>
  code && i18n.exists(`errors.${code}`) ? i18n.t(`errors.${code}`, { ...values }) : undefined;

/** What went wrong with a request, from the code the API sent, or the fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  const data = body(error);
  if (!data) return fallback;
  if (data.code === 'validation') {
    const texts = (data.errors ?? []).map(({ field, rule }) => {
      const key = `validation.${field}_${rule}`;
      return i18n.exists(key) ? i18n.t(key) : i18n.t('errors.validation');
    });
    return [...new Set(texts)].join(', ') || fallback;
  }
  return codeMessage(data.code, { ...data, wait: wait(data.retryAfter) }) ?? fallback;
}

/** Seconds the API asks to wait, or 0. */
export function retryAfter(error: unknown): number {
  const seconds = body(error)?.retryAfter;
  return typeof seconds === 'number' ? seconds : 0;
}
