'use client';

import { EnrollmentSchema, PfiTuteeSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { PlanView } from '@/components/plan-view';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { byName, fullName, todayIso } from '@/lib/format';

/**
 * The PFI (progetto formativo individuale, D.Lgs. 61/2017) of the students a teacher tutors: the
 * initial assessment, goals, personalisation and reviews, in versions approved by the class
 * council and shared with the family. The office appoints the tutors.
 */
export default function PfiPage() {
  const { call, can } = useSession();
  const { year } = useCurrentYear();
  const [selected, setSelected] = useState<string | null>(null);
  const [appointing, setAppointing] = useState(false);
  // Who keeps special-category data sees every tutor; a teacher, the students they tutor.
  const everyone = can.has('students.special');
  const { data, error, reload } = useLoad(
    () =>
      year
        ? call(`${everyone ? '/pfi-tutors' : '/me/pfi-tutees'}?schoolYearId=${year.id}`, {
            schema: z.array(PfiTuteeSchema),
          })
        : Promise.resolve([]),
    [call, everyone, year?.id],
  );

  const rows = data ?? [];
  useEffect(() => {
    if (!selected && rows[0]) setSelected(rows[0].studentId);
  }, [selected, rows]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const current = rows.find((r) => r.studentId === selected) ?? null;

  return (
    <>
      <PageHead
        title={can.office && !can.teacher ? 'PFI e tutor' : 'PFI dei miei tutorati'}
        subtitle="Progetto formativo individuale: bilancio iniziale, obiettivi, personalizzazione e revisioni"
        aside={
          can.presidenza ? (
            <button type="button" className="btn" onClick={() => setAppointing(true)}>
              Nomina un tutor
            </button>
          ) : null
        }
      />
      {rows.length === 0 ? (
        <Empty title={can.office ? 'Nessun tutor nominato.' : 'Non sei tutor di nessuno studente.'}>
          {can.office
            ? can.presidenza
              ? 'Nomina il docente tutor di ogni studente con «Nomina un tutor».'
              : 'Il dirigente nomina i docenti tutor tra i docenti della classe.'
            : 'Il dirigente nomina i docenti tutor; i tuoi tutorati compaiono qui.'}
        </Empty>
      ) : (
        <div className="cols">
          <Block title="Studenti" hint={`${rows.length}`}>
            <ul className="plain" style={{ marginTop: 8 }}>
              {rows.map((r) => (
                <li key={r.tutorId}>
                  <button
                    type="button"
                    className="nav-item"
                    aria-current={r.studentId === selected ? 'true' : undefined}
                    onClick={() => setSelected(r.studentId)}
                    style={{
                      width: '100%',
                      border: 0,
                      cursor: 'pointer',
                      textAlign: 'left',
                      background: r.studentId === selected ? 'var(--hover)' : 'transparent',
                    }}
                  >
                    <span>{fullName(r)}</span>
                    <span className="count">{r.className ?? ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Block>
          {current ? (
            <section className="wide" aria-label={`PFI di ${fullName(current)}`}>
              <h2 style={{ fontSize: 17, fontWeight: 600, marginTop: 32 }}>
                Progetto formativo di {current.givenName} {current.familyName}
              </h2>
              <p className="label">
                {current.className ? `${current.className}. ` : ''}Tutor: {current.teacherName}
              </p>
              <PlanView studentId={current.studentId} kinds={['pfi']} />
            </section>
          ) : null}
        </div>
      )}
      {appointing && year ? (
        <AppointDialog
          schoolYearId={year.id}
          onClose={() => setAppointing(false)}
          onDone={() => {
            setAppointing(false);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

function AppointDialog({
  schoolYearId,
  onClose,
  onDone,
}: {
  schoolYearId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call, directory, className, myClasses } = useSession();
  const toast = useToast();
  const today = todayIso();
  // The students of the classes, to choose from: the API says which ones may have a PFI.
  const { data: students } = useLoad(
    async () =>
      (
        await Promise.all(
          myClasses.map((c) =>
            call(`/classes/${c.id}/enrollments?date=${today}`, {
              schema: z.array(EnrollmentSchema),
            }),
          ),
        )
      ).flat(),
    [call, myClasses, today],
  );
  const teachers = (directory?.members ?? []).filter((m) => m.role === 'teacher');
  return (
    <Dialog title="Nomina un tutor PFI" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (
            await toast.run(
              () =>
                call(`/students/${String(f.get('studentId'))}/pfi-tutors`, {
                  method: 'POST',
                  body: { schoolYearId, teacherId: String(f.get('teacherId')) },
                }),
              'Tutor nominato',
            )
          )
            onDone();
        }}
      >
        <label className="field">
          Studente
          <select name="studentId" required>
            {[...(students ?? [])]
              .sort((a, b) => byName(a.student, b.student))
              .map((s) => (
                <option key={s.id} value={s.studentId}>
                  {fullName(s.student)}, {className(s.classGroupId)}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          Docente tutor
          <select name="teacherId" required>
            {teachers.map((t) => (
              <option key={t.userId} value={t.userId}>
                {t.displayName}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Nomina
        </button>
      </form>
    </Dialog>
  );
}
