import type {
  CAMPUS_PUBLISH_RULES,
  CLASS_PUBLISH_RULES,
  CommunicationScope,
  PEOPLE_PUBLISH_RULES,
  SCHOOL_PUBLISH_RULES,
} from './vocabulary';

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
  /** Is the coordinator of the class (for `class` scope). */
  coordinatesClass?: boolean;
  /** Holds the incarico of head of the plesso today (for `campus` scope). */
  headsCampus?: boolean;
}

/**
 * Who may publish to each scope, as the school decides it (CONF-4). The administration always
 * may; a family never does: it answers through the channels made for it (justifications,
 * meetings).
 */
export interface PublishPolicy {
  school: (typeof SCHOOL_PUBLISH_RULES)[number];
  campus: (typeof CAMPUS_PUBLISH_RULES)[number];
  class: (typeof CLASS_PUBLISH_RULES)[number];
  people: (typeof PEOPLE_PUBLISH_RULES)[number];
}

/**
 * The rule before CONF-4, only a starting point: school and plesso from the administration, a
 * class from any of its teachers, named people from any member of the staff.
 */
export const DEFAULT_PUBLISH_POLICY: PublishPolicy = {
  school: 'admin',
  campus: 'admin',
  class: 'class_teachers',
  people: 'staff',
};

export type PublishRefusal =
  | 'admin_required'
  | 'class_teacher_required'
  | 'class_coordinator_required'
  | 'site_head_required'
  | 'staff_required';

export type PublishDecision = { ok: true } | { ok: false; reason: PublishRefusal };

/** May `publisher` publish to `scope` under the school's `policy`. */
export function mayPublish(
  scope: CommunicationScope,
  publisher: Publisher,
  policy: PublishPolicy,
): PublishDecision {
  if (publisher.isAdmin) return { ok: true };
  const rule: string = policy[scope];
  if (rule === 'admin') return { ok: false, reason: 'admin_required' };
  // Families and students never publish, whatever the rule.
  if (!publisher.isStaff) return { ok: false, reason: 'staff_required' };
  switch (rule) {
    case 'staff':
      return { ok: true };
    case 'site_head':
      return publisher.headsCampus ? { ok: true } : { ok: false, reason: 'site_head_required' };
    case 'coordinator':
      return publisher.coordinatesClass
        ? { ok: true }
        : { ok: false, reason: 'class_coordinator_required' };
    case 'class_teachers':
      return publisher.teachesClass
        ? { ok: true }
        : { ok: false, reason: 'class_teacher_required' };
    default:
      // A rule the register no longer knows: only the administration.
      return { ok: false, reason: 'admin_required' };
  }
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
