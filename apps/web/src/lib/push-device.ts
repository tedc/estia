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

/**
 * Ends the push notifications of this browser for the person signed in (SEC-20): the register
 * first (`POST /me/push-subscriptions/remove`, while the session still works), then the browser
 * (`unsubscribe()`), so a shared tablet or a laboratory PC gets nothing more of theirs. Without a
 * subscription nothing happens. It never blocks signing out: after `timeoutMs`, or on any error,
 * it gives up (the worker ends the subscription anyway once the membership is over).
 */
export async function forgetPushOnThisDevice(
  remove: (endpoint: string) => Promise<unknown>,
  browser: PushBrowser = browserPush,
  timeoutMs = 3000,
): Promise<'removed' | 'none' | 'failed'> {
  const work = (async () => {
    const subscription = await browser.current();
    if (!subscription) return 'none' as const;
    await remove(subscription.endpoint);
    await subscription.unsubscribe();
    return 'removed' as const;
  })();
  const timeout = new Promise<'failed'>((resolve) =>
    setTimeout(() => resolve('failed'), timeoutMs),
  );
  return Promise.race([work.catch(() => 'failed' as const), timeout]);
}
