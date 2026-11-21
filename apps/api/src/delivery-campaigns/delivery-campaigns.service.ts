import { Injectable } from '@nestjs/common';
import type {
  CancelPaperDelivery,
  ChangeDeliveryDeadline,
  CreateDeliveryCampaign,
  CreatedResponse,
  DeliveriesQuery,
  DeliveryCampaign,
  DeliveryCampaignListQuery,
  DeliveryDashboard,
  DeliveryRow,
  MyDelivery,
  OfficeToday,
  RecordPaperDelivery,
} from '@registro/contracts';
import {
  campuses,
  classGroups,
  deliveryCampaigns,
  deliveryPaperRecords,
  documentTemplates,
  documentTemplateVersions,
  memberships,
  schoolDocuments,
  schoolYears,
  subjects,
  type TenantTransaction,
  teachings,
  users,
} from '@registro/db';
import {
  type ActChannel,
  AUDIENCES_OF_SCOPE,
  actChannelOf,
  campaignOpen,
  checkDeliveryCampaign,
  checkPaperRecord,
  classLabel,
  type DeliveryAudience,
  type DeliveryCsvRow,
  type DocumentTemplateScope,
  deliveriesCsv,
  deliveryCampaignStatus,
  deliveryCounts,
  deliveryState,
  newId,
  proposedDeadline,
  rolesWith,
  type TemplateDeadline,
  templateApplies,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { ADMIN_ROLES, hasAnyRole, requireAnyRole, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

type CampaignRow = typeof deliveryCampaigns.$inferSelect;
type TemplateRow = typeof documentTemplates.$inferSelect;
type ClassRow = typeof classGroups.$inferSelect;
type DocRow = typeof schoolDocuments.$inferSelect;

const PERSONNEL = rolesWith('staff.member');

const REFUSALS = {
  campaign_closed: 'La consegna è chiusa: non cambia più.',
  campaign_cancelled: 'La consegna è annullata: non cambia più.',
  paper_not_used: 'Il modello si consegna solo nel registro: la scuola non lo prende su carta.',
  already_marked: 'La consegna su carta è già registrata: annullala prima, con un motivo.',
} as const;

/** The template of a campaign with what its latest version says about deadline and paper. */
interface CampaignTemplate {
  template: TemplateRow;
  channel: ActChannel;
  deadline: TemplateDeadline;
}

/** One expected document of a campaign, before its state is read. */
interface Expected {
  objectId: string;
  teachingId: string | null;
  cls: ClassRow | null;
  subjectName: string | null;
  personId: string | null;
}

/**
 * Delivery campaigns (DOC-4): the office or the presidenza asks a document of a template from the
 * teaching posts of some classes, the coordinators or chosen people, by a deadline, and follows
 * who handed it in, who is late, whose document was sent back. Handing in is the document's own
 * «Consegna» (`POST /documents/:id/submit`): it reaches the recipients of the template inside the
 * register. A paper delivery recorded by the office counts as handed in.
 */
@Injectable()
export class DeliveryCampaignsService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateDeliveryCampaign): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const { template, deadline: proposal } = await campaignTemplate(tx, input.templateId);
      if (template.cancelledAt)
        throw unprocessable('template_retired', 'Il modello è ritirato: non si chiede più.');
      if (template.scope === 'project')
        throw unprocessable(
          'scope_not_available',
          'I progetti non sono ancora nel registro: la consegna dei referenti arriva con loro.',
        );
      const year = await yearOf(tx, input.schoolYearId);
      const deadline = input.deadline ?? proposedDeadline(proposal, year);
      if (!deadline)
        throw badRequest(
          'deadline_required',
          'Il modello non propone una scadenza per quest’anno: indicala.',
        );
      const check = checkDeliveryCampaign(template.scope, {
        title: input.title,
        note: input.note ?? null,
        audience: input.audience,
        classGroupIds: input.classGroupIds,
        personIds: input.personIds,
        deadline,
      });
      if (!check.ok)
        throw badRequest(
          'campaign_invalid',
          `Consegna non valida: ${check.problems.map((p) => `${p.code} (${p.path})`).join('; ')}.`,
        );
      if (input.classGroupIds.length > 0) {
        const found = await tx
          .select({ id: classGroups.id })
          .from(classGroups)
          .where(
            and(
              inArray(classGroups.id, input.classGroupIds),
              eq(classGroups.schoolYearId, year.id),
            ),
          );
        if (found.length !== input.classGroupIds.length)
          throw notFound('class_not_found', 'Una delle classi non è di quest’anno della scuola.');
      }
      if (input.personIds.length > 0) {
        const found = await tx
          .selectDistinct({ userId: memberships.userId })
          .from(memberships)
          .where(
            and(inArray(memberships.userId, input.personIds), inArray(memberships.role, PERSONNEL)),
          );
        if (found.length !== input.personIds.length)
          throw notFound('person_not_found', 'Una delle persone non è del personale della scuola.');
      }
      const id = newId('deliveryCampaign');
      await tx.insert(deliveryCampaigns).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: year.id,
        templateId: template.id,
        title: input.title,
        note: input.note || null,
        audience: input.audience,
        classGroupIds: input.classGroupIds,
        personIds: input.personIds,
        deadline,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'delivery_campaign.create',
          targetId: id,
          details: {
            templateId: template.id,
            audience: input.audience,
            deadline,
            proposed: input.deadline === undefined,
            classes: input.classGroupIds.length,
            people: input.personIds.length,
          },
        },
      };
    });
  }

  list(ctx: SchoolContext, query: DeliveryCampaignListQuery): Promise<DeliveryCampaign[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(deliveryCampaigns)
        .where(
          query.schoolYearId ? eq(deliveryCampaigns.schoolYearId, query.schoolYearId) : undefined,
        )
        .orderBy(desc(deliveryCampaigns.deadline), asc(deliveryCampaigns.id));
      const result: DeliveryCampaign[] = [];
      for (const row of rows) result.push((await dashboardOf(tx, row, {})).campaign);
      return result;
    });
  }

  dashboard(ctx: SchoolContext, id: string, query: DeliveriesQuery): Promise<DeliveryDashboard> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => dashboardOf(tx, await campaign(tx, id), query));
  }

  /** The dashboard as CSV, with the same filters, and a file name. */
  async csv(
    ctx: SchoolContext,
    id: string,
    query: DeliveriesQuery,
  ): Promise<{ csv: string; filename: string }> {
    const { campaign: c, rows } = await this.dashboard(ctx, id, query);
    const csvRows: DeliveryCsvRow[] = rows.map((r) => ({
      className: r.className,
      campusName: r.campusName,
      schoolOrder: r.schoolOrder,
      subjectName: r.subjectName,
      personName: r.personName,
      state: r.state,
      channel: r.channel,
      deliveredOn: r.deliveredOn,
    }));
    const slug = c.title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    return { csv: deliveriesCsv(csvRows), filename: `consegne-${slug || c.id}.csv` };
  }

  /** What the person must hand in, in the open campaigns: one row per expected document. */
  mine(ctx: SchoolContext): Promise<MyDelivery[]> {
    // Only the personnel hands documents in: a student or a guardian reads no campaign at all.
    if (!hasAnyRole(ctx, PERSONNEL)) return Promise.resolve([]);
    return this.actions.read(ctx, async (tx) => {
      const open = await tx
        .select()
        .from(deliveryCampaigns)
        .where(and(isNull(deliveryCampaigns.closedAt), isNull(deliveryCampaigns.cancelledAt)))
        .orderBy(asc(deliveryCampaigns.deadline), asc(deliveryCampaigns.id));
      const result: MyDelivery[] = [];
      for (const row of open) {
        if (!mayConcern(row, ctx.userId)) continue;
        const { campaign: c, rows } = await dashboardOf(tx, row, {}, ctx.userId);
        for (const r of rows)
          result.push({
            ...r,
            campaignId: c.id,
            title: c.title,
            templateId: c.templateId,
            templateName: c.templateName,
            deadline: c.deadline,
          });
      }
      return result;
    });
  }

  changeDeadline(
    ctx: SchoolContext,
    id: string,
    input: ChangeDeliveryDeadline,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const row = await openCampaign(tx, id);
      const template = await campaignTemplate(tx, row.templateId);
      const check = checkDeliveryCampaign(template.template.scope, {
        ...row,
        deadline: input.deadline,
      });
      if (!check.ok)
        throw badRequest('deadline_invalid', 'La scadenza non è un giorno del calendario.');
      await tx
        .update(deliveryCampaigns)
        .set({ deadline: input.deadline })
        .where(eq(deliveryCampaigns.id, id));
      return {
        result: { id },
        record: {
          action: 'delivery_campaign.deadline',
          targetId: id,
          details: { from: row.deadline, to: input.deadline },
        },
      };
    });
  }

  /** Closed: it is over, the dashboard stays as it is. */
  close(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await openCampaign(tx, id);
      await tx
        .update(deliveryCampaigns)
        .set({ closedAt: new Date(), closedBy: ctx.userId })
        .where(eq(deliveryCampaigns.id, id));
      return { result: { id }, record: { action: 'delivery_campaign.close', targetId: id } };
    });
  }

  /** Cancelled with a reason (made by mistake): it stays, marked cancelled. */
  cancel(ctx: SchoolContext, id: string, reason: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await openCampaign(tx, id);
      await tx
        .update(deliveryCampaigns)
        .set(cancellationBy(ctx, reason))
        .where(eq(deliveryCampaigns.id, id));
      return {
        result: { id },
        record: { action: 'delivery_campaign.cancel', targetId: id, details: { reason } },
      };
    });
  }

  /** A document handed in on paper, recorded by the office: it counts as handed in that day. */
  recordPaper(
    ctx: SchoolContext,
    id: string,
    input: RecordPaperDelivery,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const row = await campaign(tx, id);
      const { channel } = await campaignTemplate(tx, row.templateId);
      const expected = await expectedOf(tx, row);
      if (!expected.some((e) => e.objectId === input.objectId))
        throw notFound(
          'delivery_not_expected',
          'Questa consegna non è chiesta da questa campagna.',
        );
      if (input.deliveredOn > todayInItaly())
        throw badRequest('delivered_on_future', 'Il giorno della consegna non può essere domani.');
      const [year] = await tx
        .select({ startsOn: schoolYears.startsOn })
        .from(schoolYears)
        .where(eq(schoolYears.id, row.schoolYearId));
      if (year && input.deliveredOn < year.startsOn)
        throw badRequest(
          'delivered_on_before_year',
          'Il giorno della consegna è prima dell’inizio dell’anno scolastico della campagna.',
        );
      const standing = await standingPaper(tx, id);
      const open = campaignOpen(deliveryCampaignStatus(row));
      const check = checkPaperRecord(channel, {
        marked: standing.has(input.objectId),
        refusal: open.ok ? null : open.reason,
      });
      if (!check.ok) throw unprocessable(check.reason, REFUSALS[check.reason]);
      const recordId = newId('deliveryPaperRecord');
      await tx.insert(deliveryPaperRecords).values({
        id: recordId,
        schoolId: ctx.schoolId,
        campaignId: id,
        objectId: input.objectId,
        deliveredOn: input.deliveredOn,
        note: input.note || null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id: recordId },
        record: {
          action: 'delivery_campaign.paper',
          targetId: id,
          details: { objectId: input.objectId, deliveredOn: input.deliveredOn },
        },
      };
    });
  }

  cancelPaper(
    ctx: SchoolContext,
    id: string,
    input: CancelPaperDelivery,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await openCampaign(tx, id);
      const record = (await standingPaper(tx, id)).get(input.objectId);
      if (!record)
        throw notFound('paper_delivery_not_found', 'Nessuna consegna su carta registrata qui.');
      await tx
        .update(deliveryPaperRecords)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(deliveryPaperRecords.id, record.id));
      return {
        result: { id: record.id },
        record: {
          action: 'delivery_campaign.paper_cancel',
          targetId: id,
          details: { objectId: input.objectId, reason: input.reason },
        },
      };
    });
  }
}

