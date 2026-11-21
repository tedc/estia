import { Inject, Injectable } from '@nestjs/common';
import type {
  AccessibilityLinks,
  AccessibilityReport,
  AnswerAccessibilityReport,
  CreatedResponse,
  SubmitAccessibilityReport,
  SubmittedAccessibilityReport,
} from '@registro/contracts';
import { accessibilityReports, type Database, withTenant } from '@registro/db';
import {
  ACCESSIBILITY_RESPONSE_DAYS,
  AGID_PROCEDURE_URL,
  accessibilityAnswerDue,
  accessibilityDaysLeft,
  checkAccessibilityReport,
  newId,
} from '@registro/domain';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { publicSchool } from '../albo/public.service';
import { PRESIDENZA_ROLES, requireAnyRole } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { DATABASE } from '../common/tokens';
import type { SchoolContext } from '../school-context/school-context';
import { ACCESSIBILITY, schoolOf } from '../school-settings/criteria';

const REPORT_PROBLEMS = {
  looks_automated: 'Il modulo non è stato compilato da una persona.',
  body_missing: 'Scrivi che cosa non hai potuto fare e in quale pagina.',
  body_too_long: 'La segnalazione supera i 4000 caratteri: accorciala.',
  email_invalid: 'L’indirizzo email non è valido: correggilo o lascialo vuoto.',
} as const;

/**
 * The accessibility obligations of the school (A11Y-16, Legge 4/2004): the links every page shows
 * (statement, report, procedure at AgID) and the reports of barriers. A report comes from the
 * public form, signed in or not, written by the system under the school's policies; the
 * presidenza sees the open ones with the days left of the 30 and writes the answer, once.
 */
@Injectable()
export class AccessibilityService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(DATABASE) private readonly db: Database,
  ) {}

  /** The links of a school found by its codice meccanografico, for the public pages. */
  async publicLinks(ministryCode: string): Promise<AccessibilityLinks> {
    const school = await publicSchool(this.db, ministryCode);
    const settings = await withTenant(this.db, school.id, async (tx) => {
      const row = await schoolOf(tx);
      if (!row) throw notFound('school_not_found', 'Scuola inesistente.');
      return ACCESSIBILITY.read(row);
    });
    return linksOf({ name: school.name, ministryCode: school.ministryCode }, settings);
  }

  /** The same links for whoever is signed in, whatever their role (families and students too). */
  links(ctx: SchoolContext): Promise<AccessibilityLinks> {
    return this.actions.read(ctx, async (tx) => {
      const row = await schoolOf(tx);
      if (!row) throw new Error('school row not visible in its own context');
      return linksOf({ name: row.name, ministryCode: row.ministryCode }, ACCESSIBILITY.read(row));
    });
  }

  async submit(
    ministryCode: string,
    input: SubmitAccessibilityReport,
  ): Promise<SubmittedAccessibilityReport> {
    const check = checkAccessibilityReport({ ...input, honeypot: input.website });
    if (!check.ok) throw badRequest(check.reason, REPORT_PROBLEMS[check.reason]);
    const school = await publicSchool(this.db, ministryCode);
    const id = newId('accessibilityReport');
    const now = new Date();
    return this.actions.system(school.id, async (tx) => {
      await tx.insert(accessibilityReports).values({
        id,
        schoolId: school.id,
        createdAt: now,
        ...check.value,
      });
      return {
        result: { id, answerBy: accessibilityAnswerDue(now).toISOString() },
        // Never the text nor the contact in the audit details: the row has them.
        record: { action: 'accessibility_report.submit', targetId: id, details: {} },
      };
    });
  }

  /** Open reports first, the oldest on top (it has the fewest days left); then the answered. */
  reports(ctx: SchoolContext): Promise<AccessibilityReport[]> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(accessibilityReports)
        .orderBy(
          sql`${accessibilityReports.answeredAt} is not null`,
          asc(accessibilityReports.createdAt),
          desc(accessibilityReports.id),
        );
      const now = new Date();
      return rows.map((r) => ({
        id: r.id,
        createdAt: r.createdAt.toISOString(),
        body: r.body,
        contactEmail: r.contactEmail,
        page: r.page,
        answer: r.answer,
        answeredAt: r.answeredAt?.toISOString() ?? null,
        answeredBy: r.answeredBy,
        answerBy: accessibilityAnswerDue(r.createdAt).toISOString(),
        daysLeft: r.answeredAt ? null : accessibilityDaysLeft(r.createdAt, now),
      }));
    });
  }

  /** The answer, once: who wrote it and when stay with it. */
  answer(
    ctx: SchoolContext,
    id: string,
    input: AnswerAccessibilityReport,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [report] = await tx
        .select()
        .from(accessibilityReports)
        .where(eq(accessibilityReports.id, id));
      if (!report) throw notFound('accessibility_report_not_found', 'Segnalazione inesistente.');
      if (report.answeredAt)
        throw unprocessable(
          'accessibility_report_answered',
          'La segnalazione ha già una risposta: non si riscrive.',
        );
      await tx
        .update(accessibilityReports)
        .set({ answer: input.answer, answeredAt: new Date(), answeredBy: ctx.userId })
        .where(eq(accessibilityReports.id, id));
      return {
        result: { id },
        record: {
          action: 'accessibility_report.answer',
          targetId: id,
          details: { late: accessibilityDaysLeft(report.createdAt, new Date()) < 0 },
        },
      };
    });
  }
}

function linksOf(
  school: { name: string; ministryCode: string },
  settings: { statementUrl: string | null; contactEmail: string | null },
): AccessibilityLinks {
  return {
    school,
    statementUrl: settings.statementUrl,
    contactEmail: settings.contactEmail,
    responseDays: ACCESSIBILITY_RESPONSE_DAYS,
    agidProcedureUrl: AGID_PROCEDURE_URL,
  };
}
