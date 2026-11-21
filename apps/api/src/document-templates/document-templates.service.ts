import { Injectable } from '@nestjs/common';
import type {
  CreateDocumentTemplate,
  CreatedResponse,
  DocumentTemplate,
  DocumentTemplateListQuery,
  DocumentTemplateSummary,
  DocumentTemplateVersion,
  NewTemplateVersion,
  RetireDocumentTemplate,
  TemplateSettingsInput,
} from '@registro/contracts';
import {
  courses,
  documentTemplates,
  documentTemplateVersions,
  type TenantTransaction,
} from '@registro/db';
import {
  checkTemplateApplicability,
  checkTemplateDefinition,
  checkTemplateSettings,
  checkTemplateSources,
  type DocumentTemplateScope,
  defaultTemplateSettings,
  newId,
  rolesWith,
  type TemplateCheck,
  type TemplateDefinition,
  type TemplateSettings,
} from '@registro/domain';
import { asc, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { ADMIN_ROLES, requireAnyRole } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

/** Who reads the templates: every member of the personnel, who may have to fill one. */
const READER_ROLES = rolesWith('staff.member');

type TemplateRow = typeof documentTemplates.$inferSelect;
type VersionRow = typeof documentTemplateVersions.$inferSelect;

/**
 * The school's document templates (DOC-1): the administration (presidenza and office) defines
 * them, every member of the personnel reads them. A template is never changed: a change is a new
 * version, and a template no longer used is retired with a reason. Filling one is DOC-3.
 */
@Injectable()
export class DocumentTemplatesService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateDocumentTemplate): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    refuse(
      checkTemplateApplicability({
        schoolOrders: input.schoolOrders,
        classLevels: input.classLevels,
      }),
    );
    const settings = checked(input.scope, input.definition, input.settings);
    const id = newId('documentTemplate');
    return this.actions.write(ctx, async (tx) => {
      await requireCourses(tx, input.courseIds);
      await tx.insert(documentTemplates).values({
        id,
        schoolId: ctx.schoolId,
        name: input.name,
        description: input.description ?? null,
        scope: input.scope,
        schoolOrders: input.schoolOrders,
        courseIds: input.courseIds,
        classLevels: input.classLevels,
        createdBy: ctx.userId,
      });
      await this.insertVersion(tx, ctx, id, 1, input.definition, settings);
      return {
        result: { id },
        record: {
          action: 'document_template.create',
          targetId: id,
          details: { scope: input.scope, name: input.name },
        },
      };
    });
  }

  newVersion(ctx: SchoolContext, id: string, input: NewTemplateVersion): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const template = await this.template(tx, id);
      if (template.cancelledAt)
        throw unprocessable(
          'template_retired',
          'Il modello è ritirato: non prende versioni nuove.',
        );
      const settings = checked(template.scope, input.definition, input.settings);
      const [latest] = await tx
        .select({ version: documentTemplateVersions.version })
        .from(documentTemplateVersions)
        .where(eq(documentTemplateVersions.templateId, id))
        .orderBy(desc(documentTemplateVersions.version))
        .limit(1);
      const version = (latest?.version ?? 0) + 1;
      const versionId = await this.insertVersion(tx, ctx, id, version, input.definition, settings);
      return {
        result: { id: versionId },
        record: {
          action: 'document_template.version',
          targetId: id,
          details: { version, versionId },
        },
      };
    });
  }

  retire(ctx: SchoolContext, id: string, input: RetireDocumentTemplate): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const template = await this.template(tx, id);
      if (template.cancelledAt)
        throw unprocessable('template_retired', 'Il modello è già ritirato.');
      await tx
        .update(documentTemplates)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(documentTemplates.id, id));
      return {
        result: { id },
        record: { action: 'document_template.retire', targetId: id, details: input },
      };
    });
  }

  list(ctx: SchoolContext, query: DocumentTemplateListQuery): Promise<DocumentTemplateSummary[]> {
    requireAnyRole(ctx, READER_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const status =
        query.status === 'active'
          ? isNull(documentTemplates.cancelledAt)
          : query.status === 'retired'
            ? isNotNull(documentTemplates.cancelledAt)
            : undefined;
      const rows = await tx
        .select()
        .from(documentTemplates)
        .where(status)
        .orderBy(asc(documentTemplates.name), asc(documentTemplates.id));
      const versions = rows.length
        ? await tx
            .select({
              templateId: documentTemplateVersions.templateId,
              version: documentTemplateVersions.version,
            })
            .from(documentTemplateVersions)
            .where(
              inArray(
                documentTemplateVersions.templateId,
                rows.map((r) => r.id),
              ),
            )
        : [];
      const latest = new Map<string, number>();
      for (const v of versions)
        latest.set(v.templateId, Math.max(latest.get(v.templateId) ?? 0, v.version));
      return rows.map((r) => summaryOf(r, latest.get(r.id) ?? 0));
    });
  }

  get(ctx: SchoolContext, id: string): Promise<DocumentTemplate> {
    requireAnyRole(ctx, READER_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const template = await this.template(tx, id);
      const versions = await tx
        .select()
        .from(documentTemplateVersions)
        .where(eq(documentTemplateVersions.templateId, id))
        .orderBy(asc(documentTemplateVersions.version));
      return {
        ...summaryOf(template, versions.at(-1)?.version ?? 0),
        versions: versions.map(versionOf),
      };
    });
  }

  private async insertVersion(
    tx: TenantTransaction,
    ctx: SchoolContext,
    templateId: string,
    version: number,
    definition: TemplateDefinition,
    settings: TemplateSettings,
  ): Promise<string> {
    const id = newId('documentTemplateVersion');
    await tx.insert(documentTemplateVersions).values({
      id,
      schoolId: ctx.schoolId,
      templateId,
      version,
      definition,
      filledBy: [...settings.filledBy],
      recipients: settings.recipients,
      signatures: [...settings.signatures],
      channel: settings.channel,
      protocol: settings.protocol,
      albo: settings.albo,
      visibility: settings.visibility,
      deadline: settings.deadline,
      createdBy: ctx.userId,
    });
    return id;
  }

  private async template(tx: TenantTransaction, id: string): Promise<TemplateRow> {
    const [row] = await tx.select().from(documentTemplates).where(eq(documentTemplates.id, id));
    if (!row) throw notFound('document_template_not_found', 'Modello inesistente.');
    return row;
  }
}

