import { describe, expect, it } from 'vitest';
import { forgetPushOnThisDevice, type PushBrowser } from './push-device';

function browser(endpoint: string | null) {
  const state = { unsubscribed: false };
  const b: PushBrowser = {
    current: async () =>
      endpoint
        ? {
            endpoint,
            unsubscribe: async () => {
              state.unsubscribed = true;
              return true;
            },
          }
        : null,
  };
  return { b, state };
}

describe('signing out ends the push of this browser (SEC-20)', () => {
  it('tells the register first, then the browser', async () => {
    const calls: string[] = [];
    const { b, state } = browser('https://fcm.googleapis.com/fcm/send/abc');
    const result = await forgetPushOnThisDevice(async (endpoint) => {
      calls.push(endpoint);
      expect(state.unsubscribed).toBe(false);
    }, b);
    expect(result).toBe('removed');
    expect(calls).toEqual(['https://fcm.googleapis.com/fcm/send/abc']);
    expect(state.unsubscribed).toBe(true);
  });

  it('without a subscription signs out as before', async () => {
    const calls: string[] = [];
    const { b } = browser(null);
    expect(await forgetPushOnThisDevice(async (e) => calls.push(e), b)).toBe('none');
    expect(calls).toEqual([]);
  });

  it('never blocks signing out: an error or a slow register gives up', async () => {
    const { b, state } = browser('https://fcm.googleapis.com/fcm/send/abc');
    expect(
      await forgetPushOnThisDevice(async () => {
        throw new Error('offline');
      }, b),
    ).toBe('failed');
    expect(state.unsubscribed).toBe(false);
    expect(await forgetPushOnThisDevice(() => new Promise(() => undefined), b, 10)).toBe('failed');
  });
});
