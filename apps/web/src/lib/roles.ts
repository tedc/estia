import type { MeSchool } from '@registro/contracts';

type Role = MeSchool['effectiveRoles'][number];

/**
 * What to show to whom. Only the interface: every action is checked again by the API, which
 * answers with a clear error when a role may not do something.
 */
export interface Abilities {
  roles: Role[];
  /** Staff of the school: sees classes, subjects, colleagues. */
  staff: boolean;
  /** Teaches: has a cockpit of the day. */
  teacher: boolean;
  coordinator: boolean;
  /** Principal, vice principal or secretary: runs the school's records. */
  office: boolean;
  /** Principal or vice principal: authorises substitutions and permissions. */
  presidenza: boolean;
  guardian: boolean;
  student: boolean;
  /** Guardian or student: the family area. */
  family: boolean;
}

export function abilitiesOf(roles: readonly Role[]): Abilities {
  const has = (...r: Role[]) => roles.some((x) => r.includes(x));
  return {
    roles: [...roles],
    staff: has('principal', 'vice_principal', 'secretary', 'teacher', 'class_coordinator'),
    teacher: has('teacher', 'class_coordinator'),
    coordinator: has('class_coordinator'),
    office: has('principal', 'vice_principal', 'secretary'),
    presidenza: has('principal', 'vice_principal'),
    guardian: has('guardian'),
    student: has('student'),
    family: has('guardian', 'student'),
  };
}

/** Where a person lands after choosing the school. */
export function homeOf(can: Abilities): string {
  if (can.teacher) return '/oggi';
  if (can.office) return '/segreteria';
  if (can.family) return '/famiglia';
  return '/';
}