/** The choices of the request over the initial ones of the scope, checked with the definition. */
function checked(
  scope: DocumentTemplateScope,
  definition: TemplateDefinition,
  input: TemplateSettingsInput,
): TemplateSettings {
  refuse(checkTemplateDefinition(definition));
  const defaults = defaultTemplateSettings(scope);
  const settings: TemplateSettings = {
    filledBy: input.filledBy ?? defaults.filledBy,
    recipients: input.recipients ?? defaults.recipients,
    signatures: input.signatures ?? defaults.signatures,
    channel: input.channel ?? defaults.channel,
    protocol: input.protocol ?? defaults.protocol,
    albo: input.albo ?? defaults.albo,
    visibility: input.visibility ?? defaults.visibility,
    deadline: input.deadline ?? defaults.deadline,
  };
  refuse(checkTemplateSettings(scope, settings));
  // The sources against the catalog of DOC-2: known, of the scope, of a type the field takes.
  const sources = checkTemplateSources(scope, definition, settings.visibility);
  if (sources.length > 0) refuse({ ok: false, problems: sources });
  return settings;
}

function refuse(check: TemplateCheck): void {
  if (check.ok) return;
  const list = check.problems.map((p) => `${p.code} (${p.path})`).join('; ');
  throw badRequest('template_invalid', `Modello non valido: ${list}.`);
}

async function requireCourses(tx: TenantTransaction, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const unique = [...new Set(ids)];
  const found = await tx
    .select({ id: courses.id })
    .from(courses)
    .where(inArray(courses.id, unique));
  if (found.length !== unique.length || unique.length !== ids.length)
    throw badRequest('course_not_found', 'Uno degli indirizzi scelti non esiste o è ripetuto.');
}

function summaryOf(row: TemplateRow, latestVersion: number): DocumentTemplateSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    scope: row.scope,
    schoolOrders: row.schoolOrders,
    courseIds: row.courseIds,
    classLevels: row.classLevels,
    status: row.cancelledAt ? 'retired' : 'active',
    latestVersion,
    createdAt: row.createdAt.toISOString(),
    retirement: cancellationOf(row),
  };
}

function versionOf(row: VersionRow): DocumentTemplateVersion {
  return {
    id: row.id,
    version: row.version,
    definition: row.definition as DocumentTemplateVersion['definition'],
    settings: {
      filledBy: row.filledBy,
      recipients: row.recipients as DocumentTemplateVersion['settings']['recipients'],
      signatures: row.signatures,
      channel: row.channel,
      protocol: row.protocol,
      albo: row.albo,
      visibility: row.visibility,
      deadline: row.deadline as DocumentTemplateVersion['settings']['deadline'],
    },
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
  };
}
