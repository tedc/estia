import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  IssuedStaffCertificate,
  IssueStaffCertificate,
  PendingCertificateRequest,
  StaffCertificate,
} from '@registro/contracts';
import {
  memberships,
  protocolEntries,
  schools,
  staffCertificates,
  staffContracts,
  staffRequests,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  type CertificateRequestRefusal,
  certificateRequestProblem,
  checkDeclarationText,
  DECLARATION_PLACEHOLDERS,
  fillDeclaration,
  newId,
  protocolSignature,
  servicePeriods,
  staffCertificateForm,
  staffCertificateSubject,
  weeklyHoursText,
} from '@registro/domain';
import { and, desc, eq, gte, isNull, lte, or, type SQL } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { notify } from '../common/notify';
import { STORAGE } from '../common/tokens';
import { registerProtocolEntry } from '../protocol/register';
import { titolarioClass } from '../protocol/titolario';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { staffCertificatePolicyOf } from '../school-settings/criteria';
import type { FileStorage } from '../storage/storage';
import {
  type CertificateContent,
  certificatePdf,
  EMPLOYMENT_LABELS,
  QUALIFICATION_LABELS,
} from './certificate-pdf';
import { fileForStaff } from './personal-file';
import { staffMember } from './staff-records.service';

const REQUEST_PROBLEMS: Record<CertificateRequestRefusal, string> = {
  not_a_certificate_request: 'La domanda non chiede un certificato.',
  other_person: 'La domanda è di un’altra persona.',
  request_withdrawn: 'La domanda è stata ritirata.',
  already_issued: 'Per questa domanda il certificato è già stato rilasciato.',
};

const italian = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/**
 * Certificates of service and declarations of the personnel (PERS-11). The office of the
 * personnel issues them from the personal file, in the form the school chose (a digital act kept
 * with its fingerprint, or paper to print and sign); each is registered in the outgoing protocol,
 * reserved to the person, filed in the fascicolo personale and notified. A request of the desk
 * (`certificate`) is answered by issuing it. Never edited: a wrong one is cancelled with a reason.
 */
