import { useEffect, useState } from 'react';
import api from '../api/axios';
import { slugProblem } from '../utils/slug';
import i18n from '../i18n';

export type SlugState =
  | { status: 'empty' | 'checking' | 'available' | 'failed' }
  | { status: 'unavailable'; message: string };

/** As it is kept: the text is chosen when it is shown, in the language of that moment. */
type Answer = { status: 'available' | 'failed' } | { status: 'unavailable'; reason?: string };

const REASONS = ['taken', 'used', 'reserved', 'invalid'];
const DELAY_MS = 400;

/** Whether the typed name can be had. An answer only ever counts for the text it was asked for. */
export function useSlugCheck(slug: string): SlugState {
  const [answer, setAnswer] = useState<{ slug: string; state: Answer } | null>(null);
  const problem = slug ? slugProblem(slug) : null;

  useEffect(() => {
    if (!slug || problem) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      let state: Answer;
      try {
        const { data } = await api.get<{ available: boolean; reason?: string }>(`/aliases/check/${slug}`, {
          signal: request.signal,
        });
        state = data.available
          ? { status: 'available' }
          : { status: 'unavailable', reason: data.reason };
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
  if (answer?.slug !== slug) return { status: 'checking' };
  if (answer.state.status !== 'unavailable') return answer.state;
  const { reason = '' } = answer.state;
  return { status: 'unavailable', message: i18n.t(REASONS.includes(reason) ? `slug.${reason}` : 'slug.unavailable') };
}
