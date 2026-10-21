import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  Certificate,
  CompetenceModelDefinition,
  CompetenceModelResponse,
  CreateCompetenceModel,
  CreatedResponse,
  RecordCertificate,
} from '@registro/contracts';
import {
  classGroups,
  competenceCertificates,
  competenceModels,
  type TenantTransaction,
} from '@registro/db';
import {
  type CompetenceModel,
  checkCertificate,
  checkCompetenceModel,
  DM_9_2010_MODEL,
  newId,
} from '@registro/domain';
import { asc, eq } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classOfStudent,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  requireCouncilChair,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

const REFUSALS = {
  wrong_year_of_course: 'La certificazione si rilascia alla fine degli anni di corso del modello.',
  axis_missing: 'Serve un livello per ogni asse del modello, e solo per quelli.',
  unknown_level: 'Livello non previsto dal modello.',
  motivation_required: 'Il livello base non raggiunto va motivato.',
} as const;

/**
 * Certification of competences at the end of the compulsory education: the model is data (the
 * default of the domain, or the school's), the class council decides the levels, the principal
 * issues the certificate; the family sees it once issued.
 */
@Injectable()
export class CompetencesService {
  constructor(private readonly actions: SchoolActions) {}

  createModel(ctx: SchoolContext, input: CreateCompetenceModel): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('competenceModel');
    const definition =
      input.definition ?? (structuredClone(DM_9_2010_MODEL) as CompetenceModelDefinition);
    const check = checkCompetenceModel(definition);
    if (!check.ok) throw badRequest('model_invalid', `Modello non valido: ${check.problem}.`);
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(competenceModels).values({
        id,
        schoolId: ctx.schoolId,
        name: input.name,
        reference: input.reference,
        definition,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'competence_model.create',
          targetId: id,
          details: { reference: input.reference },
        },
      };
    });
  }

  models(ctx: SchoolContext): Promise<CompetenceModelResponse[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(competenceModels)
        .orderBy(asc(competenceModels.createdAt));
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        reference: r.reference,
        definition: r.definition as CompetenceModelDefinition,
        cancellation: cancellationOf(r),
      }));
    });
  }

  record(ctx: SchoolContext, input: RecordCertificate): Promise<CreatedResponse> {
    const id = newId('competenceCertificate');
    return this.actions.write(ctx, async (tx) => {
      const classGroupId = await classOfStudent(tx, input.studentId, input.decidedOn);
      if (!classGroupId)
        throw badRequest('student_not_enrolled', 'Lo studente non era iscritto in quella data.');
      await requireCouncilChair(tx, ctx, classGroupId);
      const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
      const model = await this.model(tx, input.modelId);
      if (model.cancelledAt) throw unprocessable('model_retired', 'Il modello non è più in uso.');
      const check = checkCertificate(model.definition as CompetenceModel, {
        levelOfCourse: cls?.level ?? 0,
        levels: input.levels,
        motivations: input.motivations,
      });
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      await tx.insert(competenceCertificates).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        schoolYearId: (cls as { schoolYearId: string }).schoolYearId,
        classGroupId,
        modelId: input.modelId,
        levels: input.levels,
        motivations: input.motivations,
        decidedOn: input.decidedOn,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'competence_certificate.record',
          targetId: id,
          details: { studentId: input.studentId },
        },
      };
    });
  }

  issue(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const row = await this.certificate(tx, id);
      if (row.cancelledAt) throw unprocessable('certificate_cancelled', 'Certificato annullato.');
      if (row.issuedAt) throw unprocessable('certificate_issued', 'Certificato già rilasciato.');
      await tx
        .update(competenceCertificates)
        .set({ issuedAt: new Date(), issuedBy: ctx.userId })
        .where(eq(competenceCertificates.id, id));
      return { result: { id }, record: { action: 'competence_certificate.issue', targetId: id } };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await this.certificate(tx, id);
      await tx
        .update(competenceCertificates)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(competenceCertificates.id, id));
      return {
        result: { id },
        record: { action: 'competence_certificate.cancel', targetId: id, details: input },
      };
    });
  }

  /** The certificates of a student: staff see drafts too, the family only issued ones. */
  forStudent(ctx: SchoolContext, studentId: string): Promise<Certificate[]> {
    return this.actions.read(ctx, async (tx) => {
      const relation = await relationToStudent(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select({ c: competenceCertificates, m: competenceModels })
        .from(competenceCertificates)
        .innerJoin(competenceModels, eq(competenceModels.id, competenceCertificates.modelId))
        .where(eq(competenceCertificates.studentId, studentId))
        .orderBy(asc(competenceCertificates.decidedOn));
      return rows
        .filter(
          ({ c }) =>
            relation === 'admin' ||
            relation === 'teacher' ||
            (c.issuedAt !== null && c.cancelledAt === null),
        )
        .map(({ c, m }) => {
          const model = m.definition as CompetenceModel;
          const levels = c.levels as Record<string, string>;
          const motivations = c.motivations as Record<string, string>;
          return {
            id: c.id,
            studentId: c.studentId,
            schoolYearId: c.schoolYearId,
            classGroupId: c.classGroupId,
            model: { id: m.id, name: m.name, reference: m.reference },
            axes: model.axes.map((axis) => ({
              key: axis.key,
              title: axis.title,
              competences: [...axis.competences],
              level: levels[axis.key] ?? '',
              levelLabel: model.levels.find((l) => l.key === levels[axis.key])?.label ?? '',
              motivation: motivations[axis.key] ?? null,
            })),
            decidedOn: c.decidedOn,
            issuedAt: c.issuedAt?.toISOString() ?? null,
            cancellation: cancellationOf(c),
          };
        });
    });
  }

  private async model(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(competenceModels).where(eq(competenceModels.id, id));
    if (!row) throw notFound('competence_model_not_found', 'Modello inesistente.');
    return row;
  }

  private async certificate(tx: TenantTransaction, id: string) {
    const [row] = await tx
      .select()
      .from(competenceCertificates)
      .where(eq(competenceCertificates.id, id));
    if (!row) throw notFound('certificate_not_found', 'Certificato inesistente.');
    return row;
  }
}
