'use client';

import { ClassSchema, MyStudentSchema, TeachingSchema } from '@registro/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Header } from '@/components/header';
import { Message } from '@/components/message';
import { useSession } from '@/components/use-session';
import { api } from '@/lib/api';

type ClassItem = z.infer<typeof ClassSchema>;
type StudentItem = z.infer<typeof MyStudentSchema>;
const ADMIN = ['principal', 'vice_principal', 'secretary'];
const TEACHING = ['teacher', 'class_coordinator'];

export default function SchoolPage() {
  const { me, schoolId, error } = useSession({ needsSchool: true });
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const roles = me?.schools.find((s) => s.schoolId === schoolId)?.effectiveRoles ?? [];
  const isStaff = roles.some((r) => ADMIN.includes(r) || TEACHING.includes(r));
  const isAdmin = roles.some((r) => ADMIN.includes(r));
  const isFamily = roles.includes('guardian') || roles.includes('student');

  useEffect(() => {
    if (!me || !schoolId) return;
    const load = async () => {
      if (isStaff) {
        const all = await api('/classes', { schoolId, schema: z.array(ClassSchema) });
        if (isAdmin) {
          setClasses(all);
        } else {
          const mine = await api(`/teachings?teacherId=${me.user.id}`, {
            schoolId,
            schema: z.array(TeachingSchema),
          });
          const ids = new Set(mine.map((t) => t.classGroupId));
          setClasses(all.filter((c) => ids.has(c.id)));
        }
      }
      if (isFamily)
        setStudents(await api('/me/students', { schoolId, schema: z.array(MyStudentSchema) }));
    };
    load().catch((e: Error) => setLoadError(e.message));
  }, [me, schoolId, isStaff, isAdmin, isFamily]);

  if (error)
    return (
      <main>
        <Message kind="error" text={error} />
      </main>
    );
  if (!me)
    return (
      <main>
        <p className="muted">Caricamento…</p>
      </main>
    );

  return (
    <>
      <Header me={me} schoolId={schoolId} />
      <main>
        <Message kind="error" text={loadError} />
        {isStaff ? (
          <section aria-labelledby="classes-title">
            <h1 id="classes-title">{isAdmin ? 'Classi della scuola' : 'Le mie classi'}</h1>
            {classes.length === 0 ? <p className="muted">Nessuna classe.</p> : null}
            <div className="hours">
              {classes.map((c) => (
                <Link
                  key={c.id}
                  href={`/classi/${c.id}`}
                  className="hour"
                  style={{ textDecoration: 'none' }}
                >
                  <span className="pen" style={{ fontSize: '2.2rem' }}>
                    {c.name}
                  </span>
                  <span className="muted">Apri il registro</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
        {isFamily ? (
          <section aria-labelledby="students-title">
            <h1 id="students-title">
              {roles.includes('guardian') ? 'I tuoi figli' : 'Il tuo registro'}
            </h1>
            <ul>
              {students.map((s) => (
                <li key={s.id}>
                  <Link href={`/studenti/${s.id}`}>
                    {s.givenName} {s.familyName}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </>
  );
}
