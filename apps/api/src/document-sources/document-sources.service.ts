import { Injectable } from '@nestjs/common';
import type {
  DocumentPrefill,
  DocumentSource,
  DocumentSourceListQuery,
  PrefillDocument,
} from '@registro/contracts';
import {
  classGroups,
  documentTemplates,
  documentTemplateVersions,
  fieldTrips,
  memberships,
  schoolYears,
  type TenantTransaction,
  teachings,
  tripCompanions,
} from '@registro/db';
import {
  DOCUMENT_SOURCES,
  type DocumentSource as DomainSource,
  ID_PREFIXES,
  prefillDefinition,
  rolesWith,
  sourcesOfScope,
  sourcesUsed,
  type TemplateDefinition,
} from '@registro/domain';
import { and, desc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import {
  hasAnyRole,
  isAdmin,
  isClassCoordinator,
  requireAnyRole,
  STAFF_ADMIN_ROLES,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { readSources, type SourceTarget } from './source-reader';

/** Who reads the catalog and may prefill: every member of the personnel, who may fill a template. */
const READER_ROLES = rolesWith('staff.member');

const denied = () =>
  forbidden('document_object_denied', 'Non puoi compilare un documento su questo oggetto.');

/** The prefix of the object of each scope that has one. */
const OBJECT_PREFIX = {
  teaching: ID_PREFIXES.teaching,
  class: ID_PREFIXES.classGroup,
  person: ID_PREFIXES.user,
  trip: ID_PREFIXES.fieldTrip,
} as const;

const asContract = (s: DomainSource): DocumentSource => ({
  code: s.code,
  scope: s.scope,
  type: s.type,
  label: s.label,
  ...(s.columns ? { columns: s.columns.map((c) => ({ key: c.key, label: c.label })) } : {}),
  personal: s.personal,
  inTemplates: s.inTemplates,
});

/**
 * The catalog of the sources (DOC-2) and the draft of a template from the register's data. The
 * data is read here, inside `withTenant()`, only on objects the person may fill a document on;
 * the domain places it in the fields. Nothing is written: the document itself is DOC-3.
 */
@Injectable()
export class DocumentSourcesService {
  constructor(private readonly actions: SchoolActions) {}

  catalog(ctx: SchoolContext, query: DocumentSourceListQuery): DocumentSource[] {
    requireAnyRole(ctx, READER_ROLES);
    const list = query.scope ? sourcesOfScope(query.scope) : DOCUMENT_SOURCES;
    return list.map(asContract);
  }

  prefill(ctx: SchoolContext, input: PrefillDocument): Promise<DocumentPrefill> {
    requireAnyRole(ctx, READER_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const [template] = await tx
        .select()
        .from(documentTemplates)
        .where(eq(documentTemplates.id, input.templateId));
      if (!template) throw notFound('document_template_not_found', 'Modello inesistente.');
      if (template.cancelledAt)
        throw unprocessable('template_retired', 'Il modello è ritirato: non si compila più.');
      const [version] = await tx
        .select()
        .from(documentTemplateVersions)
        .where(
          and(
            eq(documentTemplateVersions.templateId, template.id),
            input.version ? eq(documentTemplateVersions.version, input.version) : undefined,
          ),
        )
        .orderBy(desc(documentTemplateVersions.version))
        .limit(1);
      if (!version)
        throw notFound('document_template_version_not_found', 'Versione del modello inesistente.');

      const target = await targetOf(tx, ctx, template.scope, input.objectId ?? null);
      const definition = version.definition as TemplateDefinition;
      const values = await readSources(tx, target, sourcesUsed(definition));
      const draft = prefillDefinition(definition, values);
      return {
        templateId: template.id,
        versionId: version.id,
        version: version.version,
        scope: template.scope,
        objectId: input.objectId ?? null,
        values: draft.values as DocumentPrefill['values'],
        prefilled: draft.prefilled,
        empty: draft.empty,
      };
    });
  }
}

/** The day the data is taken on: today within the year, the last day of a past year. */
function dayIn(year: typeof schoolYears.$inferSelect | null): string {
  const today = todayInItaly();
  if (!year) return today;
  if (today > year.endsOn) return year.endsOn;
  if (today < year.startsOn) return year.startsOn;
  return today;
}

async function yearOf(tx: TenantTransaction, id: string) {
  const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, id));
  return year ?? null;
}

