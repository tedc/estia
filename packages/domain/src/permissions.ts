import type { Role } from './vocabulary';

/**
 * What a role lets a person do in a school. The API checks capabilities, not role names, so a new
 * role inherits the right permissions by being listed here. Returned by `GET /me/permissions`:
 * add values at the end, never rename or remove one.
 */
export const CAPABILITIES = [
  /** Run the school's records: structure, students, enrollments, outcomes, every class. */
  'register.admin',
  /** Read the school's records (structure, people, students): administration and teachers. */
  'register.read',
  /** Personnel matters: staff absences, availability for substitutions, hour bank. */
  'staff.admin',
  /** The presidenza: substitutions, late entries and early exits, standing permissions. */
  'presidenza',
  /** Teaching posts and the class register of the classes taught. */
  'teaching',
  /** A member of the school's personnel: may sign in with the school's own credentials. */
  'staff.member',
  /** Educazione civica hours of every class (L. 92/2019): its coordinating teacher. */
  'civics.overview',
  /** Draft circulars (circolari) for the principal to sign: the office and the presidenza. */
  'circulars.draft',
  /** Sign and publish circulars, which numbers them: the principal and who acts for them. */
  'circulars.sign',
  /** The deadlines of PEI, PDP and PFI (existence and state, never content). */
  'plans.deadlines',
  /** Register documents in the protocol (in, out, internal) and read it: the office, the presidenza. */
  'protocol.register',
  /**
   * Annul a protocol entry and keep the titolario: who is responsible for the protocol service
   * (DPR 445/2000, art. 54 and 61), the principal and the DSGA.
   */
  'protocol.cancel',
  /**
   * Publish acts on the albo online and contents of Amministrazione trasparente: the office and
   * the presidenza. Who publishes answers for blacking out personal data in the documents.
   */
  'albo.publish',
  /**
   * Annul a publication of the albo and keep the sections of Amministrazione trasparente: who is
   * responsible for publication, the principal and the DSGA.
   */
  'albo.cancel',
  /** Decide the requests of the teachers at the personnel desk (ferie, permits): the principal. */
  'staff_requests.decide_teachers',
  /** Decide the requests of the ATA personnel at the personnel desk: the DSGA. */
  'staff_requests.decide_ata',
  /**
   * Issue and cancel pagoPA payment notices and follow their state by class: the DSGA, who runs
   * the school's accounts, the office and the principal.
   */
  'payments.manage',
  /**
   * Read and keep the special-category data of students (GDPR art. 9): PEI, PDP, PFI and GLO,
   * health notes, disciplinary measures, religion and exemptions. The presidenza and the office
   * of the students; never the DSGA, who runs the accounts. Teachers read them through their class.
   */
  'students.special',
  /** PCTO hours of every class and student (aggregates only): the PCTO referent and the presidenza. */
  'pcto.overview',
  /**
   * The budget of the accessory compensation (MOF) and the split agreed in the school's
   * integrative bargaining: the DSGA, who runs the accounts, and the principal.
   */
  'compensation.manage',
  /** Issue and revoke the appointments (nomine) on the MOF budget: the principal, who signs them. */
  'appointments.issue',
  /**
   * Act on the register of any class beyond one's own posts (grades, notes, assessments), annul
   * the acts of others, grant derogations on absences and chair any class council: the presidenza
   * (SEC-7). Running the records (`register.admin`) reads every class but does not write in it.
   */
  'register.override',
  /**
   * Consult the register of actions (`audit_log`) and the sign-in events of the school's people
   * (SEC-11): the presidenza, who answers for the school's data. Read only, and every
   * consultation is itself recorded.
   */
  'audit.read',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

const PRESIDENZA: readonly Role[] = ['principal', 'vice_principal', 'ds_collaborator'];
const REGISTER_ADMIN: readonly Role[] = [
  ...PRESIDENZA,
  'secretary',
  'dsga',
  'admin_assistant_students',
];
const STAFF_ADMIN: readonly Role[] = [...PRESIDENZA, 'secretary', 'dsga', 'admin_assistant_staff'];
const TEACHING: readonly Role[] = ['teacher', 'class_coordinator'];

/**
 * Least privilege: technical assistants, school assistants (collaboratori scolastici) and the
 * digital animator are personnel without access to students' data; a referent is a teacher with
 * one more role, and sees through it only the aggregate it coordinates.
 */
const GRANTS: Record<Capability, readonly Role[]> = {
  'register.admin': REGISTER_ADMIN,
  'register.read': [...REGISTER_ADMIN, ...TEACHING],
  'staff.admin': STAFF_ADMIN,
  presidenza: PRESIDENZA,
  teaching: TEACHING,
  'staff.member': [
    ...REGISTER_ADMIN,
    'admin_assistant_staff',
    ...TEACHING,
    'technical_assistant',
    'school_assistant',
    'digital_animator',
    'civics_referent',
    'inclusion_referent',
    'pcto_referent',
  ],
  'civics.overview': ['civics_referent'],
  'circulars.draft': [...REGISTER_ADMIN, 'admin_assistant_staff'],
  'circulars.sign': PRESIDENZA,
  'plans.deadlines': [...PRESIDENZA, 'inclusion_referent'],
  'protocol.register': [...REGISTER_ADMIN, 'admin_assistant_staff'],
  'protocol.cancel': ['principal', 'dsga'],
  'albo.publish': [...REGISTER_ADMIN, 'admin_assistant_staff'],
  'albo.cancel': ['principal', 'dsga'],
  'staff_requests.decide_teachers': ['principal'],
  'staff_requests.decide_ata': ['dsga'],
  'payments.manage': ['principal', 'dsga', 'secretary', 'admin_assistant_students'],
  'students.special': [...PRESIDENZA, 'secretary', 'admin_assistant_students'],
  'pcto.overview': ['pcto_referent', ...PRESIDENZA],
  'compensation.manage': ['principal', 'dsga'],
  'appointments.issue': ['principal'],
  'register.override': PRESIDENZA,
  'audit.read': PRESIDENZA,
};

/**
 * The offices a school may allow to annul the register acts of others besides the presidenza
 * (SEC-7, `register_override_roles`): none by default. Never a teacher: a teacher annuls their own.
 */
export const REGISTER_OVERRIDE_ROLES = ['secretary', 'dsga', 'admin_assistant_students'] as const;
export type RegisterOverrideRole = (typeof REGISTER_OVERRIDE_ROLES)[number];

/** The roles holding a capability. */
export function rolesWith(capability: Capability): readonly Role[] {
  return GRANTS[capability];
}

/** Whether any of these roles holds the capability. */
export function can(roles: readonly Role[], capability: Capability): boolean {
  return roles.some((role) => GRANTS[capability].includes(role));
}

/** Every capability these roles hold, in the order of `CAPABILITIES`. */
export function capabilitiesOf(roles: readonly Role[]): Capability[] {
  return CAPABILITIES.filter((capability) => can(roles, capability));
}

/**
 * Roles only the principal grants: the leadership of the school and the DSGA. Nobody grants the
 * principal through the API (the first principal comes with the school).
 */
export const LEADERSHIP_ROLES: readonly Role[] = [
  'principal',
  'vice_principal',
  'ds_collaborator',
  'dsga',
];

/**
 * What anyone who runs the register may hand out although they do not hold it: teaching posts
 * (a secretary enrols the teachers) and being personnel.
 */
const GRANTABLE_WITHOUT_HOLDING: readonly Capability[] = ['teaching', 'staff.member'];

/**
 * Whether people with `granterRoles` may give `role` to someone. The principal gives every role
 * but their own; anyone else gives only a role whose capabilities they hold already (besides
 * teaching), so an office cannot widen its own powers or another's: the students office does not
 * make a secretary (personnel matters) nor a referent for inclusion (plans).
 */
export function mayGrantRole(granterRoles: readonly Role[], role: Role): boolean {
  if (role === 'principal') return false;
  if (granterRoles.includes('principal')) return true;
  if (LEADERSHIP_ROLES.includes(role)) return false;
  const held = new Set(capabilitiesOf(granterRoles));
  return capabilitiesOf([role]).every(
    (capability) => held.has(capability) || GRANTABLE_WITHOUT_HOLDING.includes(capability),
  );
}
