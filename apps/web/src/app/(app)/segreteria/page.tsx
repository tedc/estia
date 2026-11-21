'use client';

import {
  ClassTimetableSchema,
  EnrollmentSchema,
  OfficeTodaySchema,
  PeriodSchema,
  SchoolYearSchema,
  SlotTimeSchema,
  StudentSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { Block, Empty, ErrorNote, Icon, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { capitalize, formatDate, formatMinutes, longDate, todayIso } from '@/lib/format';

interface Todo {
  key: string;
  text: string;
  detail: string;
  href: string;
  action: string;
  tone: 'amber' | 'red' | 'accent';
}

/**
 * The office's day: what is missing for the register to work, class by class, and what the API
 * gathers school-wide (`GET /office/today`): unsigned hours of yesterday, late justifications,
 * parents who never signed in, classes without a coordinator.
 */
export default function OfficeTodayPage() {
  const { call, directory, school } = useSession();
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const classes = directory?.classes ?? [];
    const [office, years, students, slotTimes, perClass] = await Promise.all([
      call(`/office/today?date=${today}`, { schema: OfficeTodaySchema }),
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
    return { office, years, year, students, slotTimes, perClass, periods };
  }, [call, directory, today]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data || !directory) return <Loading text="Preparo la giornata della segreteria…" />;

  const enrolled = new Set(data.perClass.flatMap((p) => p.enrollments.map((e) => e.studentId)));
  const notEnrolled = data.students.filter((s) => !enrolled.has(s.id));
  const teachers = directory.members.filter((m) => m.role === 'teacher');
  const withPost = new Set(directory.teachings.map((t) => t.teacherId));
  const idleTeachers = teachers.filter((t) => !withPost.has(t.userId));
  const guardians = directory.members.filter((m) => m.role === 'guardian');
  const office = data.office;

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
  for (const c of office.unsignedYesterday.classes)
    todos.push({
      key: `u-${c.classGroupId}`,
      text: `${c.className}: ${c.expected - c.signed} ore non firmate ieri`,
      detail: `${c.signed} firmate su ${c.expected} in orario.`,
      href: `/classi/${c.classGroupId}`,
      action: 'Apri il registro',
      tone: 'amber',
    });
  if (office.lateJustifications.length > 0)
    todos.push({
      key: 'lj',
      text: `${office.lateJustifications.length} assenze da giustificare da più di 5 giorni`,
      detail: office.lateJustifications
        .slice(0, 4)
        .map((j) => `${j.familyName} ${j.givenName} (${j.days} giorni)`)
        .join(', '),
      href: '/segreteria/studenti',
      action: 'Vedi gli studenti',
      tone: 'amber',
    });
  if (office.guardiansWithoutFirstAccess.length > 0)
    todos.push({
      key: 'fa',
      text: `${office.guardiansWithoutFirstAccess.length} genitori non sono mai entrati`,
      detail: office.guardiansWithoutFirstAccess
        .slice(0, 4)
        .map((g) => g.displayName)
        .join(', '),
      href: '/segreteria/persone',
      action: 'Vedi le persone',
      tone: 'accent',
    });
  if (office.classesWithoutCoordinator.length > 0)
    todos.push({
      key: 'co',
      text:
        office.classesWithoutCoordinator.length === 1
          ? '1 classe senza coordinatore'
          : `${office.classesWithoutCoordinator.length} classi senza coordinatore`,
      detail: office.classesWithoutCoordinator.map((c) => c.className).join(', '),
      href: '/segreteria/classi',
      action: 'Nomina',
      tone: 'accent',
    });
  // DOC-4: the documents still awaited by the open delivery campaigns.
  const awaited = office.awaitedDocuments ?? [];
  if (awaited.length > 0) {
    const total = awaited.reduce((n, c) => n + c.awaited, 0);
    const overdue = awaited.reduce((n, c) => n + c.overdue, 0);
    todos.push({
      key: 'dc',
      text: total === 1 ? '1 documento in attesa' : `${total} documenti in attesa`,
      detail: awaited
        .slice(0, 4)
        .map(
          (c) =>
            `${c.title}: ${c.awaited} entro il ${formatDate(c.deadline)}${c.overdue > 0 ? `, ${c.overdue} in ritardo` : ''}`,
        )
        .join('; '),
      href:
        awaited.length === 1
          ? `/segreteria/consegne/${awaited[0]?.campaignId}`
          : '/segreteria/consegne',
      action: 'Vedi chi manca',
      tone: overdue > 0 ? 'red' : 'amber',
    });
  }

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
          <Scroll>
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
          </Scroll>
        </Block>
      </div>
    </>
  );
}
