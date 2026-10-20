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
]);

export const SignInMethodSchema = z.enum(['password', 'spid', 'cie']);

export const MeSchoolSchema = z.object({
  schoolId: z.string(),
  schoolName: z.string(),
  /** Every role the person holds in the school. */
  roles: z.array(RoleSchema),
  /** The roles this session may act in, given how the person signed in. */
  effectiveRoles: z.array(RoleSchema),
});

export const MeResponseSchema = z.object({
  user: z.object({ id: z.string(), displayName: z.string(), email: z.string() }),
  signInMethod: SignInMethodSchema,
  schools: z.array(MeSchoolSchema),
});

export const SchoolContextResponseSchema = z.object({
  schoolId: z.string(),
  userId: z.string(),
  effectiveRoles: z.array(RoleSchema),
});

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
});

export type SignInMethodsResponse = z.infer<typeof SignInMethodsResponseSchema>;
export type MyStudent = z.infer<typeof MyStudentSchema>;
