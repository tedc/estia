import { DEFAULT_PUSH_SERVICE_HOSTS, type PushDetail } from '@registro/domain';
import { describe, expect, it } from 'vitest';
import { LogTransport, type OutgoingNotification } from './deliver';
import { type LiveSubscription, PushServiceError, PushTransport } from './push';
import { FakeWebPushSender } from './web-push';

const KEYS = {
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};
const PHONE = 'https://fcm.googleapis.com/fcm/send/telefono';
const LAPTOP = 'https://updates.push.services.mozilla.com/wpush/v2/portatile';

/** An in-memory store: the browsers of each person, the school's choice. */
function memoryStore(browsers: Record<string, string[]>, detail: PushDetail = 'kind') {
  const expired: string[] = [];
  const subs = new Map<string, LiveSubscription[]>(
    Object.entries(browsers).map(([user, endpoints]) => [
      user,
      endpoints.map((endpoint) => ({ id: endpoint, endpoint, ...KEYS })),
    ]),
  );
  return {
    expired,
    store: {
      live: async (_school: string, user: string) =>
        (subs.get(user) ?? []).filter((s) => !expired.includes(s.id)),
      expire: async (_school: string, id: string) => {
        expired.push(id);
      },
      detail: async () => detail,
    },
  };
}

function setUp(browsers: Record<string, string[]>, detail: PushDetail = 'kind') {
  const sender = new FakeWebPushSender();
  const lines: string[] = [];
  const memory = memoryStore(browsers, detail);
  const transport = new PushTransport(
    sender,
    memory.store,
    'https://registro.scuola.example',
    DEFAULT_PUSH_SERVICE_HOSTS,
    new LogTransport((l) => lines.push(l)),
  );
  return { sender, transport, lines, expired: memory.expired };
}

const grade: OutgoingNotification = {
  id: 'ntf_1',
  schoolId: 'sch_1',
  userId: 'usr_mamma',
  kind: 'grade',
  channel: 'push',
  targetId: 'grd_1',
};

describe('the push transport of the worker (NOT-3)', () => {
  it('sends the kind of news to every browser of the person, never the act', async () => {
    const { sender, transport } = setUp({ usr_mamma: [PHONE, LAPTOP] });
    expect(await transport.send(grade)).toBeUndefined();
    expect(sender.sent.map((s) => s.endpoint)).toEqual([PHONE, LAPTOP]);
    expect(sender.sent[0]).toEqual({
      endpoint: PHONE,
      payload: {
        title: 'Registro',
        body: 'Un nuovo voto sul registro',
        url: 'https://registro.scuola.example',
      },
      ttlSeconds: 86400,
      urgency: 'normal',
    });
    expect(JSON.stringify(sender.sent)).not.toContain('grd_1');
  });

  it('says only that there is news when the school wants so', async () => {
    const { sender, transport } = setUp({ usr_mamma: [PHONE] }, 'generic');
    await transport.send(grade);
    expect(sender.sent[0]?.payload).toMatchObject({ body: 'C’è una novità per te sul registro' });
  });

  it('hurries a substitution, and sends the digest as one message', async () => {
    const { sender, transport } = setUp({ usr_prof: [PHONE] });
    await transport.send({ ...grade, userId: 'usr_prof', kind: 'substitution' });
    expect(sender.sent[0]).toMatchObject({ urgency: 'high' });
    await transport.sendDigest({
      schoolId: 'sch_1',
      userId: 'usr_prof',
      channel: 'push',
      items: [grade, { ...grade, id: 'ntf_2' }],
    });
    expect(sender.sent[1]?.payload).toMatchObject({ body: 'Oggi ci sono 2 novità per te' });
  });

  it('skips who has no browser, and never puts an invitation on a lock screen', async () => {
    const { sender, transport } = setUp({ usr_mamma: [PHONE] });
    expect(await transport.send({ ...grade, userId: 'usr_papa' })).toEqual({
      skipped: 'no_push_subscription',
    });
    expect(await transport.send({ ...grade, kind: 'invitation', link: 'https://x' })).toEqual({
      skipped: 'invitation_by_email_only',
    });
    expect(sender.sent).toEqual([]);
  });

  it('ends a subscription the push service says is gone, and keeps the others', async () => {
    const { sender, transport, expired } = setUp({ usr_mamma: [PHONE, LAPTOP] });
    sender.answers.set(PHONE, 410);
    expect(await transport.send(grade)).toBeUndefined();
    expect(expired).toEqual([PHONE]);
    expect(sender.sent.map((s) => s.endpoint)).toEqual([LAPTOP]);
    sender.answers.set(LAPTOP, 404);
    expect(await transport.send(grade)).toEqual({ skipped: 'no_push_subscription' });
    expect(expired).toEqual([PHONE, LAPTOP]);
  });

  it('throws when the service refuses, so the worker tries again', async () => {
    const { sender, transport } = setUp({ usr_mamma: [PHONE] });
    sender.answers.set(PHONE, 503);
    await expect(transport.send(grade)).rejects.toBeInstanceOf(PushServiceError);
  });

  it('never posts to an address that is not a push service', async () => {
    const { sender, transport } = setUp({ usr_mamma: ['https://192.168.1.10/hook'] });
    expect(await transport.send(grade)).toEqual({ skipped: 'no_push_subscription' });
    expect(sender.sent).toEqual([]);
  });

  it('hands other channels to the next transport', async () => {
    const { sender, transport, lines } = setUp({ usr_mamma: [PHONE] });
    await transport.send({ ...grade, channel: 'email' });
    expect(sender.sent).toEqual([]);
    expect(lines).toHaveLength(1);
  });
});
