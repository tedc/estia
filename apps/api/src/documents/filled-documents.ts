import {
  bodyMembers,
  campuses,
  classGroups,
  collegialBodies,
  documentTemplates,
  documentTemplateVersions,
  fieldTrips,
  memberships,
  schoolDocuments,
  schoolYears,
  staffAssignments,
  type TenantTransaction,
  teachings,
} from '@registro/db';
import {
  type DocumentRelation,
  type DocumentTemplateScope,
  filledDocumentRights,
  ID_PREFIXES,
  isRecipient,
  OFFICE_FILLER_ROLES,
  rolesWith,
  type TemplateDefinition,
  type TemplateFiller,
  type TemplateRecipient,
  type TemplateVisibility,
} from '@registro/domain';
import { and, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import {
  hasAnyRole,
  isClassCoordinator,
  PRESIDENZA_ROLES,
  requireClassReadAccess,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import type { SourceTarget } from '../document-sources/source-reader';
import type { SchoolContext } from '../school-context/school-context';

type Doc = typeof schoolDocuments.$inferSelect;
type YearRow = typeof schoolYears.$inferSelect;
type VersionRow = typeof documentTemplateVersions.$inferSelect;

/** The prefix of the object of each scope that has one (DOC-3); the school has none. */
export const OBJECT_PREFIX: Partial<Record<DocumentTemplateScope, string>> = {
  teaching: ID_PREFIXES.teaching,
  class: ID_PREFIXES.classGroup,
  person: ID_PREFIXES.user,
  trip: ID_PREFIXES.fieldTrip,
  department: ID_PREFIXES.collegialBody,
  campus: ID_PREFIXES.campus,
};

/** The object of a document: the columns of `school_documents` it sets, and its year. */
export interface DocumentObject {
  scope: DocumentTemplateScope;
  objectId: string | null;
  schoolYearId: string;
  teachingId: string | null;
  classGroupId: string | null;
  personId: string | null;
  tripId: string | null;
  bodyId: string | null;
  campusId: string | null;
  /** What the sources read (DOC-2). */
  target: SourceTarget;
}

const PERSONNEL = rolesWith('staff.member');

/** The day the data is taken on: today within the year, its last day once it is over. */
function dayIn(year: YearRow | null): string {
  const today = todayInItaly();
  if (!year) return today;
  if (today > year.endsOn) return year.endsOn;
  if (today < year.startsOn) return year.startsOn;
  return today;
}

async function yearById(tx: TenantTransaction, id: string): Promise<YearRow | null> {
  const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, id));
  return year ?? null;
}

