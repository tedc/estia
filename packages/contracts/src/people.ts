import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { RoleSchema } from './me';

const TAX_CODE = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{16}$/, 'expected a codice fiscale');

export const GUARDIAN_RELATIONSHIPS = ['mother', 'father', 'legal_guardian', 'other'] as const;

/**
 * Adds a person to the school with a role. Staff may get a password; guardians and students
 * sign in with SPID or CIE and are matched by email (docs/auth.md).
 */
export const AddMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  displayName: z.string().trim().min(1).max(200),
  role: RoleSchema,
  taxCode: TAX_CODE.optional(),
  password: z.string().min(12).max(200).optional(),
});
export const MemberSchema = z.object({
  membershipId: z.string(),
  userId: z.string(),
  displayName: z.string(),
  email: z.string(),
  role: RoleSchema,
});

export const CreateStudentSchema = z.object({
  givenName: z.string().trim().min(1).max(100),
  familyName: z.string().trim().min(1).max(100),
  birthDate: DateSchema,
  taxCode: TAX_CODE.optional(),
});
export const StudentSchema = z.object({
  id: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  birthDate: z.string(),
});

export const CreateEnrollmentSchema = z.object({
  studentId: idOf('student'),
  classGroupId: idOf('classGroup'),
  startsOn: DateSchema,
});
export const EndEnrollmentSchema = z.object({
  endsOn: DateSchema,
  /** Why (packages/contracts/src/secretariat.ts); `other` for clients of before 21/10/2026. */
  reason: z
    .enum(['transferred', 'withdrawn', 'class_change', 'year_end', 'other'])
    .default('other'),
  /** The school the student goes to, for a transfer. */
  destination: z.string().trim().min(2).max(300).optional(),
  note: z.string().trim().max(1000).optional(),
});
export const EnrollmentSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  classGroupId: z.string(),
  startsOn: z.string(),
  endsOn: z.string().nullable(),
  student: StudentSchema,
});

export const CreateGuardianshipSchema = z.object({
  studentId: idOf('student'),
  userId: idOf('user'),
  relationship: z.enum(GUARDIAN_RELATIONSHIPS),
  canJustify: z.boolean().default(true),
  receivesCommunications: z.boolean().default(true),
});

/**
 * The account a student signs in with (SPID or CIE, by email): from then on they read their own
 * register, and justify themselves once of age.
 */
export const LinkStudentAccountSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  /** The student's name when omitted. */
  displayName: z.string().trim().min(1).max(200).optional(),
});
export const StudentAccountSchema = z.object({ studentId: z.string(), userId: z.string() });

/** The codice fiscale of a student, added or corrected by the office, with the reason. */
export const SetStudentTaxCodeSchema = z.object({
  taxCode: TAX_CODE,
  reason: z.string().trim().min(3).max(500),
});

/** The outgoing principal hands the school over to the new one, from a date. */
export const PrincipalHandoverSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  displayName: z.string().trim().min(1).max(200),
  taxCode: TAX_CODE.optional(),
  /** The first day of the new principal; the outgoing one ends the day before. */
  from: DateSchema,
  /** The decree of appointment (or of reggenza) of the new principal. */
  decree: z.string().trim().min(3).max(300),
});

/** The plesso a member of the personnel works in; null = the whole school. */
export const SetMemberCampusSchema = z.object({ campusId: idOf('campus').nullable() });

/**
 * A role a school offered to a person who already had an account (SEC-8): it is in force only once
 * the person accepts it after signing in. Only the signed-in person reads their invitations.
 */
export const InvitationSchema = z.object({
  membershipId: z.string(),
  schoolId: z.string(),
  schoolName: z.string(),
  role: RoleSchema,
  invitedAt: z.string(),
});
export type Invitation = z.infer<typeof InvitationSchema>;

export type AddMember = z.infer<typeof AddMemberSchema>;
export type SetMemberCampus = z.infer<typeof SetMemberCampusSchema>;
export type PrincipalHandover = z.infer<typeof PrincipalHandoverSchema>;
export type SetStudentTaxCode = z.infer<typeof SetStudentTaxCodeSchema>;
export type LinkStudentAccount = z.infer<typeof LinkStudentAccountSchema>;
export type StudentAccount = z.infer<typeof StudentAccountSchema>;
export type Member = z.infer<typeof MemberSchema>;
export type CreateStudent = z.infer<typeof CreateStudentSchema>;
export type Student = z.infer<typeof StudentSchema>;
export type CreateEnrollment = z.infer<typeof CreateEnrollmentSchema>;
export type EndEnrollment = z.infer<typeof EndEnrollmentSchema>;
export type Enrollment = z.infer<typeof EnrollmentSchema>;
export type CreateGuardianship = z.infer<typeof CreateGuardianshipSchema>;
