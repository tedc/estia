'use client';

import {
  ClassTimetableSchema,
  EnrollmentSchema,
  PeriodSchema,
  SchoolYearSchema,
  SlotTimeSchema,
  StudentSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { Block, Empty, ErrorNote, Icon, Loading, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { capitalize, formatMinutes, longDate, todayIso } from '@/lib/format';

interface Todo {
  key: string;
  text: string;
  detail: string;
  href: string;
  action: string;
  tone: 'amber' | 'red' | 'accent';
}

/**
 * The office's day: what is missing for the register to work, class by class. Built only from
 * the lists the API already gives; the office dashboard endpoint is a gap (docs/gaps.md).
 */
export default function OfficeTodayPage() {
  const { call, directory, school } = useSession();
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const classes = directory?.classes ?? [];
    const [years, students, slotTimes, perClass] = await Promise.all([
      call('/school-years', { schema: z.array(SchoolYearSchema) }),
      call('/students', { schema: z.array(StudentSchema) }),
      call(`/slot-times?on=${today}`, { schema: z.array(SlotTimeSchema) }),
      Promise.all(
        classes.map(async (c) => {
          const [enrollments, timetable] = await Promise.all([
            call(`/classes/${c.id}/enrollments?date=${today}`, {
              schema: z.array(EnrollmentSchema),
            }),
            call(`/classes/${c.id}/timetable?on=${today}`, { schema: ClassTimetableSchema }),
          ]);
          return { cls: c, enrollments, timetable };
        }),
      ),
    ]);
    const year = years.find((y) => y.startsOn <= today && today <= y.endsOn) ?? null;
    const periods = year
      ? await call(`/school-years/${year.id}/periods`, { schema: z.array(PeriodSchema) })
      : [];
    return { years, year, students, slotTimes, perClass, periods };
  }, [call, directory, today]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data || !directory) return <Loading text="Preparo la giornata della segreteria…" />;

  const enrolled = new Set(data.perClass.flatMap((p) => p.enrollments.map((e) => e.studentId)));
  const notEnrolled = data.students.filter((s) => !enrolled.has(s.id));
  const teachers = directory.members.filter((m) => m.role === 'teacher');
  const withPost = new Set(directory.teachings.map((t) => t.teacherId));
  const idleTeachers = teachers.filter((t) => !withPost.has(t.userId));
  const guardians = directory.members.filter((m) => m.role === 'guardian');
  const noCoordinator = !directory.members.some((m) => m.role === 'class_coordinator');

  const todos: Todo[] = [];
  if (!data.year)
    todos.push({
      key: 'year',
      text: 'Manca l’anno scolastico in corso',
      detail: 'Senza anno non si creano classi né periodi.',
      href: '/segreteria/anno',
      action: 'Crea l’anno',
      tone: 'red',
    });
  else if (data.periods.length === 0)
    todos.push({
      key: 'periods',
      text: 'Mancano i periodi dell’anno',
      detail: 'Trimestre e pentamestre servono per le medie e gli scrutini.',
      href: '/segreteria/anno',
      action: 'Aggiungi i periodi',
      tone: 'amber',
    });
  if (data.slotTimes.length === 0)
    todos.push({
      key: 'bells',
      text: 'Mancano gli orari delle campanelle',
      detail: 'Servono per ritardi e uscite con l’ora e per la lista di evacuazione.',
      href: '/segreteria/orario',
      action: 'Inserisci le campanelle',
      tone: 'amber',
    });
  for (const p of data.perClass) {
    if (p.enrollments.length === 0)
      todos.push({
        key: `e-${p.cls.id}`,
        text: `${p.cls.name}: nessuno studente iscritto`,
        detail: 'Iscrivi gli studenti dalla loro scheda.',
        href: '/segreteria/studenti',
        action: 'Iscrivi',
        tone: 'amber',
      });
    if (!directory.teachings.some((t) => t.classGroupId === p.cls.id))
      todos.push({
        key: `t-${p.cls.id}`,
        text: `${p.cls.name}: nessun docente assegnato`,
        detail: 'Senza cattedre nessuno può firmare il registro.',
        href: '/segreteria/classi',
        action: 'Assegna le cattedre',
        tone: 'red',
      });
    else if (p.timetable.entries.length === 0)
      todos.push({
        key: `o-${p.cls.id}`,
        text: `${p.cls.name}: orario non caricato`,
        detail: 'Il monte ore e la validità dell’anno non si calcolano.',
        href: `/classi/${p.cls.id}/orario`,
        action: 'Carica l’orario',
        tone: 'amber',
      });
  }
  if (notEnrolled.length > 0)
    todos.push({
      key: 'ne',
      text: `${notEnrolled.length} studenti senza classe`,
      detail: notEnrolled
        .slice(0, 4)
        .map((s) => `${s.familyName} ${s.givenName}`)
        .join(', '),
      href: '/segreteria/studenti',
      action: 'Iscrivi',
      tone: 'amber',
    });
  if (idleTeachers.length > 0)
    todos.push({
      key: 'it',
      text: `${idleTeachers.length} docenti senza cattedra`,
      detail: idleTeachers
        .slice(0, 4)
        .map((t) => t.displayName)
        .join(', '),
      href: '/segreteria/classi',
      action: 'Assegna',
      tone: 'accent',
    });
  if (noCoordinator)
    todos.push({
      key: 'co',
      text: 'Nessun coordinatore di classe',
      detail: 'Il coordinatore apre gli scrutini e registra i provvedimenti.',
      href: '/segreteria/persone',
      action: 'Nomina',
      tone: 'accent',
    });

  return (
    <>
      <PageHead
        crumbs={capitalize(longDate(today))}
        title="Segreteria didattica"
        subtitle={`${school.schoolName}${data.year ? `, anno ${data.year.label}` : ''}`}
        aside={
          <div className="stats">
            <Stat label="Studenti iscritti" value={enrolled.size} />
            <Stat label="Classi" value={directory.classes.length} />
            <Stat label="Docenti" value={teachers.length} />
            <Stat label="Genitori" value={guardians.length} />
            <Stat
              label="Da sistemare"
              value={todos.length}
              tone={todos.length ? 'amber' : undefined}
            />
          </div>
        }
      />
      <div className="cols">
        <Block title="Da sistemare" hint="In ordine di importanza" className="wide">
          {todos.length === 0 ? (
            <Empty title="Il registro è pronto.">Ogni classe ha studenti, docenti e orario.</Empty>
          ) : (
            <ul className="plain todo-list">
              {todos.map((t) => (
                <li key={t.key} className="todo">
                  <span className={`kind ${t.tone}`}>
                    <Icon
                      name={t.tone === 'red' ? 'alert' : t.tone === 'accent' ? 'user' : 'calendar'}
                    />
                  </span>
                  <div className="what">
                    {t.text}
                    <small>{t.detail}</small>
                  </div>
                  <Link className="btn small line" href={t.href}>
                    {t.action}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Block>
        <Block title="Classi" hint={`${directory.classes.length} in tutto`}>
          <div className="wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Classe</th>
                  <th scope="col" className="r">
                    Studenti
                  </th>
                  <th scope="col" className="r">
                    Ore
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.perClass.map((p) => (
                  <tr key={p.cls.id}>
                    <th scope="row">
                      <Link href={`/classi/${p.cls.id}`}>{p.cls.name}</Link>
                    </th>
                    <td className="r num">{p.enrollments.length}</td>
                    <td className="r num">
                      {p.timetable.entries.length ? (
                        formatMinutes(p.timetable.weeklyMinutes)
                      ) : (
                        <span className="amber-text">–</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Block>
      </div>
    </>
  );
}