async function yearOfRequest(tx: TenantTransaction, id: string | undefined): Promise<YearRow> {
  if (id) {
    const year = await yearById(tx, id);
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

const empty = {
  teachingId: null,
  classGroupId: null,
  personId: null,
  tripId: null,
  bodyId: null,
  campusId: null,
};

/**
 * The object a document of a template is filled on, read inside the tenant: a teaching post (and
 * its class), a class, a member of the personnel, a trip, a department, a campus, or the school.
 * Who may fill it is decided afterwards, from the relations.
 */
export async function resolveDocumentObject(
  tx: TenantTransaction,
  scope: DocumentTemplateScope,
  objectId: string | undefined,
  schoolYearId: string | undefined,
): Promise<DocumentObject> {
  if (scope === 'project')
    throw unprocessable(
      'scope_not_available',
      'I progetti non sono ancora nel registro: il modello si compila a mano.',
    );
  const prefix = OBJECT_PREFIX[scope];
  if (!prefix) {
    if (objectId) throw badRequest('object_not_expected', 'Questo modello non ha un oggetto.');
    const year = await yearOfRequest(tx, schoolYearId);
    return {
      scope,
      objectId: null,
      schoolYearId: year.id,
      ...empty,
      target: { year, on: dayIn(year) },
    };
  }
  if (!objectId?.startsWith(`${prefix}_`))
    throw badRequest('object_required', `Indica l'oggetto del documento (${prefix}_…).`);
  const missing = () => notFound('document_object_not_found', 'Oggetto del documento inesistente.');
  switch (scope) {
    case 'teaching': {
      const [post] = await tx.select().from(teachings).where(eq(teachings.id, objectId));
      if (!post) throw missing();
      const [cls] = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.id, post.classGroupId));
      const year = await yearById(tx, post.schoolYearId);
      return {
        scope,
        objectId,
        schoolYearId: post.schoolYearId,
        ...empty,
        teachingId: post.id,
        classGroupId: post.classGroupId,
        target: { year, on: dayIn(year), teaching: post, ...(cls ? { cls } : {}) },
      };
    }
    case 'class': {
      const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, objectId));
      if (!cls) throw missing();
      const year = await yearById(tx, cls.schoolYearId);
      return {
        scope,
        objectId,
        schoolYearId: cls.schoolYearId,
        ...empty,
        classGroupId: cls.id,
        target: { year, on: dayIn(year), cls },
      };
    }
    case 'person': {
      // A member of the personnel: a student or a guardian is not the person of a document.
      const [member] = await tx
        .select({ userId: memberships.userId })
        .from(memberships)
        .where(and(eq(memberships.userId, objectId), inArray(memberships.role, PERSONNEL)))
        .limit(1);
      if (!member) throw missing();
      const year = await yearOfRequest(tx, schoolYearId);
      return {
        scope,
        objectId,
        schoolYearId: year.id,
        ...empty,
        personId: objectId,
        target: { year, on: dayIn(year), userId: objectId },
      };
    }
    case 'trip': {
      const [trip] = await tx.select().from(fieldTrips).where(eq(fieldTrips.id, objectId));
      if (!trip) throw missing();
      const year = await yearById(tx, trip.schoolYearId);
      return {
        scope,
        objectId,
        schoolYearId: trip.schoolYearId,
        ...empty,
        tripId: trip.id,
        target: { year, on: dayIn(year), trip },
      };
    }
    case 'department': {
      const [body] = await tx
        .select()
        .from(collegialBodies)
        .where(and(eq(collegialBodies.id, objectId), eq(collegialBodies.kind, 'department')));
      if (!body || body.cancelledAt) throw missing();
      const year = await yearById(tx, body.schoolYearId);
      return {
        scope,
        objectId,
        schoolYearId: body.schoolYearId,
        ...empty,
        bodyId: body.id,
        target: { year, on: dayIn(year) },
      };
    }
    default: {
      const [campus] = await tx.select().from(campuses).where(eq(campuses.id, objectId));
      if (!campus) throw missing();
      const year = await yearOfRequest(tx, schoolYearId);
      return {
        scope,
        objectId,
        schoolYearId: year.id,
        ...empty,
        campusId: campus.id,
        target: { year, on: dayIn(year) },
      };
    }
  }
}

/** The object of a stored document, as the API returns it. */
export function objectIdOf(doc: Doc): string | null {
  switch (doc.scope) {
    case 'teaching':
      return doc.teachingId;
    case 'class':
      return doc.classGroupId;
    case 'person':
      return doc.personId;
    case 'trip':
      return doc.tripId;
    case 'department':
      return doc.bodyId;
    case 'campus':
      return doc.campusId;
    default:
      return null;
  }
}

/** The settings of the version that decide who reads and writes. */
export interface VersionRights {
  filledBy: TemplateFiller[];
  visibility: TemplateVisibility;
  recipients: TemplateRecipient[];
}

export const rightsOfVersion = (row: VersionRow): VersionRights => ({
  filledBy: row.filledBy as TemplateFiller[],
  visibility: row.visibility as TemplateVisibility,
  recipients: row.recipients as TemplateRecipient[],
});

/**
 * How the person stands to the object of a document (and to the document, when it exists): the
 * fillers they are, and author, recipient, teacher of the class, family of the class. Read inside
 * the tenant, on the day the data is taken on.
 */
