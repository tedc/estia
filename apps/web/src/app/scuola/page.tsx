'use client';

import { ClassSchema, MyStudentSchema, TeachingSchema } from '@registro/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { useSession } from '@/components/use-session';
import { api } from '@/lib/api';
import { todayIso } from '@/lib/format';
import { longDate } from '@/lib/grades';

type Item = { href: string; title: string; detail: string };
const ADMIN = ['principal', 'vice_principal', 'secretary'];
const TEACHING = ['teacher', 'class_coordinator'];

export default function SchoolPage() {
  const { me, schoolId, error } = useSession({ needsSchool: true });
  const [items, setItems] = useState<Item[] | null>(null);
  const roles = me?.schools.find((s) => s.schoolId === schoolId)?.effectiveRoles ?? [];
  const isStaff = roles.some((r) => ADMIN.includes(r) || TEACHING.includes(r));
  const isAdmin = roles.some((r) => ADMIN.includes(r));

  useEffect(() => {
    if (!me || !schoolId) return;
    const load = async (): Promise<Item[]> => {
      if (isStaff) {
        const all = await api('/classes', { schoolId, schema: z.array(ClassSchema) });
        if (isAdmin)
          return all.map((c) => ({
            href: `/classi/${c.id}`,
            title: c.name,
            detail: 'Registro di classe',
          }));
        const mine = await api(`/teachings?teacherId=${me.user.id}`, {
          schoolId,
          schema: z.array(TeachingSchema),
        });
        const byClass = new Map(mine.map((t) => [t.classGroupId, t]));
        return all
          .filter((c) => byClass.has(c.id))
          .map((c) => ({ href: `/classi/${c.id}`, title: c.name, detail: 'Registro di classe' }));
      }
      const children = await api('/me/students', { schoolId, schema: z.array(MyStudentSchema) });
      return children.map((s) => ({
        href: `/studenti/${s.id}`,
        title: `${s.givenName} ${s.familyName}`,
        detail: 'Voti, assenze e note',
      }));
    };
    load()
      .then(setItems)
      .catch(() => setItems([]));
  }, [me, schoolId, isStaff, isAdmin]);

  if (error)
    return (
      <main className="page">
        <p className="message error">{error}</p>
      </main>
    );
  if (!me)
    return (
      <main className="page">
        <p className="muted">Caricamento…</p>
      </main>
    );

  return (
    <AppShell me={me} schoolId={schoolId}>
      <main>
        <h1 className="title">Buongiorno, {me.user.displayName.split(' ')[0]}</h1>
        <p className="muted" style={{ marginTop: 8, textTransform: 'capitalize' }}>
          {longDate(todayIso())}
        </p>
        <section className="block" aria-labelledby="list-title">
          <div className="block-head">
            <h2 id="list-title">
              {isStaff
                ? 'Le tue classi'
                : roles.includes('guardian')
                  ? 'I tuoi figli'
                  : 'Il tuo registro'}
            </h2>
          </div>
          {items === null ? (
            <p className="muted" style={{ marginTop: 12 }}>
              Caricamento…
            </p>
          ) : null}
          {items?.length === 0 ? (
            <p className="muted" style={{ marginTop: 12 }}>
              Ancora niente qui: la segreteria non ti ha assegnato classi o studenti.
            </p>
          ) : null}
          <div className="list">
            {items?.map((item) => (
              <Link key={item.href} href={item.href}>
                <span className="big">{item.title}</span>
                <span className="muted">{item.detail}</span>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </AppShell>
  );
}
