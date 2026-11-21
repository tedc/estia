'use client';

import {
  type ClassGroup,
  ClassSchema,
  type Member,
  MemberSchema,
  type MeResponse,
  MeResponseSchema,
  type MeSchool,
  MyPermissionsSchema,
  type MyStudent,
  MyStudentSchema,
  NamedSchema,
  type Teaching,
  TeachingSchema,
} from '@registro/contracts';
import { useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { z } from 'zod';
import { ApiRequestError, api, download, messageOf, type RequestOptions } from '@/lib/api';
import { pickerPath, signInPath } from '@/lib/return-to';
import { type Abilities, abilitiesOf, type Capability } from '@/lib/roles';
import { savedSchoolId } from '@/lib/school';
import { Loading } from './ui';

type Named = z.infer<typeof NamedSchema>;

/** Names the staff pages need everywhere: loaded once per session. */
export interface Directory {
  classes: ClassGroup[];
  subjects: Named[];
  members: Member[];
  teachings: Teaching[];
}

export interface Session {
  me: MeResponse;
  schoolId: string;
  school: MeSchool;
  can: Abilities;
  /** `api()` bound to the chosen school. */
  call: <T = unknown>(path: string, options?: Omit<RequestOptions<T>, 'schoolId'>) => Promise<T>;
  /** Saves a file the API serves (attachments, CSV) in the chosen school. */
  download: (path: string, filename: string) => Promise<void>;
  directory: Directory | null;
  /** Classes the person works in: all for the office, their own for a teacher. */
  myClasses: ClassGroup[];
  /** Children (guardian) or themselves (student). */
  myStudents: MyStudent[];
  reload: () => void;
  subjectName: (id: string) => string;
  personName: (userId: string) => string;
  className: (id: string) => string;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession outside SessionProvider');
  return session;
}

/**
 * Loads who is signed in and the school they act in. Without a session goes to /accedi, without
 * a usable school to the school picker. Roles only shape the interface: the API decides.
 */
export function SessionProvider({ children }: { children: (s: Session) => ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [myStudents, setMyStudents] = useState<MyStudent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    api('/me', { schema: MeResponseSchema })
      .then((loaded) => {
        if (!active) return;
        const saved = savedSchoolId();
        const usable = loaded.schools.find(
          (s) => s.schoolId === saved && s.effectiveRoles.length > 0,
        );
        if (!usable) {
          // The school picker first, then back here (after signing in, `?dopo=` of /accedi).
          router.replace(pickerPath(window.location.pathname + window.location.search));
          return;
        }
        setMe(loaded);
        setSchoolId(usable.schoolId);
      })
      .catch((e: unknown) => {
        if (!active) return;
        if (e instanceof ApiRequestError && e.status === 401)
          router.replace(signInPath(window.location.pathname + window.location.search));
        else setError(messageOf(e));
      });
    return () => {
      active = false;
    };
  }, [router]);

  const school = me?.schools.find((s) => s.schoolId === schoolId) ?? null;
  const [capabilities, setCapabilities] = useState<Capability[] | null>(null);
  // What this session may do, as capabilities: menus follow them, so new roles need no change.
  useEffect(() => {
    if (!schoolId) return;
    let active = true;
    api('/me/permissions', { schoolId, schema: MyPermissionsSchema })
      .then((p) => active && setCapabilities(p.capabilities))
      .catch((e: unknown) => active && setError(messageOf(e)));
    return () => {
      active = false;
    };
  }, [schoolId]);
  const can = useMemo(
    () => abilitiesOf(school?.effectiveRoles ?? [], capabilities ?? undefined),
    [school, capabilities],
  );

  // `version` is the reload trigger.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => {
    if (!schoolId || !school || !capabilities) return;
    let active = true;
    const o = { schoolId };
    const loadStaff = async () => {
      const [classes, subjects, members, teachings] = await Promise.all([
        api('/classes', { ...o, schema: z.array(ClassSchema) }),
        api('/subjects', { ...o, schema: z.array(NamedSchema) }),
        // The office reads every member; a teacher the personnel only (SEC-9): no families'
        // emails and roles in every teacher's browser.
        api(can.office ? '/members' : '/staff-members', { ...o, schema: z.array(MemberSchema) }),
        api('/teachings', { ...o, schema: z.array(TeachingSchema) }),
      ]);
      if (active) setDirectory({ classes, subjects, members, teachings });
    };
    const loadFamily = async () => {
      const students = await api('/me/students', { ...o, schema: z.array(MyStudentSchema) });
      if (active) setMyStudents(students);
    };
    Promise.all([can.staff ? loadStaff() : null, can.family ? loadFamily() : null]).catch(
      (e: unknown) => active && setError(messageOf(e)),
    );
    return () => {
      active = false;
    };
  }, [schoolId, school, capabilities, can.staff, can.office, can.family, version]);

  const call = useCallback(
    <T,>(path: string, options: Omit<RequestOptions<T>, 'schoolId'> = {}) =>
      api<T>(path, { ...options, schoolId }),
    [schoolId],
  );

  const session = useMemo<Session | null>(() => {
    if (!me || !schoolId || !school || !capabilities) return null;
    const myClasses = directory
      ? can.office
        ? directory.classes
        : directory.classes.filter((c) =>
            directory.teachings.some((t) => t.classGroupId === c.id && t.teacherId === me.user.id),
          )
      : [];
    const subjects = new Map(directory?.subjects.map((s) => [s.id, s.name]));
    const people = new Map(directory?.members.map((m) => [m.userId, m.displayName]));
    const classes = new Map(directory?.classes.map((c) => [c.id, c.name]));
    return {
      me,
      schoolId,
      school,
      can,
      call,
      download: (path, filename) => download(path, filename, schoolId),
      directory,
      myClasses: [...myClasses].sort((a, b) => a.name.localeCompare(b.name, 'it')),
      myStudents,
      reload: () => setVersion((v) => v + 1),
      subjectName: (id) => subjects.get(id) ?? 'Materia',
      personName: (id) => people.get(id) ?? 'Docente',
      className: (id) => classes.get(id) ?? 'Classe',
    };
  }, [me, schoolId, school, capabilities, can, call, directory, myStudents]);

  if (error)
    return (
      <main className="main" id="contenuto">
        <h1 className="title">Il registro non si apre</h1>
        <p className="callout red" role="alert">
          {error}
        </p>
        <p>
          <a href="/">Torna alla pagina iniziale</a>
        </p>
      </main>
    );
  if (!session || (can.staff && !directory))
    return (
      // The shape of the shell while the session arrives, so nothing jumps when it does.
      <div className="app">
        <aside className="side skeleton" aria-hidden="true" style={{ marginTop: 0 }}>
          <div className="bone head" style={{ width: '70%' }} />
          {Array.from({ length: 9 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: placeholders with no identity.
            <div key={i} className="bone" style={{ width: `${80 - (i % 3) * 12}%` }} />
          ))}
        </aside>
        <main className="main" id="contenuto">
          <h1 className="sr-only">Apro il registro</h1>
          <Loading text="Apro il registro…" />
        </main>
      </div>
    );
  return <SessionContext.Provider value={session}>{children(session)}</SessionContext.Provider>;
}
