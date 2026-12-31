/**
 * Every open tab hears of a new email; one of them acts on it. A visible tab goes
 * before hidden ones, so that nothing pops up while the app is being looked at.
 */
const CHANNEL = 'minutemail.notifications';
const WAIT_MS = 300;
const FORGET_MS = 10_000;

interface Claim {
  id: string;
  rank: string;
}

export function createElection(tabId: string = Math.random().toString(36).slice(2)) {
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  /** Per email, the best rank another tab has claimed it with. Lower is better. */
  const others = new Map<string, string>();

  if (channel) {
    channel.onmessage = ({ data }: MessageEvent<Claim>) => {
      const best = others.get(data.id);
      if (best === undefined) setTimeout(() => others.delete(data.id), FORGET_MS);
      if (best === undefined || data.rank < best) others.set(data.id, data.rank);
    };
  }

  return {
    /** True for the one tab that should act. */
    async claim(id: string, isVisible: boolean): Promise<boolean> {
      if (!channel) return true;
      const rank = `${isVisible ? 0 : 1}-${tabId}`;
      channel.postMessage({ id, rank } satisfies Claim);
      await new Promise((done) => setTimeout(done, WAIT_MS));
      const best = others.get(id);
      return best === undefined || rank < best;
    },
    close: () => channel?.close(),
  };
}
