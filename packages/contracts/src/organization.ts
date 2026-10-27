import { z } from 'zod';
import { BODY_KINDS, BODY_MEMBER_ROLES } from './bodies';
import { DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const STAFF_ASSIGNMENT_KINDS = [
  'deputy',
  'site_head',
  'strategic_function',
  'referent',
  'pcto_tutor',
  'work_placement_tutor',
  'digital_animator',
  'safety',
  'other',
] as const;

/** An assignment of the organigram, recorded by the presidenza. */
export const CreateStaffAssignmentSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  /** A member of the staff of the school. */
  userId: idOf('user'),
  kind: z.enum(STAFF_ASSIGNMENT_KINDS),
  /** What the assignment is, e.g. «Area 2 – Inclusione», «Referente bullismo». */
  title: z.string().trim().min(2).max(200),
  /** Required for a PCTO tutor; allowed only for the class tutors. */
  classGroupId: idOf('classGroup').optional(),
  /** Required for the head of a plesso. */
  campusId: idOf('campus').optional(),
  startsOn: DateSchema,
  endsOn: DateSchema.optional(),
});

export const StaffAssignmentSchema = z.object({
  id: z.string(),
  userId: z.string(),
  displayName: z.string(),
  kind: z.enum(STAFF_ASSIGNMENT_KINDS),
  title: z.string(),
  classGroupId: z.string().nullable(),
  /** E.g. «4ª B», for a class tutor. */
  className: z.string().nullable(),
  campusId: z.string().nullable(),
  campusName: z.string().nullable(),
  startsOn: z.string(),
  endsOn: z.string().nullable(),
});

const PersonSchema = z.object({ userId: z.string(), displayName: z.string() });

/**
 * The organigram of a school year, for the whole staff: the leadership (from the roles), the
 * standing assignments, the coordinators of the classes, the departments and committees.
 */
export const OrganigramSchema = z.object({
  schoolYearId: z.string(),
  leadership: z.array(
    PersonSchema.extend({ role: z.enum(['principal', 'vice_principal', 'dsga']) }),
  ),
  /** Standing today (or at the start of the year, for a year not begun), in the order of the kinds. */
  assignments: z.array(StaffAssignmentSchema),
  coordinators: z.array(
    z.object({
      classGroupId: z.string(),
      className: z.string(),
      /** Null when the class has no designated coordinator. */
      coordinator: PersonSchema.nullable(),
    }),
  ),
  groups: z.array(
    z.object({
      bodyId: z.string(),
      kind: z.enum(BODY_KINDS),
      name: z.string(),
      members: z.array(
        z.object({
          userId: z.string().nullable(),
          displayName: z.string(),
          role: z.enum(BODY_MEMBER_ROLES),
        }),
      ),
    }),
  ),
});

export type CreateStaffAssignment = z.infer<typeof CreateStaffAssignmentSchema>;
export type StaffAssignment = z.infer<typeof StaffAssignmentSchema>;
export type Organigram = z.infer<typeof OrganigramSchema>;
