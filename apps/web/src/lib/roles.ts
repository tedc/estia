import type { MeSchool, MyPermissions } from '@registro/contracts';

type Role = MeSchool['effectiveRoles'][number];
export type Capability = MyPermissions['capabilities'][number];

/**
 * What to show to whom. Only the interface: every action is checked again by the API, which
 * answers with a clear error when a role may not do something. With the capabilities of
 * `GET /me/permissions` a new role gets the right menus without changing the web app.
 */
export interface Abilities {
  roles: Role[];
  /** Capabilities from the API (empty until loaded). */
  capabilities: Capability[];
  /** Whether the session holds a capability. */
  has: (capability: Capability) => boolean;
  /** Staff of the school: sees classes, subjects, colleagues. */
  staff: boolean;
  /** Teaches: has a cockpit of the day. */
  teacher: boolean;
  coordinator: boolean;
  /** Runs the school's records: the presidenza and the office. */
  office: boolean;
  /** Principal, vice principal or collaborator: authorises substitutions and permissions. */
  presidenza: boolean;
  /** Personnel of the school (teachers, office, ATA): uses the personnel desk. */
  member: boolean;
  guardian: boolean;
  student: boolean;
  /** Guardian or student: the family area. */
  family: boolean;
}

// Used only before the capabilities arrive (e.g. to pick the landing page).
const FALLBACK: Partial<Record<Role, Capability[]>> = {
  principal: ['register.admin', 'register.read', 'presidenza', 'staff.member'],
  vice_principal: ['register.admin', 'register.read', 'presidenza', 'staff.member'],
  ds_collaborator: ['register.admin', 'register.read', 'presidenza', 'staff.member'],
  secretary: ['register.admin', 'register.read', 'staff.member'],
  dsga: ['register.admin', 'register.read', 'staff.member'],
  admin_assistant_students: ['register.admin', 'register.read', 'staff.member'],
  teacher: ['register.read', 'teaching', 'staff.member'],
  class_coordinator: ['register.read', 'teaching', 'staff.member'],
  // The rest of the personnel (ATA, referents) land on the personnel desk.
  admin_assistant_staff: ['staff.member'],
  technical_assistant: ['staff.member'],
  school_assistant: ['staff.member'],
  digital_animator: ['staff.member'],
  civics_referent: ['staff.member'],
  inclusion_referent: ['staff.member'],
  pcto_referent: ['staff.member'],
};

export function abilitiesOf(
  roles: readonly Role[],
  capabilities?: readonly Capability[],
): Abilities {
  const caps = capabilities
    ? [...capabilities]
    : [...new Set(roles.flatMap((r) => FALLBACK[r] ?? []))];
  const has = (c: Capability) => caps.includes(c);
  const hasRole = (...r: Role[]) => roles.some((x) => r.includes(x));
  return {
    roles: [...roles],
    capabilities: caps,
    has,
    staff: has('register.read'),
    teacher: has('teaching'),
    coordinator: hasRole('class_coordinator'),
    office: has('register.admin'),
    presidenza: has('presidenza'),
    member: has('staff.member'),
    guardian: hasRole('guardian'),
    student: hasRole('student'),
    family: hasRole('guardian', 'student'),
  };
}

/** Where a person lands after choosing the school. */
export function homeOf(can: Abilities): string {
  if (can.teacher) return '/oggi';
  if (can.office) return '/segreteria';
  if (can.family) return '/famiglia';
  if (can.member) return '/personale';
  return '/';
}