export async function relationsTo(
  tx: TenantTransaction,
  ctx: SchoolContext,
  object: Pick<
    DocumentObject,
    'teachingId' | 'classGroupId' | 'personId' | 'tripId' | 'bodyId' | 'campusId' | 'schoolYearId'
  >,
  settings: VersionRights,
  author: string | null,
): Promise<Set<DocumentRelation>> {
  const relations = new Set<DocumentRelation>();
  const today = todayInItaly();
  if (author === ctx.userId) relations.add('author');
  if (hasAnyRole(ctx, PRESIDENZA_ROLES)) relations.add('presidenza');
  if (hasAnyRole(ctx, OFFICE_FILLER_ROLES)) relations.add('office');
  // The roles this session may act in (sign-in method, second factor: SEC-1, SEC-4), not all of them.
  if (isRecipient(settings.recipients, ctx.effectiveRoles)) relations.add('recipient');
  if (object.teachingId) {
    const [post] = await tx
      .select({ teacherId: teachings.teacherId })
      .from(teachings)
      .where(eq(teachings.id, object.teachingId));
    if (post?.teacherId === ctx.userId) relations.add('teaching_teacher');
  }
  if (object.classGroupId) {
    if (await teachesClass(tx, ctx.userId, object.classGroupId, today)) {
      relations.add('class_teacher');
      relations.add('class_council');
    }
    if (await isClassCoordinator(tx, ctx, object.classGroupId, today))
      relations.add('class_coordinator');
    if (
      hasAnyRole(ctx, ['guardian', 'student']) &&
      (await requireClassReadAccess(tx, ctx, object.classGroupId, today).then(
        () => true,
        () => false,
      ))
    )
      relations.add('family');
  }
  if (object.personId === ctx.userId) relations.add('person');
  if (object.tripId) {
    const [trip] = await tx
      .select({ organiserId: fieldTrips.organiserId })
      .from(fieldTrips)
      .where(eq(fieldTrips.id, object.tripId));
    if (trip?.organiserId === ctx.userId) relations.add('trip_leader');
  }
  if (object.bodyId) {
    const [chair] = await tx
      .select({ id: bodyMembers.id })
      .from(bodyMembers)
      .where(
        and(
          eq(bodyMembers.bodyId, object.bodyId),
          eq(bodyMembers.userId, ctx.userId),
          eq(bodyMembers.role, 'chair'),
          isNull(bodyMembers.cancelledAt),
          lte(bodyMembers.startsOn, today),
          or(isNull(bodyMembers.endsOn), gte(bodyMembers.endsOn, today)),
        ),
      )
      .limit(1);
    if (chair) relations.add('department_coordinator');
  }
  if (object.campusId) {
    const [head] = await tx
      .select({ id: staffAssignments.id })
      .from(staffAssignments)
      .where(
        and(
          eq(staffAssignments.campusId, object.campusId),
          eq(staffAssignments.userId, ctx.userId),
          eq(staffAssignments.kind, 'site_head'),
          eq(staffAssignments.schoolYearId, object.schoolYearId),
          isNull(staffAssignments.cancelledAt),
        ),
      )
      .limit(1);
    if (head) relations.add('campus_head');
  }
  return relations;
}

/** The template and the version of a stored `custom` document. */
export async function versionOfDocument(tx: TenantTransaction, doc: Doc) {
  const [row] = await tx
    .select({ version: documentTemplateVersions, name: documentTemplates.name })
    .from(documentTemplateVersions)
    .innerJoin(documentTemplates, eq(documentTemplates.id, documentTemplateVersions.templateId))
    .where(eq(documentTemplateVersions.id, doc.templateVersionId as string));
  if (!row)
    throw notFound('document_template_version_not_found', 'Versione del modello inesistente.');
  return {
    row: row.version,
    name: row.name,
    definition: row.version.definition as TemplateDefinition,
    rights: rightsOfVersion(row.version),
  };
}

/** What the person may do with a stored `custom` document. */
export async function rightsOnDocument(tx: TenantTransaction, ctx: SchoolContext, doc: Doc) {
  const { rights } = await versionOfDocument(tx, doc);
  const relations = await relationsTo(tx, ctx, doc, rights, doc.createdBy);
  return filledDocumentRights(rights, relations, doc.status);
}