async function currentYear(tx: TenantTransaction) {
  const today = todayInItaly();
  const [year] = await tx
    .select()
    .from(schoolYears)
    .where(and(lte(schoolYears.startsOn, today), gte(schoolYears.endsOn, today)));
  return year ?? null;
}

/**
 * The objects a document on `objectId` reaches, once the person is allowed: the teacher of the
 * post, the coordinator or a teacher of the class, the person themselves or the personnel office,
 * the organiser or a companion of the trip; the presidenza and the office always.
 */
async function targetOf(
  tx: TenantTransaction,
  ctx: SchoolContext,
  scope: string,
  objectId: string | null,
): Promise<SourceTarget> {
  const needs = OBJECT_PREFIX[scope as keyof typeof OBJECT_PREFIX];
  if (scope === 'project')
    throw unprocessable(
      'scope_not_available',
      'I progetti non sono ancora nel registro: il modello si compila a mano.',
    );
  if (!needs) {
    if (objectId) throw badRequest('object_not_expected', 'Questo modello non ha un oggetto.');
    const year = await currentYear(tx);
    return { year, on: dayIn(year) };
  }
  if (!objectId?.startsWith(`${needs}_`))
    throw badRequest('object_required', `Indica l'oggetto del documento (${needs}_…).`);

  switch (scope) {
    case 'teaching': {
      const [post] = await tx.select().from(teachings).where(eq(teachings.id, objectId));
      if (!post) throw notFound('document_object_not_found', 'Cattedra inesistente.');
      if (!isAdmin(ctx) && post.teacherId !== ctx.userId) throw denied();
      const [cls] = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.id, post.classGroupId));
      const year = await yearOf(tx, post.schoolYearId);
      return { year, on: dayIn(year), teaching: post, ...(cls ? { cls } : {}) };
    }
    case 'class': {
      const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, objectId));
      if (!cls) throw notFound('document_object_not_found', 'Classe inesistente.');
      const year = await yearOf(tx, cls.schoolYearId);
      const on = dayIn(year);
      if (
        !isAdmin(ctx) &&
        !(await isClassCoordinator(tx, ctx, cls.id, on)) &&
        !(await teachesClass(tx, ctx.userId, cls.id, on))
      )
        throw denied();
      return { year, on, cls };
    }
    case 'person': {
      // A member of the personnel: a student or a guardian is not the person of a document.
      const [member] = await tx
        .select({ userId: memberships.userId })
        .from(memberships)
        .where(and(eq(memberships.userId, objectId), inArray(memberships.role, READER_ROLES)))
        .limit(1);
      if (!member) throw notFound('document_object_not_found', 'Persona inesistente.');
      if (objectId !== ctx.userId && !isAdmin(ctx) && !hasAnyRole(ctx, STAFF_ADMIN_ROLES))
        throw denied();
      const year = await currentYear(tx);
      return { year, on: dayIn(year), userId: objectId };
    }
    default: {
      const [trip] = await tx.select().from(fieldTrips).where(eq(fieldTrips.id, objectId));
      if (!trip) throw notFound('document_object_not_found', 'Uscita inesistente.');
      if (!isAdmin(ctx) && trip.organiserId !== ctx.userId) {
        const [companion] = await tx
          .select({ id: tripCompanions.id })
          .from(tripCompanions)
          .where(
            and(
              eq(tripCompanions.tripId, trip.id),
              eq(tripCompanions.teacherId, ctx.userId),
              isNull(tripCompanions.cancelledAt),
            ),
          );
        if (!companion) throw denied();
      }
      const year = await yearOf(tx, trip.schoolYearId);
      return { year, on: dayIn(year), trip };
    }
  }
}
