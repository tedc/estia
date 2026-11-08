import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  unique,
} from 'drizzle-orm/pg-core';
import { agendaItems, bodyMeetings, collegialBodies } from './bodies';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import {
  deliberationLinkKindEnum,
  deliberationOutcomeEnum,
  voteChoiceEnum,
  votingModeEnum,
} from './enums';
import { schoolYears } from './structure';
import { users } from './users';

/**
 * A deliberation of a collegial body on an item of a meeting's agenda: the text and the vote
 * (open, or secret with only the totals and the blank and invalid ballots), numbered per body (a body is of one school year) without holes. Taken with the quorum;
 * annulled with a reason, never changed: an annulled deliberation keeps its number.
 */
export const deliberations = pgTable(
  'deliberations',
  {
    ...tenantColumns(),
    bodyId: text('body_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    meetingId: text('meeting_id').notNull(),
    agendaItemId: text('agenda_item_id').notNull(),
    number: integer('number').notNull(),
    title: text('title').notNull(),
    text: text('text').notNull(),
    // The members in office (convened) and those present when voting: the quorum, recorded.
    membersCount: smallint('members_count').notNull(),
    presentCount: smallint('present_count').notNull(),
    votesFor: smallint('votes_for').notNull(),
    votesAgainst: smallint('votes_against').notNull(),
    abstentions: smallint('abstentions').notNull(),
    // A secret vote (DEL-1): only the totals, with the blank and invalid ballots; no chair's vote.
    voting: votingModeEnum('voting').notNull().default('open'),
    blankBallots: smallint('blank_ballots').notNull().default(0),
    invalidBallots: smallint('invalid_ballots').notNull().default(0),
    chairVote: voteChoiceEnum('chair_vote'),
    decidedByChair: boolean('decided_by_chair').notNull().default(false),
    outcome: deliberationOutcomeEnum('outcome').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('deliberations', t),
    unique('deliberations_number_unique').on(t.bodyId, t.number),
    index('deliberations_meeting_idx').on(t.meetingId),
    check('deliberations_number_check', sql`${t.number} > 0`),
    check('deliberations_title_check', sql`btrim(${t.title}) <> ''`),
    check('deliberations_text_check', sql`btrim(${t.text}) <> ''`),
    check(
      'deliberations_votes_check',
      sql`${t.votesFor} >= 0 and ${t.votesAgainst} >= 0 and ${t.abstentions} >= 0 and ${t.blankBallots} >= 0 and ${t.invalidBallots} >= 0 and ${t.votesFor} + ${t.votesAgainst} + ${t.abstentions} + ${t.blankBallots} + ${t.invalidBallots} between 1 and ${t.presentCount} and ${t.presentCount} <= ${t.membersCount}`,
    ),
    // Open: the majority, or the chair's vote on a tie. Secret: no chair's vote and no ballots
    // outside it; approved only with more votes for than against (blank ballots may count against,
    // by the school's regulations, so a rejection is always coherent).
    check(
      'deliberations_outcome_check',
      sql`(${t.voting} = 'open' and ${t.blankBallots} = 0 and ${t.invalidBallots} = 0 and ((${t.votesFor} > ${t.votesAgainst} and ${t.outcome} = 'approved') or (${t.votesFor} < ${t.votesAgainst} and ${t.outcome} = 'rejected') or (${t.votesFor} = ${t.votesAgainst} and (${t.outcome} = 'rejected' or (${t.decidedByChair} and ${t.chairVote} = 'for'))))) or (${t.voting} = 'secret' and ${t.chairVote} is null and not ${t.decidedByChair} and (${t.outcome} = 'rejected' or ${t.votesFor} > ${t.votesAgainst}))`,
    ),
    sameSchool(
      'deliberations_body_fk',
      { schoolId: t.schoolId, column: t.bodyId },
      collegialBodies,
    ),
    sameSchool(
      'deliberations_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'deliberations_meeting_fk',
      { schoolId: t.schoolId, column: t.meetingId },
      bodyMeetings,
    ),
    sameSchool(
      'deliberations_agenda_item_fk',
      { schoolId: t.schoolId, column: t.agendaItemId },
      agendaItems,
    ),
  ],
);

/**
 * An act a deliberation authorises (kind and id): written with the act, never changed. For the
 * limits on assessments the act is the school itself (the change is in `audit_log`).
 */
export const deliberationLinks = pgTable(
  'deliberation_links',
  {
    ...tenantColumns(),
    deliberationId: text('deliberation_id').notNull(),
    kind: deliberationLinkKindEnum('kind').notNull(),
    targetId: text('target_id').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('deliberation_links', t),
    index('deliberation_links_deliberation_idx').on(t.deliberationId),
    index('deliberation_links_target_idx').on(t.kind, t.targetId),
    check('deliberation_links_target_check', sql`btrim(${t.targetId}) <> ''`),
    sameSchool(
      'deliberation_links_deliberation_fk',
      { schoolId: t.schoolId, column: t.deliberationId },
      deliberations,
    ),
  ],
);