/**
 * The row «documenti in attesa» of the office's day: the open campaigns with documents still
 * missing or sent back, read in the transaction of `GET /office/today`.
 */
export async function awaitedDocuments(
  tx: TenantTransaction,
): Promise<OfficeToday['awaitedDocuments']> {
  const open = await tx
    .select()
    .from(deliveryCampaigns)
    .where(and(isNull(deliveryCampaigns.closedAt), isNull(deliveryCampaigns.cancelledAt)))
    .orderBy(asc(deliveryCampaigns.deadline), asc(deliveryCampaigns.id));
  const result: OfficeToday['awaitedDocuments'] = [];
  for (const row of open) {
    const { counts } = (await dashboardOf(tx, row, {})).campaign;
    const waiting = counts.pending + counts.overdue + counts.returned;
    if (waiting === 0) continue;
    result.push({
      campaignId: row.id,
      title: row.title,
      deadline: row.deadline,
      awaited: waiting,
      overdue: counts.overdue,
      returned: counts.returned,
    });
  }
  return result;
}

async function campaign(tx: TenantTransaction, id: string): Promise<CampaignRow> {
  const [row] = await tx.select().from(deliveryCampaigns).where(eq(deliveryCampaigns.id, id));
  if (!row) throw notFound('delivery_campaign_not_found', 'Consegna inesistente.');
  return row;
}

