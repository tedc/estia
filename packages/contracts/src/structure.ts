import { z } from 'zod';
import { DateSchema, idOf } from './common';

export const PERIOD_KINDS = ['term', 'semester', 'pentamester', 'other'] as const;
export const STUDY_GROUP_KINDS = [
  'religion',
  'religion_alternative',
  'articulation',
  'language',
  'custom',
] as const;
export const TEACHING_KINDS = ['curricular', 'lab_codocent', 'support', 'religion'] as const;

export const CreateSchoolYearSchema = z
  .object({
    label: z.string().regex(/^\d{4}\/\d{2}$/, 'expected e.g. 2026/27'),
    startsOn: DateSchema,
    endsOn: DateSchema,
  })
  .refine((v) => v.startsOn < v.endsOn, {
    message: 'startsOn must precede endsOn',
    path: ['endsOn'],
  });
export const SchoolYearSchema = z.object({
  id: z.string(),
  label: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
});

export const CreatePeriodSchema = z
  .object({
    kind: z.enum(PERIOD_KINDS),
    ordinal: z.number().int().min(1).max(6),
    name: z.string().trim().min(1),
    startsOn: DateSchema,
    endsOn: DateSchema,
  })
  .refine((v) => v.startsOn < v.endsOn, {
    message: 'startsOn must precede endsOn',
    path: ['endsOn'],
  });
export const PeriodSchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  kind: z.enum(PERIOD_KINDS),
  ordinal: z.number(),
  name: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
});

export const CreateNamedSchema = z.object({
  name: z.string().trim().min(1).max(200),
  ministryCode: z.string().trim().min(1).max(20).optional(),
});
export const PCTO_TRACKS = ['liceo', 'tecnico', 'professionale'] as const;
export const CreateCourseSchema = CreateNamedSchema.extend({
  /** A vocational course (istituto professionale): its students have a PFI. */
  vocational: z.boolean().default(false),
  /** Liceo, tecnico or professionale: sets the PCTO minimum of its students. */
  pctoTrack: z.enum(PCTO_TRACKS).optional(),
});
export const CourseSchema = z.object({
  id: z.string(),
  name: z.string(),
  ministryCode: z.string().nullable(),
  vocational: z.boolean(),
  pctoTrack: z.enum(PCTO_TRACKS).nullable().optional(),
});
export const CreateCampusSchema = CreateNamedSchema.extend({
  address: z.string().trim().max(300).optional(),
});
export const CreateSubjectSchema = CreateNamedSchema.extend({
  shortName: z.string().trim().max(20).optional(),
});
export const NamedSchema = z.object({
  id: z.string(),
  name: z.string(),
  ministryCode: z.string().nullable(),
});

export const CreateClassSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  level: z.number().int().min(1).max(5),
  section: z.string().trim().min(1).max(10),
  courseId: idOf('course').optional(),
  campusId: idOf('campus').optional(),
  annualMinutes: z.number().int().positive().optional(),
});
export const ClassSchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  level: z.number(),
  section: z.string(),
  name: z.string(),
  courseId: z.string().nullable(),
  campusId: z.string().nullable(),
  annualMinutes: z.number().nullable(),
});

/** Where a class stands: its course (indirizzo) and campus (plesso); null takes it away. */
export const SetClassCourseSchema = z.object({
  courseId: idOf('course').nullable(),
  campusId: idOf('campus').nullable(),
});

export const CreateStudyGroupSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  kind: z.enum(STUDY_GROUP_KINDS),
  name: z.string().trim().min(1).max(200),
});
export const StudyGroupSchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  kind: z.enum(STUDY_GROUP_KINDS),
  name: z.string(),
});
export const AddStudyGroupMembersSchema = z.object({
  enrollmentIds: z.array(idOf('enrollment')).min(1),
});
/** Takes students out of a group (they changed language, left the alternative activity). */
export const RemoveStudyGroupMembersSchema = AddStudyGroupMembersSchema;
/** A member of a study group: the enrollment, its student and class. */
export const StudyGroupMemberSchema = z.object({
  enrollmentId: z.string(),
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  classGroupId: z.string(),
  className: z.string(),
  /** The enrollment ended (transfer, class change): the student no longer attends. */
  enrollmentEndsOn: z.string().nullable(),
});

export const CreateTeachingSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  teacherId: idOf('user'),
  classGroupId: idOf('classGroup'),
  studyGroupId: idOf('studyGroup').optional(),
  subjectId: idOf('subject'),
  kind: z.enum(TEACHING_KINDS).default('curricular'),
  startsOn: DateSchema.optional(),
  endsOn: DateSchema.optional(),
});
export const TeachingSchema = z.object({
  id: z.string(),
  teacherId: z.string(),
  classGroupId: z.string(),
  studyGroupId: z.string().nullable(),
  subjectId: z.string(),
  kind: z.enum(TEACHING_KINDS),
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
});

export type CreateSchoolYear = z.infer<typeof CreateSchoolYearSchema>;
export type CreatePeriod = z.infer<typeof CreatePeriodSchema>;
export type CreateNamed = z.infer<typeof CreateNamedSchema>;
export type CreateCourse = z.infer<typeof CreateCourseSchema>;
export type Course = z.infer<typeof CourseSchema>;
export type CreateCampus = z.infer<typeof CreateCampusSchema>;
export type CreateSubject = z.infer<typeof CreateSubjectSchema>;
export type CreateClass = z.infer<typeof CreateClassSchema>;
export type SetClassCourse = z.infer<typeof SetClassCourseSchema>;
export type CreateStudyGroup = z.infer<typeof CreateStudyGroupSchema>;
export type AddStudyGroupMembers = z.infer<typeof AddStudyGroupMembersSchema>;
export type RemoveStudyGroupMembers = z.infer<typeof RemoveStudyGroupMembersSchema>;
export type StudyGroupMember = z.infer<typeof StudyGroupMemberSchema>;
export type CreateTeaching = z.infer<typeof CreateTeachingSchema>;
export type ClassGroup = z.infer<typeof ClassSchema>;
export type Teaching = z.infer<typeof TeachingSchema>;
