import { Inject, Injectable } from '@nestjs/common';
import type { PecFetch, PecFetched, PecSend, PecSent } from '@registro/contracts';
import { protocolEntries } from '@registro/db';
import { and, eq, inArray } from 'drizzle-orm';
import { hasCapability } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden } from '../common/api-errors';
import { PEC_GATEWAY } from '../common/tokens';
import type { SchoolContext } from '../school-context/school-context';
import { type PecGateway, sha256Of } from './pec-gateway';
import { registerProtocolEntry } from './register';

function requireRegistrar(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'protocol.register'))
    throw forbidden('protocol_register_required', 'Protocolla la segreteria o la presidenza.');
}

/**
 * The PEC mailbox of the school and the protocol: every message received is protocolled once,
 * incoming, with the SHA-256 of the whole message; a message sent is protocolled outgoing first.
 */
@Injectable()
export class PecService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(PEC_GATEWAY) private readonly pec: PecGateway,
  ) {}

  /** Protocols the messages of the inbox not protocolled yet (same fingerprint: already done). */
  async fetch(ctx: SchoolContext, input: PecFetch): Promise<PecFetched> {
    requireRegistrar(ctx);
    const inbox = await this.pec.inbox(ctx.schoolId);
    return this.actions.write(ctx, async (tx) => {
      const hashes = inbox.map((m) => sha256Of(m.eml));
      const known = hashes.length
        ? new Set(
            (
              await tx
                .select({ hash: protocolEntries.documentSha256 })
                .from(protocolEntries)
                .where(
                  and(
                    eq(protocolEntries.direction, 'incoming'),
                    inArray(protocolEntries.documentSha256, hashes),
                  ),
                )
            ).map((r) => r.hash),
          )
        : new Set<string | null>();
      const registered: PecFetched['registered'] = [];
      for (const message of [...inbox].sort((a, b) => +a.receivedAt - +b.receivedAt)) {
        const documentSha256 = sha256Of(message.eml);
        if (known.has(documentSha256)) continue;
        const entry = await registerProtocolEntry(tx, ctx, {
          direction: 'incoming',
          correspondent: message.from,
          subject:
            message.subject.trim().length >= 3 ? message.subject : 'Messaggio PEC senza oggetto',
          classId: input.classId,
          documentSha256,
          reserved: false,
          reservedFor: [],
        });
        known.add(documentSha256);
        registered.push({
          messageId: message.messageId,
          signature: entry.signature,
          documentSha256,
        });
      }
      return {
        result: { registered, alreadyRegistered: inbox.length - registered.length },
        record: {
          action: 'protocol.pec_fetch',
          targetId: null,
          details: { registered: registered.length },
        },
      };
    });
  }

  /** Sends a PEC, protocolled outgoing with the fingerprint of the message sent. */
  async send(ctx: SchoolContext, input: PecSend): Promise<PecSent> {
    requireRegistrar(ctx);
    const sent = await this.pec.send(ctx.schoolId, {
      to: input.to,
      subject: input.subject,
      body: input.body,
    });
    const documentSha256 = sha256Of(sent.eml);
    return this.actions.write(ctx, async (tx) => {
      const entry = await registerProtocolEntry(tx, ctx, {
        direction: 'outgoing',
        correspondent: input.to,
        subject: input.subject,
        classId: input.classId,
        documentSha256,
        reserved: false,
        reservedFor: [],
      });
      return {
        result: { messageId: sent.messageId, signature: entry.signature, documentSha256 },
        record: { action: 'protocol.pec_send', targetId: entry.id, details: { documentSha256 } },
      };
    });
  }
}