async function openCampaign(tx: TenantTransaction, id: string): Promise<CampaignRow> {
  const row = await campaign(tx, id);
  const open = campaignOpen(deliveryCampaignStatus(row));
  if (!open.ok) throw unprocessable(open.reason, REFUSALS[open.reason]);
  return row;
}

async function campaignTemplate(tx: TenantTransaction, id: string): Promise<CampaignTemplate> {
  const [template] = await tx.select().from(documentTemplates).where(eq(documentTemplates.id, id));
  if (!template) throw notFound('document_template_not_found', 'Modello inesistente.');
  const [version] = await tx
    .select({
      channel: documentTemplateVersions.channel,
      deadline: documentTemplateVersions.deadline,
    })
    .from(documentTemplateVersions)
    .where(eq(documentTemplateVersions.templateId, id))
    .orderBy(desc(documentTemplateVersions.version))
    .limit(1);
  return {
    template,
    channel: actChannelOf(version?.channel ?? 'register', 'register'),
    deadline: (version?.deadline ?? { kind: 'none' }) as TemplateDeadline,
  };
}

async function yearOf(tx: TenantTransaction, id: string | undefined) {
  if (id) {
    const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, id));
    if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
    return year;
  }
  const today = todayInItaly();
  const [year] = await tx
    .select()
    .from(schoolYears)
    .where(and(lte(schoolYears.startsOn, today), gte(schoolYears.endsOn, today)));
  if (!year)
    throw unprocessable('no_current_year', 'Nessun anno scolastico in corso: indica l’anno.');
  return year;
}

