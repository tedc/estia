import { Injectable } from '@nestjs/common';
import type {
  AddDocumentVersion,
  CreateDocument,
  CreatedResponse,
  DocumentSummary,
  ReturnDocument,
  SchoolDocument,
} from '@registro/contracts';
import {
  classGroups,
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
  type DocumentAction,
  documentScope,
  documentTransition,
  may15Template,
  newId,
  taughtProgrammeDraft,
} from '@registro/domain';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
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
import type { SchoolContext } from '../school-context/school-context';

type Doc = typeof schoolDocuments.$inferSelect;

const REFUSALS = {
  document_approved: 'Il documento è approvato: non si modifica più.',
  not_submitted: 'Il documento non è stato consegnato.',
  not_a_draft: 'Il documento è consegnato: si modifica solo se viene restituito.',
} as const;

const denied = () =>
  forbidden('document_access_denied', 'Non puoi vedere o modificare questo documento.');

/**
 * Who may do what with a document. Teaching documents: the teacher of the post writes, the
 * presidenza approves, the class teachers read; an approved programme is read by the class too.
 * The document of 15 May: the coordinator writes, the council chair approves, and once approved
 * the class reads it (it is published).
 */
export async function requireDocumentAccess(
  tx: TenantTransaction,
  ctx: SchoolContext,
  doc: Doc,
  mode: 'read' | 'write' | 'approve',
): Promise<void> {
  const today = todayInItaly();
  if (doc.kind === 'may_15_document') {
    if (mode === 'approve') return requireCouncilChair(tx, ctx, doc.classGroupId);
    if (isAdmin(ctx) || (await isClassCoordinator(tx, ctx, doc.classGroupId, today))) return;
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
  if (hasAnyRole(ctx, STAFF_ROLES) && (await teachesClass(tx, ctx.userId, doc.classGroupId, today)))
    return;
  if (
    doc.status === 'approved' &&
    (doc.kind === 'taught_programme' || doc.kind === 'may_15_document')
  )
    return requireClassReadAccess(tx, ctx, doc.classGroupId, today);
  throw denied();
}

/** Teacher and class-council documents, in versions, with draft → submitted → approved. */
@Injectable()
export class DocumentsService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateDocument): Promise<CreatedResponse> {
    const id = newId('schoolDocument');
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
        body: input.body,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'document.version', targetId: id, details: { version } },
      };
    });
  }

  submit(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    return this.move(ctx, id, 'submit', 'write', (doc) => ({
      status: this.transition(doc, 'submit'),
      submittedAt: new Date(),
      submittedBy: ctx.userId,
      returnReason: null,
    }));
  }

  approve(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    return this.move(ctx, id, 'approve', 'approve', (doc) => ({
      status: this.transition(doc, 'approve'),
      approvedAt: new Date(),
      approvedBy: ctx.userId,
    }));
  }

  giveBack(ctx: SchoolContext, id: string, input: ReturnDocument): Promise<CreatedResponse> {
    return this.move(ctx, id, 'return', 'approve', (doc) => ({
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
        ...summaryOf(doc),
        versions: versions.map((v) => ({
          version: v.version,
          body: v.body,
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
          visible.push(summaryOf(row));
        } catch {
          // Not readable by this person: not listed.
        }
      }
      return visible;
    });
  }

  private move(
    ctx: SchoolContext,
    id: string,
    action: DocumentAction,
    mode: 'write' | 'approve',
    change: (doc: Doc) => Partial<typeof schoolDocuments.$inferInsert>,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'school_document', id);
      const doc = await this.document(tx, id);
      await requireDocumentAccess(tx, ctx, doc, mode);
      await tx.update(schoolDocuments).set(change(doc)).where(eq(schoolDocuments.id, id));
      return { result: { id }, record: { action: `document.${action}`, targetId: id } };
    });
  }

  private transition(doc: Doc, action: DocumentAction) {
    const result = documentTransition(doc.status, action);
    if (!result.ok) throw unprocessable(result.reason, REFUSALS[result.reason]);
    return result.status;
  }

  private async document(tx: TenantTransaction, id: string): Promise<Doc> {
    const [doc] = await tx.select().from(schoolDocuments).where(eq(schoolDocuments.id, id));
    if (!doc) throw notFound('document_not_found', 'Documento inesistente.');
    return doc;
  }
}

function summaryOf(doc: Doc): DocumentSummary {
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
  };
}
