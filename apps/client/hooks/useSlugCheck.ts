import { useEffect, useState } from 'react';
import api from '../api/axios';
import { slugProblem } from '../utils/slug';

export type SlugState =
  | { status: 'empty' | 'checking' | 'available' | 'failed' }
  | { status: 'unavailable'; message: string };

const REASONS: Record<string, string> = {
  taken: 'This name is already taken',
  used: 'This name was used before',
  reserved: 'This name is reserved',
  invalid: 'This name is not allowed',
};
const DELAY_MS = 400;

/** Whether the typed name can be had. An answer only ever counts for the text it was asked for. */
export function useSlugCheck(slug: string): SlugState {
  const [answer, setAnswer] = useState<{ slug: string; state: SlugState } | null>(null);
  const problem = slug ? slugProblem(slug) : null;

  useEffect(() => {
    if (!slug || problem) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      let state: SlugState;
      try {
        const { data } = await api.get<{ available: boolean; reason?: string }>(`/aliases/check/${slug}`, {
          signal: request.signal,
        });
        state = data.available
          ? { status: 'available' }
          : { status: 'unavailable', message: REASONS[data.reason ?? ''] ?? 'Not available' };
      } catch {
        state = { status: 'failed' };
      }
      if (!request.signal.aborted) setAnswer({ slug, state });
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [slug, problem]);

  if (!slug) return { status: 'empty' };
  if (problem) return { status: 'unavailable', message: problem };
  return answer?.slug === slug ? answer.state : { status: 'checking' };
}
