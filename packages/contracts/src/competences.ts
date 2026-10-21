import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

const Key = z.string().regex(/^[a-z][a-z0-9_]{1,40}$/, 'expected a key like `languages`');

export const CompetenceModelDefinitionSchema = z.object({
  axes: z
    .array(
      z.object({
        key: Key,
        title: z.string().trim().min(2).max(200),
        competences: z.array(z.string().trim().min(2).max(500)).min(1).max(30),
      }),
    )
    .min(1)
    .max(20),
  levels: z
    .array(z.object({ key: Key, label: z.string().trim().min(2).max(100) }))
    .min(2)
    .max(10),
  notReachedLevel: Key,
  levelsOfCourse: z.array(z.number().int().min(1).max(5)).min(1).max(5),
});

export const CreateCompetenceModelSchema = z.object({
  name: z.string().trim().min(3).max(200),
  reference: z.string().trim().min(2).max(200),
  /** Omitted: the default of the domain (DM 9/2010, to be verified). */
  definition: CompetenceModelDefinitionSchema.optional(),
});

export const CompetenceModelSchema = z.object({
  id: z.string(),
  name: z.string(),
  reference: z.string(),
  definition: CompetenceModelDefinitionSchema,
  cancellation: CancellationSchema,
});

export const RecordCertificateSchema = z.object({
  studentId: idOf('student'),
  modelId: idOf('competenceModel'),
  /** Axis key → level key of the model. */
  levels: z.record(Key, Key),
  /** Axis key → why the base level is not reached. */
  motivations: z.record(Key, z.string().trim().min(3).max(2000)).default({}),
  decidedOn: DateSchema,
});

export const CertificateSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  schoolYearId: z.string(),
  classGroupId: z.string(),
  model: z.object({ id: z.string(), name: z.string(), reference: z.string() }),
  axes: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      competences: z.array(z.string()),
      level: z.string(),
      levelLabel: z.string(),
      motivation: z.string().nullable(),
    }),
  ),
  decidedOn: z.string(),
  issuedAt: z.string().nullable(),
  cancellation: CancellationSchema,
});

export type CompetenceModelDefinition = z.infer<typeof CompetenceModelDefinitionSchema>;
export type CreateCompetenceModel = z.infer<typeof CreateCompetenceModelSchema>;
export type CompetenceModelResponse = z.infer<typeof CompetenceModelSchema>;
export type RecordCertificate = z.infer<typeof RecordCertificateSchema>;
export type Certificate = z.infer<typeof CertificateSchema>;
