import type { CommunicationScope } from './vocabulary';

/**
 * Communications with read receipts (presa visione): who may publish to whom, and how far the
 * acknowledgement has got. Recipients are resolved to people when publishing, so the list of
 * who has to read it does not change afterwards.
 */
export interface Publisher {
  isAdmin: boolean;
  isStaff: boolean;
  /** Has a valid teaching post in the class (for `class` scope). */
  teachesClass: boolean;
}

export type PublishDecision =
  | { ok: true }
  | { ok: false; reason: 'admin_required' | 'class_teacher_required' | 'staff_required' };

/**
 * School-wide circulars come from the administration; a class communication from its teachers
 * (or the administration); a message to named people from any staff member. Families do not
 * publish: they answer through the channels made for it (justifications, meetings).
 */
export function mayPublish(scope: CommunicationScope, publisher: Publisher): PublishDecision {
  if (publisher.isAdmin) return { ok: true };
  if (scope === 'school' || scope === 'campus') return { ok: false, reason: 'admin_required' };
  if (scope === 'class') {
    return publisher.teachesClass ? { ok: true } : { ok: false, reason: 'class_teacher_required' };
  }
  return publisher.isStaff ? { ok: true } : { ok: false, reason: 'staff_required' };
}

export interface ReceiptSummary {
  total: number;
  read: number;
  unread: number;
}

export function receiptSummary(recipients: readonly { readAt: unknown }[]): ReceiptSummary {
  const read = recipients.filter((r) => r.readAt !== null && r.readAt !== undefined).length;
  return { total: recipients.length, read, unread: recipients.length - read };
}
