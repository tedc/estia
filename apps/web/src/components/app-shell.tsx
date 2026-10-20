'use client';

import { ClassSchema, type MeResponse, MyStudentSchema, TeachingSchema } from '@registro/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { z } from 'zod';
import { api } from '@/lib/api';
import { clearSchoolId } from '@/lib/school';

const ADMIN = ['principal', 'vice_principal', 'secretary'];
const STAFF = [...ADMIN, 'teacher', 'class_coordinator'];
const METHOD = { password: 'password', spid: 'SPID', cie: 'CIE' } as const;
type NavItem = { href: string; label: string };

/** Sidebar with the person's classes or children, page on the right. */
export function AppShell({
  me,
  schoolId,
  children,
}: {
  me: MeResponse;
  schoolId: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const school = me.schools.find((s) => s.schoolId === schoolId);
  // A string, not the array: a new array on every render would re-run the effect forever.
  const rolesKey = (school?.effectiveRoles ?? []).join(',');
  const [classes, setClasses] = useState<NavItem[]>([]);
  const [children_, setChildren] = useState<NavItem[]>([]);

  useEffect(() => {
    if (!schoolId) return;
    const roles = rolesKey.split(',');
    const load = async () => {
      if (roles.some((r) => STAFF.includes(r))) {
        const all = await api('/classes', { schoolId, schema: z.array(ClassSchema) });
        let visible = all;
        if (!roles.some((r) => ADMIN.includes(r))) {
          const mine = await api(`/teachings?teacherId=${me.user.id}`, {
            schoolId,
            schema: z.array(TeachingSchema),
          });
          const ids = new Set(mine.map((t) => t.classGroupId));
          visible = all.filter((c) => ids.has(c.id));
        }
        setClasses(visible.map((c) => ({ href: `/classi/${c.id}`, label: c.name })));
      }
      if (roles.includes('guardian') || roles.includes('student')) {
        const mine = await api('/me/students', { schoolId, schema: z.array(MyStudentSchema) });
        setChildren(
          mine.map((s) => ({ href: `/studenti/${s.id}`, label: `${s.givenName} ${s.familyName}` })),
        );
      }
    };
    load().catch(() => undefined);
  }, [schoolId, me.user.id, rolesKey]);

  async function signOut() {
    await api('/api/auth/sign-out', { method: 'POST', body: {} }).catch(() => undefined);
    clearSchoolId();
    router.replace('/accedi');
  }

  const section = (title: string, items: NavItem[]) =>
    items.length > 0 ? (
      <nav aria-label={title}>
        <h2>{title}</h2>
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? 'page' : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    ) : null;

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href="/scuola" className="school" style={{ textDecoration: 'none' }}>
          Registro
          {school ? <span>{school.schoolName}</span> : null}
        </Link>
        {section('Classi', classes)}
        {section(rolesKey.includes('guardian') ? 'Figli' : 'Il mio registro', children_)}
        <div className="me">
          <span>
            {me.user.displayName}, con {METHOD[me.signInMethod]}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            {me.schools.length > 1 ? (
              <Link href="/" className="muted">
                Cambia scuola
              </Link>
            ) : null}
            <button type="button" className="ghost" onClick={signOut}>
              Esci
            </button>
          </div>
        </div>
      </aside>
      <div className="page">{children}</div>
    </div>
  );
}
