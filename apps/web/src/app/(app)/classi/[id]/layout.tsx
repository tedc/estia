'use client';

import { PersonSimpleRunIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ClassSwitcher } from '@/components/class-switcher';
import { useSession } from '@/components/session';
import { Empty, PageHead } from '@/components/ui';

const TABS = [
  { path: '', label: 'Giornata' },
  { path: '/voti', label: 'Voti' },
  { path: '/agenda', label: 'Agenda e compiti' },
  { path: '/note', label: 'Note e provvedimenti' },
  { path: '/ore', label: 'Ore e PCTO' },
  { path: '/studenti', label: 'Studenti' },
  { path: '/orario', label: 'Orario' },
  { path: '/scrutinio', label: 'Scrutinio' },
  { path: '/libri', label: 'Libri' },
];

/** The class register: one header, the sections as tabs, the emergency list always at hand. */
export default function ClassLayout({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const { directory, personName, subjectName, me } = useSession();
  const cls = directory?.classes.find((c) => c.id === id);
  if (!cls)
    return (
      <>
        <PageHead title="Classe non trovata" />
        <Empty title="Questa classe non è tra le tue.">
          Forse non è più tra le tue classi: scegline una dalla barra a sinistra.
        </Empty>
      </>
    );
  const base = `/classi/${id}`;
  const teachers = (directory?.teachings ?? []).filter((t) => t.classGroupId === id);
  const mine = teachers.filter((t) => t.teacherId === me.user.id);
  const printable = pathname.endsWith('/evacuazione');
  // The tab names the section, then the class: «Voti · 4ª B | Estia» (A11Y-2).
  const section = printable
    ? 'Elenco di evacuazione'
    : (TABS.find((t) => pathname === `${base}${t.path}`)?.label ?? 'Registro di classe');

  return (
    <>
      <header className="no-print" data-title-context={cls.name}>
        <div className="crumbs">
          <Link href="/oggi">Oggi</Link>
          <span aria-hidden="true">/</span>
          <span>Registro di classe</span>
        </div>
        <div className="head">
          <div style={{ minWidth: 0 }}>
            <div className="title-row">
              <h1 className="title" data-title={section}>
                {cls.name}
              </h1>
              <ClassSwitcher classId={id} section={pathname.slice(base.length)} />
            </div>
            <p className="subtitle">
              {mine.length > 0
                ? `Insegni ${[...new Set(mine.map((t) => subjectName(t.subjectId)))].join(', ')}. `
                : ''}
              {teachers.length > 0
                ? `Docenti: ${[...new Set(teachers.map((t) => personName(t.teacherId)))].join(', ')}.`
                : 'Nessun docente assegnato: la segreteria assegna le cattedre.'}
            </p>
          </div>
          <Link
            href={`${base}/evacuazione`}
            className="btn line evac"
            aria-current={printable ? 'page' : undefined}
          >
            <PersonSimpleRunIcon size={16} weight="bold" aria-hidden="true" />
            Elenco di evacuazione
          </Link>
        </div>
        <nav className="subnav" aria-label="Sezioni del registro">
          {TABS.map((t) => {
            const href = `${base}${t.path}`;
            return (
              <Link key={t.path} href={href} aria-current={pathname === href ? 'page' : undefined}>
                {t.label}
              </Link>
            );
          })}
        </nav>
      </header>
      {children}
    </>
  );
}
