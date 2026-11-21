import { z } from 'zod';

// Kept in sync with packages/domain/src/vocabulary.ts and sign-in.ts (contracts depends on zod
// only); a test in apps/api checks they match.
export const RoleSchema = z.enum([
  'principal',
  'vice_principal',
  'teacher',
  'class_coordinator',
  'secretary',
  'guardian',
  'student',
  'ds_collaborator',
  'dsga',
  'admin_assistant_students',
  'admin_assistant_staff',
  'technical_assistant',
  'school_assistant',
  'digital_animator',
  'civics_referent',
  'inclusion_referent',
  'pcto_referent',
]);

export const SignInMethodSchema = z.enum(['password', 'spid', 'cie']);

export const MeSchoolSchema = z.object({
  schoolId: z.string(),
  schoolName: z.string(),
  /** Every role the person holds in the school. */
  roles: z.array(RoleSchema),
  /** The roles this session may act in, given how the person signed in and the school's rules. */
  effectiveRoles: z.array(RoleSchema),
  /**
   * Some roles are left out because the school asks a second factor after the password for them
   * (SEC-4): turning it on, or signing in with SPID or CIE, gives them back.
   */
  secondFactorMissing: z.boolean().optional(),
});

export const MeResponseSchema = z.object({
  user: z.object({ id: z.string(), displayName: z.string(), email: z.string() }),
  signInMethod: SignInMethodSchema,
  /** The authenticator app: turned on for the person, used by this session (SEC-4). */
  secondFactor: z.object({ enabled: z.boolean(), used: z.boolean() }).optional(),
  schools: z.array(MeSchoolSchema),
});

/**
 * The QR code of the authenticator app being set up (SEC-4): the `otpauth://` link Better Auth
 * returned to this session, drawn by the API so no third-party service ever sees the secret.
 */
export const SecondFactorQrRequestSchema = z.object({
  uri: z
    .string()
    .max(600)
    .refine((uri) => uri.startsWith('otpauth://totp/'), 'expected an otpauth://totp/ link'),
});
export const SecondFactorQrSchema = z.object({ qrRows: z.array(z.string()) });
export type SecondFactorQrRequest = z.infer<typeof SecondFactorQrRequestSchema>;
export type SecondFactorQr = z.infer<typeof SecondFactorQrSchema>;

/**
 * A link by email to choose the password again, asked by the person for themselves (SEC-4):
 * after it, a session with the password may set up the first authenticator app. `queued` is
 * false when one is already waiting to be sent.
 */
export const SecondFactorEnrollmentLinkSchema = z.object({ queued: z.boolean() });
export type SecondFactorEnrollmentLink = z.infer<typeof SecondFactorEnrollmentLinkSchema>;

export const SchoolContextResponseSchema = z.object({
  schoolId: z.string(),
  userId: z.string(),
  effectiveRoles: z.array(RoleSchema),
  schoolName: z.string(),
  /** Codice meccanografico: the address of the public pages, `/scuole/<codice>/albo`. */
  ministryCode: z.string(),
});

/** Kept in sync with packages/domain/src/permissions.ts; add at the end, never rename. */
export const CAPABILITIES = [
  'register.admin',
  'register.read',
  'staff.admin',
  'presidenza',
  'teaching',
  'staff.member',
  'civics.overview',
  'circulars.draft',
  'circulars.sign',
  'plans.deadlines',
  'protocol.register',
  'protocol.cancel',
  'albo.publish',
  'albo.cancel',
  'staff_requests.decide_teachers',
  'staff_requests.decide_ata',
  'payments.manage',
  'students.special',
  'pcto.overview',
  'compensation.manage',
  'appointments.issue',
  'register.override',
  'audit.read',
] as const;

/** What this session may do in the school, from its effective roles. */
export const MyPermissionsSchema = z.object({
  schoolId: z.string(),
  effectiveRoles: z.array(RoleSchema),
  capabilities: z.array(z.enum(CAPABILITIES)),
});
export type MyPermissions = z.infer<typeof MyPermissionsSchema>;

export type MeResponse = z.infer<typeof MeResponseSchema>;
export type MeSchool = z.infer<typeof MeSchoolSchema>;
export type SchoolContextResponse = z.infer<typeof SchoolContextResponseSchema>;

export const SignInMethodsResponseSchema = z.object({
  password: z.boolean(),
  spid: z.boolean(),
  cie: z.boolean(),
});

export const MyStudentSchema = z.object({
  id: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  relation: z.enum(['guardian', 'self']),
  /** The class today («4ª B»): families do not read `/classes`. Null when not enrolled. */
  classGroupId: z.string().nullable().optional(),
  className: z.string().nullable().optional(),
  /** Of age today (18 years): a student of age justifies themselves. */
  isAdult: z.boolean().optional(),
  /** Whether this person may justify the student's absences, as `POST /justifications` decides. */
  mayJustify: z.boolean().optional(),
  /**
   * Where the school takes justifications (HYB-4): `register`, `paper` (the booklet or the printed
   * form, brought to school: no «Giustifica» button) or `both`. Clients tolerate new values.
   */
  justificationChannel: z.string().optional(),
});

export type SignInMethodsResponse = z.infer<typeof SignInMethodsResponseSchema>;
export type MyStudent = z.infer<typeof MyStudentSchema>;
