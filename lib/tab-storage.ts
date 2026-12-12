// sessionStorage survives a reload and is isolated to an origin and tab.
// Some embedded browsers deny access, so keep the existing in-memory path.
export function tabGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function tabSet(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // Storage can also become unavailable after the initial read.
  }
}

const release = new Map<string, () => void>();

// Opening or duplicating a tab can copy its initial sessionStorage. A copied
// credential must not displace the original tab's live WebSocket. Browsers
// release the lock when the document goes away, including on refresh.
export async function claimTabSeat(memberId: string): Promise<boolean> {
  if (!navigator.locks) {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    return !window.opener || nav?.type === "reload";
  }
  return new Promise(resolve => {
    void navigator.locks.request("forkit:" + memberId, { ifAvailable: true }, lock => {
      resolve(!!lock);
      if (lock) return new Promise<void>(done => release.set(memberId, done));
    }).catch(() => resolve(true));
  });
}

export function releaseTabSeat(memberId: string) {
  release.get(memberId)?.();
  release.delete(memberId);
}
