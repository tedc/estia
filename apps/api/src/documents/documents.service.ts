import { Injectable } from '@nestjs/common';
import type {
  AddDocumentVersion,
  CancelDocument,
  CreateDocument,
  CreatedResponse,
  DocumentListQuery,
  DocumentSummary,
  DocumentValues,
  ReturnDocument,
  SchoolDocument,
} from '@registro/contracts';
import {
  attachments,
  classGroups,
  documentTemplates,
  documentTemplateVersions,
  documentVersions,
  lessonSignatures,
  lessons,
  schoolDocuments,
  schoolYears,
  subjects,
  type TenantTransaction,
  teachings,
} from '@registro/db';
import {
  checkDocumentValues,
  type DocumentAction,
  type DocumentValueProblem,
  documentScope,
  documentText,
  documentTransition,
  documentValuesOf,
  type FieldValue,
  filledDocumentRights,
  may15Template,
  newId,
  prefillDefinition,
  sourcesUsed,
  type TemplateDefinition,
  taughtProgrammeDraft,
  templateApplies,
  templateFields,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import {
  hasAnyRole,
  isAdmin,
  isClassCoordinator,
  PRESIDENZA_ROLES,
  requireClassReadAccess,
  requireCouncilChair,
  STAFF_ROLES,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { lockAct } from '../common/locks';
import { readSources } from '../document-sources/source-reader';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import {
  objectIdOf,
  relationsTo,
  resolveDocumentObject,
  rightsOfVersion,
  rightsOnDocument,
  versionOfDocument,
} from './filled-documents';

type Doc = typeof schoolDocuments.$inferSelect;

const REFUSALS = {
  document_approved: 'Il documento è approvato: non si modifica più.',
  not_submitted: 'Il documento non è stato consegnato.',
  not_a_draft: 'Il documento è consegnato: si modifica solo se viene restituito.',
  document_cancelled: 'Il documento è annullato: resta com’è e non si modifica più.',
} as const;

const denied = () =>
  forbidden('document_access_denied', 'Non puoi vedere o modificare questo documento.');

/**
 * Who may do what with a document. Teaching documents: the teacher of the post writes, the
 * presidenza approves, the class teachers read; an approved programme is read by the class too.
 * The document of 15 May: the coordinator writes, the council chair approves, and once approved
 * the class reads it (it is published). Who writes may cancel it, and so may the presidenza. A
 * document of a template (DOC-3): as its version says (filledDocumentRights).
 */
export async function requireDocumentAccess(
  tx: TenantTransaction,
  ctx: SchoolContext,
  doc: Doc,
  mode: 'read' | 'write' | 'approve' | 'cancel',
): Promise<void> {
  const today = todayInItaly();
  if (doc.kind === 'custom') {
    const rights = await rightsOnDocument(tx, ctx, doc);
    const allowed =
      mode === 'read'
        ? rights.read
        : mode === 'write'
          ? rights.write
          : mode === 'approve'
            ? rights.decide
            : rights.cancel;
    if (allowed) return;
    throw denied();
  }
  if (mode === 'cancel') {
    if (hasAnyRole(ctx, PRESIDENZA_ROLES)) return;
    return requireDocumentAccess(tx, ctx, doc, 'write');
  }
  const classGroupId = doc.classGroupId as string;
  if (doc.kind === 'may_15_document') {
    if (mode === 'approve') return requireCouncilChair(tx, ctx, classGroupId);
    if (isAdmin(ctx) || (await isClassCoordinator(tx, ctx, classGroupId, today))) return;
  } else {
    if (mode === 'approve') {
      if (hasAnyRole(ctx, PRESIDENZA_ROLES)) return;
      throw denied();
    }
    const [post] = await tx
      .select()
      .from(teachings)
      .where(eq(teachings.id, doc.teachingId as string));
    if (isAdmin(ctx) || post?.teacherId === ctx.userId) return;
  }
  if (mode === 'write') throw denied();
  if (hasAnyRole(ctx, STAFF_ROLES) && (await teachesClass(tx, ctx.userId, classGroupId, today)))
    return;
  if (
    doc.status === 'approved' &&
    (doc.kind === 'taught_programme' || doc.kind === 'may_15_document')
  )
    return requireClassReadAccess(tx, ctx, classGroupId, today);
  throw denied();
}

/** Teacher and class-council documents, in versions, with draft → submitted → approved. */
@Injectable()
export class DocumentsService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateDocument): Promise<CreatedResponse> {
    const id = newId('schoolDocument');
    if (input.kind === 'custom') return this.createFromTemplate(ctx, id, input);
    return this.actions.write(ctx, async (tx) => {
      const scope = documentScope(input.kind);
      let classGroupId: string;
      let schoolYearId: string;
      let teachingId: string | null = null;
      let draft = input.body;
      if (scope === 'teaching') {
        if (!input.teachingId) throw badRequest('teaching_required', 'Indica la cattedra.');
        const [post] = await tx
          .select({
            post: teachings,
            subjectName: subjects.name,
            cls: classGroups,
            year: schoolYears,
          })
          .from(teachings)
          .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
          .innerJoin(classGroups, eq(classGroups.id, teachings.classGroupId))
          .innerJoin(schoolYears, eq(schoolYears.id, teachings.schoolYearId))
          .where(eq(teachings.id, input.teachingId));
        if (!post) throw notFound('teaching_not_found', 'Cattedra inesistente.');
        if (!isAdmin(ctx) && post.post.teacherId !== ctx.userId) throw denied();
        ({ classGroupId, schoolYearId } = post.post);
        teachingId = post.post.id;
        if (draft === undefined && input.kind === 'taught_programme') {
          const signed = await tx
            .select({ date: lessons.date, topic: lessons.topic })
            .from(lessons)
            .innerJoin(lessonSignatures, eq(lessonSignatures.lessonId, lessons.id))
            .where(
              and(
                eq(lessons.classGroupId, post.post.classGroupId),
                eq(lessons.subjectId, post.post.subjectId),
                eq(lessonSignatures.teacherId, post.post.teacherId),
                isNull(lessons.cancelledAt),
                isNull(lessonSignatures.cancelledAt),
              ),
            );
          draft = taughtProgrammeDraft({
            subjectName: post.subjectName,
            className: `${post.cls.level}ª ${post.cls.section}`,
            schoolYear: post.year.label,
            lessons: signed.map((l) => ({ date: l.date, topic: l.topic ?? '' })),
          });
        }
      } else {
        if (!input.classGroupId) throw badRequest('class_required', 'Indica la classe.');
        const [row] = await tx
          .select({ cls: classGroups, year: schoolYears })
          .from(classGroups)
          .innerJoin(schoolYears, eq(schoolYears.id, classGroups.schoolYearId))
          .where(eq(classGroups.id, input.classGroupId));
        if (!row) throw notFound('class_not_found', 'Classe inesistente.');
        if (row.cls.level !== 5)
          throw badRequest(
            'not_a_final_class',
            'Il documento del 15 maggio è delle classi quinte.',
          );
        if (!isAdmin(ctx) && !(await isClassCoordinator(tx, ctx, row.cls.id, todayInItaly())))
          throw denied();
        classGroupId = row.cls.id;
        schoolYearId = row.cls.schoolYearId;
        draft ??= may15Template(`${row.cls.level}ª ${row.cls.section}`, row.year.label);
      }
      await tx.insert(schoolDocuments).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId,
        kind: input.kind,
        teachingId,
        classGroupId,
        createdBy: ctx.userId,
      });
      await tx.insert(documentVersions).values({
        id: newId('documentVersion'),
        schoolId: ctx.schoolId,
        documentId: id,
        version: 1,
        body: draft && draft.trim() !== '' ? draft : '(bozza)',
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'document.create',
          targetId: id,
          details: { kind: input.kind, classGroupId },
        },
      };
    });
  }

  addVersion(ctx: SchoolContext, id: string, input: AddDocumentVersion): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'school_document', id);
      const doc = await this.document(tx, id);
      await requireDocumentAccess(tx, ctx, doc, 'write');
      this.transition(doc, 'edit');
      let body: string;
      let values: Record<string, FieldValue> | null = null;
      if (doc.kind === 'custom') {
        if (input.values === undefined)
          throw badRequest('values_required', 'Indica i valori dei campi del modello.');
        const { definition, name } = await versionOfDocument(tx, doc);
        refuseValues(checkDocumentValues(definition, input.values));
        await requireOwnAttachments(tx, doc.id, definition, input.values);
        values = documentValuesOf(definition, input.values);
        body = documentText(name, definition, values);
      } else {
        if (input.body === undefined) throw badRequest('body_required', 'Scrivi il testo.');
        body = input.body;
      }
      const [last] = await tx
        .select({ version: documentVersions.version })
        .from(documentVersions)
        .where(eq(documentVersions.documentId, id))
        .orderBy(desc(documentVersions.version))
        .limit(1);
      const version = (last?.version ?? 0) + 1;
      await tx.insert(documentVersions).values({
        id: newId('documentVersion'),
        schoolId: ctx.schoolId,
        documentId: id,
        version,
        body,
        values,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'document.version', targetId: id, details: { version } },
      };
    });
  }

  submit(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    return this.move(ctx, id, 'submit', 'write', async (tx, doc) => {
      const status = this.transition(doc, 'submit');
      // A document of a template is handed in with every required field filled.
      if (doc.kind === 'custom') {
        const { definition } = await versionOfDocument(tx, doc);
        const [last] = await tx
          .select({ values: documentVersions.values })
          .from(documentVersions)
          .where(eq(documentVersions.documentId, id))
          .orderBy(desc(documentVersions.version))
          .limit(1);
        const check = checkDocumentValues(
          definition,
          (last?.values ?? {}) as Record<string, FieldValue>,
          { complete: true },
        );
        if (!check.ok)
          throw unprocessable(
            'document_incomplete',
            `Mancano campi obbligatori: ${missingList(definition, check.problems)}.`,
          );
      }
      return { status, submittedAt: new Date(), submittedBy: ctx.userId, returnReason: null };
    });
  }

  /** A document handed in or drafted by mistake: cancelled with a reason, never deleted. */
  cancel(ctx: SchoolContext, id: string, input: CancelDocument): Promise<CreatedResponse> {
    return this.move(
      ctx,
      id,
      'cancel',
      'cancel',
      (_tx, doc) => {
        this.transition(doc, 'cancel');
        return cancellationBy(ctx, input.reason);
      },
      { reason: input.reason },
    );
  }

  approve(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    return this.move(ctx, id, 'approve', 'approve', (_tx, doc) => ({
      status: this.transition(doc, 'approve'),
      approvedAt: new Date(),
      approvedBy: ctx.userId,
    }));
  }

  giveBack(ctx: SchoolContext, id: string, input: ReturnDocument): Promise<CreatedResponse> {
    return this.move(ctx, id, 'return', 'approve', (_tx, doc) => ({
      status: this.transition(doc, 'return'),
      returnReason: input.reason,
    }));
  }

  get(ctx: SchoolContext, id: string): Promise<SchoolDocument> {
    return this.actions.read(ctx, async (tx) => {
      const doc = await this.document(tx, id);
      await requireDocumentAccess(tx, ctx, doc, 'read');
      const versions = await tx
        .select()
        .from(documentVersions)
        .where(eq(documentVersions.documentId, id))
        .orderBy(asc(documentVersions.version));
      return {
        ...(await this.summary(tx, doc)),
        versions: versions.map((v) => ({
          version: v.version,
          body: v.body,
          values: (v.values ?? null) as SchoolDocument['versions'][number]['values'],
          createdBy: v.createdBy,
          createdAt: v.createdAt.toISOString(),
        })),
      };
    });
  }

  /** The documents of a class: who has submitted what (for the presidenza and the council). */
  forClass(ctx: SchoolContext, classGroupId: string): Promise<DocumentSummary[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(schoolDocuments)
        .where(eq(schoolDocuments.classGroupId, classGroupId))
        .orderBy(asc(schoolDocuments.kind), asc(schoolDocuments.createdAt));
      const visible: DocumentSummary[] = [];
      for (const row of rows) {
        try {
          await requireDocumentAccess(tx, ctx, row, 'read');
          visible.push(await this.summary(tx, row));
        } catch {
          // Not readable by this person: not listed.
        }
      }
      return visible;
    });
  }

  /**
   * The documents filled from templates the person may read, of one template or of all, newest
   * first: the author's own, those they fill, receive or read by the template's visibility.
   */
  list(ctx: SchoolContext, query: DocumentListQuery): Promise<DocumentSummary[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(schoolDocuments)
        .where(
          and(
            eq(schoolDocuments.kind, 'custom'),
            query.templateId ? eq(schoolDocuments.templateId, query.templateId) : undefined,
          ),
        )
        .orderBy(desc(schoolDocuments.createdAt), asc(schoolDocuments.id));
      const visible: DocumentSummary[] = [];
      for (const row of rows) {
        if ((await rightsOnDocument(tx, ctx, row)).read) visible.push(await this.summary(tx, row));
      }
      return visible;
    });
  }

  /**
   * A document from a template (DOC-3): born from its latest version, on the object of its scope,
   * by who the version says fills it; the register prefills the draft from its data (DOC-2) and
   * the values given replace the prefilled ones. Version 1 keeps the values and their text.
   */
  private createFromTemplate(
    ctx: SchoolContext,
    id: string,
    input: CreateDocument,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      if (!input.templateId) throw badRequest('template_required', 'Indica il modello.');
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
        .where(eq(documentTemplateVersions.templateId, template.id))
        .orderBy(desc(documentTemplateVersions.version))
        .limit(1);
      if (!version)
        throw notFound('document_template_version_not_found', 'Versione del modello inesistente.');
      const object = await resolveDocumentObject(
        tx,
        template.scope,
        input.objectId,
        input.schoolYearId,
      );
      if (object.target.cls) {
        const cls = object.target.cls;
        if (
          !templateApplies(template, {
            schoolOrder: cls.schoolLevel,
            courseId: cls.courseId,
            level: cls.level,
          })
        )
          throw unprocessable(
            'template_not_applicable',
            'Il modello non vale per questa classe (ordine, indirizzo o anno di corso).',
          );
      }
      const rights = rightsOfVersion(version);
      const relations = await relationsTo(tx, ctx, object, rights, null);
      if (!filledDocumentRights(rights, relations, 'draft').write) throw denied();

      const definition = version.definition as TemplateDefinition;
      const prefill = prefillDefinition(
        definition,
        await readSources(tx, object.target, sourcesUsed(definition)),
      );
      const given: DocumentValues = input.values ?? {};
      refuseValues(checkDocumentValues(definition, given));
      // A new document has no attachment yet: an attachment field is filled afterwards.
      if (
        templateFields(definition).some(
          ({ field }) => field.type === 'attachment' && given[field.key],
        )
      )
        throw badRequest(
          'attachment_later',
          'Gli allegati si aggiungono dopo aver creato il documento.',
        );
      const values = documentValuesOf(definition, { ...prefill.values, ...given });
      await tx.insert(schoolDocuments).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: object.schoolYearId,
        kind: 'custom',
        templateId: template.id,
        templateVersionId: version.id,
        scope: template.scope,
        teachingId: object.teachingId,
        classGroupId: object.classGroupId,
        personId: object.personId,
        tripId: object.tripId,
        bodyId: object.bodyId,
        campusId: object.campusId,
        createdBy: ctx.userId,
      });
      await tx.insert(documentVersions).values({
        id: newId('documentVersion'),
        schoolId: ctx.schoolId,
        documentId: id,
        version: 1,
        body: documentText(template.name, definition, values),
        values,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'document.create',
          targetId: id,
          details: {
            kind: 'custom',
            templateId: template.id,
            templateVersion: version.version,
            scope: template.scope,
            objectId: object.objectId,
            prefilled: prefill.prefilled,
          },
        },
      };
    });
  }

  private async summary(tx: TenantTransaction, doc: Doc): Promise<DocumentSummary> {
    let templateVersion: number | null = null;
    if (doc.templateVersionId) {
      const [row] = await tx
        .select({ version: documentTemplateVersions.version })
        .from(documentTemplateVersions)
        .where(eq(documentTemplateVersions.id, doc.templateVersionId));
      templateVersion = row?.version ?? null;
    }
    return summaryOf(doc, templateVersion);
  }

  private move(
    ctx: SchoolContext,
    id: string,
    action: DocumentAction,
    mode: 'write' | 'approve' | 'cancel',
    change: (
      tx: TenantTransaction,
      doc: Doc,
    ) =>
      | Partial<typeof schoolDocuments.$inferInsert>
      | Promise<Partial<typeof schoolDocuments.$inferInsert>>,
    details?: Record<string, unknown>,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'school_document', id);
      const doc = await this.document(tx, id);
      await requireDocumentAccess(tx, ctx, doc, mode);
      await tx
        .update(schoolDocuments)
        .set(await change(tx, doc))
        .where(eq(schoolDocuments.id, id));
      return {
        result: { id },
        record: { action: `document.${action}`, targetId: id, ...(details ? { details } : {}) },
      };
    });
  }

  private transition(doc: Doc, action: DocumentAction) {
    const result = documentTransition(doc.status, action, doc.cancelledAt !== null);
    if (!result.ok) throw unprocessable(result.reason, REFUSALS[result.reason]);
    return result.status;
  }

  private async document(tx: TenantTransaction, id: string): Promise<Doc> {
    const [doc] = await tx.select().from(schoolDocuments).where(eq(schoolDocuments.id, id));
    if (!doc) throw notFound('document_not_found', 'Documento inesistente.');
    return doc;
  }
}