@Injectable()
export class StaffCertificatesService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(STORAGE) private readonly storage: FileStorage,
  ) {}

  issue(
    ctx: SchoolContext,
    userId: string,
    input: IssueStaffCertificate,
  ): Promise<IssuedStaffCertificate> {
    requireOffice(ctx);
    const id = newId('staffCertificate');
    return this.actions.write(ctx, async (tx) => {
      const person = await staffMember(tx, userId);
      const policy = await staffCertificatePolicyOf(tx);
      const form = staffCertificateForm(policy, input.form);
      if (!form.ok)
        throw unprocessable(
          'form_not_allowed',
          policy.defaultForm === 'digital'
            ? 'La scuola rilascia i certificati solo come documento informatico.'
            : 'La scuola rilascia i certificati solo su carta.',
        );
      if (input.requestId) {
        const [request] = await tx
          .select()
          .from(staffRequests)
          .where(eq(staffRequests.id, input.requestId))
          .for('update');
        if (!request) throw notFound('staff_request_not_found', 'Domanda inesistente.');
        const problem = certificateRequestProblem(
          { ...request, cancelled: request.cancelledAt !== null },
          userId,
        );
        if (problem) throw unprocessable(problem, REQUEST_PROBLEMS[problem]);
      }
      if (input.body) {
        const text = checkDeclarationText(input.body);
        if (!text.ok)
          throw badRequest(
            'unknown_placeholder',
            `Il segnaposto {${text.placeholder}} non esiste: usa ${DECLARATION_PLACEHOLDERS.map((p) => `{${p}}`).join(', ')}.`,
          );
      }

      const today = todayInItaly();
      const rows = await tx
        .select()
        .from(staffContracts)
        .where(eq(staffContracts.userId, userId))
        .orderBy(desc(staffContracts.validFrom));
      const periods = servicePeriods(
        rows.map((r) => ({
          validFrom: r.validFrom,
          serviceEndOn: r.serviceEndOn,
          qualification: r.qualification,
          employmentKind: r.employmentKind,
          competitionClass: r.competitionClass,
          weeklyMinutes: r.weeklyMinutes,
          partTimePercent: r.partTimePercent,
          cancelled: r.cancelledAt !== null,
          recordedAt: r.createdAt.toISOString(),
        })),
        today,
      );
      if (input.kind === 'service' && periods.length === 0)
        throw unprocessable(
          'no_service_periods',
          'Il fascicolo non ha periodi di servizio: registra prima lo stato giuridico.',
        );
      const current = periods[periods.length - 1] ?? null;
      const [school] = await tx
        .select({ name: schools.name, ministryCode: schools.ministryCode })
        .from(schools);
      if (!school) throw notFound('school_not_found', 'Scuola inesistente.');
      const [user] = await tx
        .select({ taxCode: users.taxCode })
        .from(users)
        .where(eq(users.id, userId));
      const title = input.kind === 'service' ? 'Certificato di servizio' : (input.title ?? '');
      const body =
        input.kind === 'declaration' && input.body
          ? fillDeclaration(input.body, {
              name: person.displayName,
              qualification: current?.qualification
                ? (QUALIFICATION_LABELS[current.qualification] ?? current.qualification)
                : null,
              employment: current?.employmentKind
                ? (EMPLOYMENT_LABELS[current.employmentKind] ?? current.employmentKind)
                : null,
              competitionClass: current?.competitionClass ?? null,
              // The first day in this school, not in the school system (`serviceStartOn`).
              serviceStart: periods[0] ? italian(periods[0].from) : null,
              weeklyHours: weeklyHoursText(current?.weeklyMinutes ?? null),
              school: school.name,
              date: italian(today),
            })
          : null;

      const classId = await titolarioClass(tx, ctx, policy.classCode, 'Certificati del personale');
      const protocol = await registerProtocolEntry(tx, ctx, {
        direction: 'outgoing',
        correspondent: person.displayName,
        subject: staffCertificateSubject(input.kind, title),
        classId,
        reserved: true,
        reservedFor: [userId],
      });
      const content: CertificateContent = {
        school,
        person: { displayName: person.displayName, taxCode: user?.taxCode ?? null },
        kind: input.kind,
        form: form.form,
        title,
        periods: input.kind === 'service' ? periods : [],
        includeHours: policy.includeHours,
        body,
        purpose: input.purpose ?? null,
        issuedOn: today,
        protocolSignature: protocol.signature,
        signer: { role: policy.signer, name: await signerName(tx, policy.signer, today) },
        signatureNote:
          form.form === 'digital' && policy.digitalSignatureNote
            ? policy.digitalSignatureNote
            : null,
      };
      // A digital act: the PDF is the original, written once to the storage with its fingerprint.
      let storageKey: string | null = null;
      let documentSha256: string | null = null;
      if (form.form === 'digital') {
        const pdf = Buffer.from(await certificatePdf(content));
        documentSha256 = createHash('sha256').update(pdf).digest('hex');
        storageKey = `${ctx.schoolId}/${id}`;
        await this.storage.put(storageKey, pdf, 'application/pdf');
      }
      await tx.insert(staffCertificates).values({
        id,
        schoolId: ctx.schoolId,
        userId,
        kind: input.kind,
        form: form.form,
        title,
        purpose: input.purpose ?? null,
        content: content as unknown as Record<string, unknown>,
        requestId: input.requestId ?? null,
        protocolEntryId: protocol.id,
        storageKey,
        documentSha256,
        issuedBy: ctx.userId,
      });
      await fileForStaff(tx, ctx, userId, protocol.id);
      if (input.requestId)
        await tx
          .update(staffRequests)
          .set({
            status: 'approved',
            decidedBy: ctx.userId,
            decidedAt: new Date(),
            decisionProtocolEntryId: protocol.id,
          })
          .where(eq(staffRequests.id, input.requestId));
      // The person hears it is ready: the id only, the document is behind the login.
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'staff_certificate',
        targetId: id,
        userIds: [userId],
      });
      // The text of a declaration stays out of the audit log: kind, form, protocol, fingerprint.
      return {
        result: { id, form: form.form, protocolSignature: protocol.signature, documentSha256 },
        record: {
          action: 'staff_certificate.issue',
          targetId: id,
          details: {
            userId,
            kind: input.kind,
            form: form.form,
            protocol: protocol.signature,
            documentSha256,
            requestId: input.requestId ?? null,
          },
        },
      };
    });
  }

  /** The certificates of a person: the office, or the person. */
  list(ctx: SchoolContext, userId: string): Promise<StaffCertificate[]> {
    if (userId !== ctx.userId && !hasCapability(ctx, 'staff.admin'))
      throw forbidden('role_required', 'I certificati li vedono la segreteria e la persona.');
    return this.actions.read(ctx, (tx) => rowsOf(tx, eq(staffCertificates.userId, userId)));
  }

  /**
   * The PDF: the digital original from the storage, or the paper one printed again from what it
   * printed. Each download leaves an audit line.
   */
  async pdf(ctx: SchoolContext, id: string): Promise<{ body: Buffer; filename: string }> {
    const row = await this.actions.write(ctx, async (tx) => {
      const [found] = await tx.select().from(staffCertificates).where(eq(staffCertificates.id, id));
      // Someone else's certificate is not even named.
      if (!found || (found.userId !== ctx.userId && !hasCapability(ctx, 'staff.admin')))
        throw notFound('staff_certificate_not_found', 'Certificato inesistente.');
      return {
        result: found,
        record: { action: 'staff_certificate.download', targetId: id, details: {} },
      };
    });
    const body = row.storageKey
      ? await this.storage.get(row.storageKey)
      : Buffer.from(await certificatePdf(row.content as unknown as CertificateContent));
    const filename = row.kind === 'service' ? 'certificato-di-servizio.pdf' : 'dichiarazione.pdf';
    return { body, filename };
  }

  /** A wrong certificate is cancelled with a reason; its protocol entry is cancelled apart. */
  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffCertificates).where(eq(staffCertificates.id, id));
      if (!row) throw notFound('staff_certificate_not_found', 'Certificato inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'Il certificato è già annullato.');
      await tx
        .update(staffCertificates)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffCertificates.id, id));
      return {
        result: { id },
        record: { action: 'staff_certificate.cancel', targetId: id, details: input },
      };
    });
  }

  /** The requests of certificates at the desk still waiting for the office. */
  pendingRequests(ctx: SchoolContext): Promise<PendingCertificateRequest[]> {
    requireOffice(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          r: staffRequests,
          applicantName: users.displayName,
          number: protocolEntries.number,
          year: protocolEntries.year,
        })
        .from(staffRequests)
        .innerJoin(users, eq(users.id, staffRequests.applicantId))
        .innerJoin(protocolEntries, eq(protocolEntries.id, staffRequests.protocolEntryId))
        .where(
          and(
            eq(staffRequests.kind, 'certificate'),
            eq(staffRequests.status, 'pending'),
            isNull(staffRequests.cancelledAt),
          ),
        )
        .orderBy(staffRequests.createdAt);
      return rows.map(({ r, applicantName, number, year }) => ({
        id: r.id,
        applicantId: r.applicantId,
        applicantName,
        startsOn: r.startsOn,
        endsOn: r.endsOn,
        reason: r.reason,
        protocolSignature: protocolSignature(number, year),
        submittedAt: r.createdAt.toISOString(),
      }));
    });
  }
}

