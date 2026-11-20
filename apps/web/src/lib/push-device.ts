/** What the browser offers about push, as far as signing out needs it. */
export interface PushBrowser {
  current(): Promise<{ endpoint: string; unsubscribe(): Promise<boolean> } | null>;
}

/** The push subscription of this browser, or null where there is none or no service worker. */
export const browserPush: PushBrowser = {
  async current() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    const registration = await navigator.serviceWorker.getRegistration('/');
    return (await registration?.pushManager.getSubscription()) ?? null;
  },
};

/** The work, or `'failed'` on an error or after `ms`; the timer never outlives the work. */
async function within<T>(work: Promise<T>, ms: number): Promise<T | 'failed'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'failed'>((resolve) => {
    timer = setTimeout(() => resolve('failed'), ms);
  });
  try {
    return await Promise.race([work.catch(() => 'failed' as const), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ends the push notifications of this browser for the person signed in (SEC-20): the register
 * first (`POST /me/push-subscriptions/remove`, while the session still works), then the browser
 * (`unsubscribe()`), so a shared tablet or a laboratory PC gets nothing more of theirs. The browser
 * unsubscribes even when the register cannot be reached (offline, slow, an error): the push
 * service then forgets the endpoint, the register's next push gets 404/410 and ends the
 * subscription there too. Without a subscription nothing happens. It never blocks signing out:
 * each step gives up after `timeoutMs`.
 */
export async function forgetPushOnThisDevice(
  remove: (endpoint: string) => Promise<unknown>,
  browser: PushBrowser = browserPush,
  timeoutMs = 3000,
): Promise<'removed' | 'none' | 'failed'> {
  const subscription = await within(browser.current(), timeoutMs);
  if (subscription === 'failed') return 'failed';
  if (!subscription) return 'none';
  const told = await within(
    remove(subscription.endpoint).then(() => 'told' as const),
    timeoutMs,
  );
  const forgotten = await within(subscription.unsubscribe(), timeoutMs);
  return told === 'told' && forgotten === true ? 'removed' : 'failed';
}