/** Whether a campaign may ask something of this person: skips the reading of the others. */
function mayConcern(row: CampaignRow, userId: string): boolean {
  if (row.audience === 'people') return row.personIds.includes(userId);
  if (row.audience === 'teaching_teachers' && row.personIds.length > 0)
    return row.personIds.includes(userId);
  return row.audience !== 'project_referents';
}

/** The column of `school_documents` that names the object of a scope. */
const OBJECT_COLUMN: Partial<Record<DocumentTemplateScope, keyof DocRow>> = {
  teaching: 'teachingId',
  class: 'classGroupId',
  person: 'personId',
};

const AUDIENCE_SCOPE: Record<DeliveryAudience, DocumentTemplateScope> = {
  teaching_teachers: 'teaching',
  class_coordinators: 'class',
  people: 'person',
  project_referents: 'project',
};

/**
 * The documents a campaign expects: the teaching posts of its classes (every class the template
 * applies to, when none is chosen) in course on the deadline, and the posts that already have a
 * document of it; the coordinator of each class; each person chosen.
 */
async function expectedOf(tx: TenantTransaction, row: CampaignRow): Promise<Expected[]> {
  const [template] = await tx
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.id, row.templateId));
  if (!template || !AUDIENCES_OF_SCOPE[template.scope].includes(row.audience)) return [];
  const classesOfCampaign = async () => {
    const rows = await tx
      .select()
      .from(classGroups)
      .where(
        and(
          eq(classGroups.schoolYearId, row.schoolYearId),
          row.classGroupIds.length > 0 ? inArray(classGroups.id, row.classGroupIds) : undefined,
        ),
      );
    return rows.filter((c) =>
      templateApplies(template, {
        schoolOrder: c.schoolLevel,
        courseId: c.courseId,
        level: c.level,
      }),
    );
  };
  switch (row.audience) {
    case 'teaching_teachers': {
      const classes = await classesOfCampaign();
      if (classes.length === 0) return [];
      const byId = new Map(classes.map((c) => [c.id, c]));
      const withDocument = new Set(
        (
          await tx
            .select({ teachingId: schoolDocuments.teachingId })
            .from(schoolDocuments)
            .where(
              and(
                eq(schoolDocuments.templateId, row.templateId),
                eq(schoolDocuments.schoolYearId, row.schoolYearId),
                isNull(schoolDocuments.cancelledAt),
              ),
            )
        ).map((d) => d.teachingId),
      );
      const posts = await tx
        .select({ post: teachings, subjectName: subjects.name })
        .from(teachings)
        .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
        .where(
          and(
            eq(teachings.schoolYearId, row.schoolYearId),
            inArray(teachings.classGroupId, [...byId.keys()]),
            row.personIds.length > 0 ? inArray(teachings.teacherId, row.personIds) : undefined,
          ),
        );
      return posts
        .filter(
          ({ post }) =>
            withDocument.has(post.id) ||
            ((post.startsOn === null || post.startsOn <= row.deadline) &&
              (post.endsOn === null || post.endsOn >= row.deadline)),
        )
        .map(({ post, subjectName }) => ({
          objectId: post.id,
          teachingId: post.id,
          cls: byId.get(post.classGroupId) ?? null,
          subjectName,
          personId: post.teacherId,
        }));
    }
    case 'class_coordinators':
      return (await classesOfCampaign()).map((cls) => ({
        objectId: cls.id,
        teachingId: null,
        cls,
        subjectName: null,
        personId: cls.coordinatorId,
      }));
    case 'people':
      return row.personIds.map((personId) => ({
        objectId: personId,
        teachingId: null,
        cls: null,
        subjectName: null,
        personId,
      }));
    default:
      return [];
  }
}