function requireOffice(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'staff.admin'))
    throw forbidden('role_required', 'I certificati li rilascia la segreteria del personale.');
}

/** Who holds the signer's role today, to print the name under the signature. */
async function signerName(
  tx: TenantTransaction,
  role: 'principal' | 'dsga',
  today: string,
): Promise<string | null> {
  const [row] = await tx
    .select({ displayName: users.displayName })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.role, role),
        or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
      ),
    )
    .limit(1);
  return row?.displayName ?? null;
}

async function rowsOf(tx: TenantTransaction, where: SQL | undefined): Promise<StaffCertificate[]> {
  const rows = await tx
    .select({
      c: staffCertificates,
      displayName: users.displayName,
      number: protocolEntries.number,
      year: protocolEntries.year,
    })
    .from(staffCertificates)
    .innerJoin(users, eq(users.id, staffCertificates.userId))
    .innerJoin(protocolEntries, eq(protocolEntries.id, staffCertificates.protocolEntryId))
    .where(where)
    .orderBy(desc(staffCertificates.createdAt));
  return rows.map(({ c, displayName, number, year }) => ({
    id: c.id,
    userId: c.userId,
    displayName,
    kind: c.kind,
    form: c.form,
    title: c.title,
    purpose: c.purpose,
    protocolSignature: protocolSignature(number, year),
    issuedAt: c.createdAt.toISOString(),
    issuedBy: c.issuedBy,
    requestId: c.requestId,
    documentSha256: c.documentSha256,
    cancellation: cancellationOf(c),
  }));
}