function summaryOf(doc: Doc, templateVersion: number | null): DocumentSummary {
  return {
    id: doc.id,
    kind: doc.kind,
    schoolYearId: doc.schoolYearId,
    teachingId: doc.teachingId,
    classGroupId: doc.classGroupId,
    status: doc.status,
    createdBy: doc.createdBy,
    submittedAt: doc.submittedAt?.toISOString() ?? null,
    approvedAt: doc.approvedAt?.toISOString() ?? null,
    returnReason: doc.returnReason,
    templateId: doc.templateId,
    templateVersion,
    scope: doc.scope,
    objectId: objectIdOf(doc),
    cancellation: cancellationOf(doc),
  };
}

function refuseValues(check: ReturnType<typeof checkDocumentValues>): void {
  if (check.ok) return;
  const list = check.problems.map((p) => `${p.code} (${p.path})`).join('; ');
  throw badRequest('document_values_invalid', `Valori non validi: ${list}.`);
}

/** The labels of the required fields left empty, for the person handing in. */
function missingList(definition: TemplateDefinition, problems: DocumentValueProblem[]): string {
  const labels = new Map(templateFields(definition).map(({ field }) => [field.key, field.label]));
  return problems
    .map((p) => {
      const key = p.path.replace(/^values\./, '').split(/[.[]/)[0] ?? '';
      return p.code === 'required_missing' ? (labels.get(key) ?? key) : `${key} (${p.code})`;
    })
    .join(', ');
}

/** An attachment field names only files attached to this document and not withdrawn. */
async function requireOwnAttachments(
  tx: TenantTransaction,
  documentId: string,
  definition: TemplateDefinition,
  values: DocumentValues,
): Promise<void> {
  const ids = templateFields(definition)
    .filter(({ field }) => field.type === 'attachment')
    .map(({ field }) => values[field.key])
    .filter((v): v is string => typeof v === 'string' && v !== '');
  if (ids.length === 0) return;
  const found = await tx
    .select({ id: attachments.id })
    .from(attachments)
    .where(
      and(
        inArray(attachments.id, ids),
        eq(attachments.ownerKind, 'school_document'),
        eq(attachments.ownerId, documentId),
        isNull(attachments.cancelledAt),
      ),
    );
  if (new Set(found.map((f) => f.id)).size !== new Set(ids).size)
    throw badRequest('attachment_not_found', 'L’allegato indicato non è di questo documento.');
}