/** The standing paper deliveries of a campaign, by object. */
async function standingPaper(tx: TenantTransaction, campaignId: string) {
  const rows = await tx
    .select()
    .from(deliveryPaperRecords)
    .where(
      and(
        eq(deliveryPaperRecords.campaignId, campaignId),
        isNull(deliveryPaperRecords.cancelledAt),
      ),
    );
  return new Map(rows.map((r) => [r.objectId, r]));
}

/**
 * The campaign and its expected documents with their state today, filtered by campus, school
 * order and class; only those of one person when `onlyOf` is given. The counts are of the rows
 * shown.
 */
async function dashboardOf(
  tx: TenantTransaction,
  row: CampaignRow,
  query: DeliveriesQuery,
  onlyOf?: string,
): Promise<DeliveryDashboard> {
  const { template, channel, deadline: proposal } = await campaignTemplate(tx, row.templateId);
  const today = todayInItaly();
  const expected = (await expectedOf(tx, row)).filter(
    (e) =>
      (onlyOf === undefined || e.personId === onlyOf) &&
      (!query.campusId || e.cls?.campusId === query.campusId) &&
      (!query.schoolOrder || e.cls?.schoolLevel === query.schoolOrder) &&
      (!query.classGroupId || e.cls?.id === query.classGroupId),
  );
  const column = OBJECT_COLUMN[AUDIENCE_SCOPE[row.audience]];
  const docs = new Map<string, DocRow>();
  if (column && expected.length > 0) {
    const rows = await tx
      .select()
      .from(schoolDocuments)
      .where(
        and(
          eq(schoolDocuments.kind, 'custom'),
          eq(schoolDocuments.templateId, row.templateId),
          eq(schoolDocuments.schoolYearId, row.schoolYearId),
          isNull(schoolDocuments.cancelledAt),
        ),
      );
    for (const d of rows) {
      const key = d[column];
      if (typeof key === 'string') docs.set(key, d);
    }
  }
  const paper = await standingPaper(tx, row.id);
  const personIds = [...new Set(expected.map((e) => e.personId).filter((p) => p !== null))];
  const names = new Map(
    personIds.length === 0
      ? []
      : (
          await tx
            .select({ id: users.id, name: users.displayName })
            .from(users)
            .where(inArray(users.id, personIds))
        ).map((u) => [u.id, u.name]),
  );
  const campusIds = [
    ...new Set(expected.map((e) => e.cls?.campusId).filter((c) => !!c)),
  ] as string[];
  const campusNames = new Map(
    campusIds.length === 0
      ? []
      : (
          await tx
            .select({ id: campuses.id, name: campuses.name })
            .from(campuses)
            .where(inArray(campuses.id, campusIds))
        ).map((c) => [c.id, c.name]),
  );

  const rows: DeliveryRow[] = expected.map((e) => {
    const doc = docs.get(e.objectId) ?? null;
    const record = paper.get(e.objectId) ?? null;
    const outcome = deliveryState({
      deadline: row.deadline,
      today,
      document: doc
        ? {
            status: doc.status,
            submittedOn: doc.submittedAt ? todayInItaly(doc.submittedAt) : null,
            returned: doc.status === 'draft' && doc.returnReason !== null,
            cancelled: doc.cancelledAt !== null,
          }
        : null,
      paperOn: record?.deliveredOn ?? null,
    });
    return {
      objectId: e.objectId,
      teachingId: e.teachingId,
      classGroupId: e.cls?.id ?? null,
      className: e.cls ? classLabel(e.cls) : null,
      campusId: e.cls?.campusId ?? null,
      campusName: e.cls?.campusId ? (campusNames.get(e.cls.campusId) ?? null) : null,
      schoolOrder: e.cls?.schoolLevel ?? null,
      subjectName: e.subjectName,
      personId: e.personId,
      personName: e.personId ? (names.get(e.personId) ?? null) : null,
      documentId: doc?.id ?? null,
      documentStatus: doc?.status ?? null,
      returnReason: doc?.status === 'draft' ? doc.returnReason : null,
      state: outcome.state,
      channel: outcome.channel,
      deliveredOn: outcome.deliveredOn,
      paper: record
        ? {
            id: record.id,
            deliveredOn: record.deliveredOn,
            recordedAt: record.createdAt.toISOString(),
            recordedBy: record.recordedBy,
            note: record.note,
          }
        : null,
    };
  });
  rows.sort(
    (a, b) =>
      (a.className ?? '').localeCompare(b.className ?? '', 'it') ||
      (a.subjectName ?? '').localeCompare(b.subjectName ?? '', 'it') ||
      (a.personName ?? '').localeCompare(b.personName ?? '', 'it'),
  );
  const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, row.schoolYearId));
  return {
    campaign: {
      id: row.id,
      schoolYearId: row.schoolYearId,
      templateId: row.templateId,
      templateName: template.name,
      scope: template.scope,
      title: row.title,
      note: row.note,
      audience: row.audience,
      classGroupIds: row.classGroupIds,
      personIds: row.personIds,
      deadline: row.deadline,
      proposedDeadline: year ? proposedDeadline(proposal, year) : null,
      status: deliveryCampaignStatus(row),
      channel,
      createdBy: row.createdBy,
      createdAt: row.createdAt.toISOString(),
      closedAt: row.closedAt?.toISOString() ?? null,
      cancellation: cancellationOf(row),
      counts: deliveryCounts(rows.map((r) => r.state)),
    },
    rows,
  };
}
