'use client';

import {
  EnrollmentSchema,
  StudentAthleteRowSchema,
  StudentAthleteSettingsViewSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { PlanView } from '@/components/plan-view';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { byName, fullName, PFP_STATUS_LABELS, todayIso } from '@/lib/format';

const STATUS_TAG: Record<string, string> = {
  none: 'amber',
  draft: 'amber',
  approved: 'accent',
  signed: 'green',
};

/**
 * Student-athletes of high level (DM 279/2018) and their PFP: the presidenza recognises the
 * student for the year with the school tutor and the external sport tutor (name and club, no
 * access to the register); the class council writes and approves the PFP, the family signs it.
 * The school tutor sees their own students, the office every one.
 */
export default function StudentAthletesPage() {
  const { call, can } = useSession();
  const toast = useToast();
  const { year } = useCurrentYear();
  const [selected, setSelected] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const everyone = can.office;
  const { data, error, reload } = useLoad(
    () =>
      year
        ? call(
            `${everyone ? '/student-athletes' : '/me/student-athletes'}?schoolYearId=${year.id}`,
            {
              schema: z.array(StudentAthleteRowSchema),
            },
          )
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
        title="Studenti-atleti"
        subtitle="Progetto formativo personalizzato: tutor, impegni sportivi, assenze per gare, verifiche programmate"
        aside={
          can.presidenza ? (
            <button type="button" className="btn" onClick={() => setRecording(true)}>
              Riconosci uno studente-atleta
            </button>
          ) : null
        }
      />
      {rows.length === 0 ? (
        <Empty
          title={
            can.office
              ? 'Nessuno studente-atleta riconosciuto quest’anno.'
              : 'Non sei tutor scolastico di nessuno studente-atleta.'
          }
        >
          {can.presidenza
            ? 'Riconosci lo studente con «Riconosci uno studente-atleta»: poi il consiglio di classe scrive il PFP.'
            : 'Il dirigente riconosce gli studenti-atleti e ne nomina il tutor scolastico; i tuoi compaiono qui.'}
        </Empty>
      ) : (
        <div className="cols">
          <Block title="Studenti" hint={`${rows.length}`}>
            <ul className="plain" style={{ marginTop: 8 }}>
              {rows.map((r) => (
                <li key={r.athleteId}>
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
                    <span>
                      {fullName(r)}
                      <small style={{ display: 'block' }}>
                        {r.discipline}. {PFP_STATUS_LABELS[r.pfpStatus] ?? r.pfpStatus}
                      </small>
                    </span>
                    <span className="count">{r.className ?? ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Block>
          {current ? (
            <section className="wide" aria-label={`PFP di ${fullName(current)}`}>
              <h2 style={{ fontSize: 17, fontWeight: 600, marginTop: 32 }}>
                Progetto formativo personalizzato di {current.givenName} {current.familyName}
              </h2>
              <p className="label">
                {current.className ? `${current.className}. ` : ''}
                {current.discipline}, {current.level}.{' '}
                <span className={`tag ${STATUS_TAG[current.pfpStatus] ?? 'ink'}`}>
                  {PFP_STATUS_LABELS[current.pfpStatus] ?? current.pfpStatus}
                </span>
              </p>
              <dl className="label" style={{ marginTop: 8 }}>
                <div>
                  <dt style={{ display: 'inline' }}>Tutor scolastico: </dt>
                  <dd style={{ display: 'inline', margin: 0 }}>{current.schoolTutorName}</dd>
                </div>
                <div>
                  <dt style={{ display: 'inline' }}>Tutor sportivo esterno: </dt>
                  <dd style={{ display: 'inline', margin: 0 }}>
                    {current.sportTutorName}, {current.sportClub} (senza accesso al registro)
                  </dd>
                </div>
              </dl>
              {can.presidenza ? (
                <button
                  type="button"
                  className="btn small ghost"
                  style={{ marginTop: 8 }}
                  onClick={() => setCancelling(current.athleteId)}
                >
                  Annulla il riconoscimento
                </button>
              ) : null}
              <PlanView studentId={current.studentId} kinds={['pfp']} />
            </section>
          ) : null}
        </div>
      )}
      {recording && year ? (
        <RecordDialog
          schoolYearId={year.id}
          onClose={() => setRecording(false)}
          onDone={() => {
            setRecording(false);
            void reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla il riconoscimento"
          hint="Il PFP già scritto resta; per un nuovo tutor si registra un nuovo riconoscimento."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/student-athletes/${cancelling}/cancel`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Riconoscimento annullato',
            );
            if (ok) {
              setCancelling(null);
              setSelected(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

function RecordDialog({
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
  const { data: settings } = useLoad(
    () => call('/school/student-athlete-settings', { schema: StudentAthleteSettingsViewSchema }),
    [call],
  );
  const teachers = (directory?.members ?? []).filter((m) => m.role === 'teacher');
  return (
    <Dialog title="Riconosci uno studente-atleta" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const text = (name: string) => String(f.get(name) ?? '').trim();
          if (
            await toast.run(
              () =>
                call(`/students/${text('studentId')}/student-athletes`, {
                  method: 'POST',
                  body: {
                    schoolYearId,
                    discipline: text('discipline'),
                    level: text('level'),
                    federation: text('federation') || null,
                    schoolTutorId: text('schoolTutorId'),
                    sportTutorName: text('sportTutorName'),
                    sportClub: text('sportClub'),
                  },
                }),
              'Studente-atleta riconosciuto',
            )
          )
            onDone();
        }}
      >
        <SelectField
          label="Studente"
          name="studentId"
          required
          options={[...(students ?? [])]
            .sort((a, b) => byName(a.student, b.student))
            .map(
              (s) => [s.studentId, `${fullName(s.student)}, ${className(s.classGroupId)}`] as const,
            )}
        />
        <label className="field">
          Disciplina sportiva
          <input name="discipline" required maxLength={120} />
        </label>
        <SelectField
          label="Livello sportivo"
          name="level"
          required
          hint="I livelli li sceglie la scuola, dalla nota del Ministero (Parametri della scuola)"
          options={(settings?.sportLevels ?? []).map((l) => [l, l] as const)}
        />
        <label className="field">
          Federazione o ente (facoltativo)
          <input name="federation" maxLength={160} />
        </label>
        <SelectField
          label="Tutor scolastico (docente della classe)"
          name="schoolTutorId"
          required
          options={teachers.map((t) => [t.userId, t.displayName] as const)}
        />
        <div className="form-row">
          <label className="field">
            Tutor sportivo esterno
            <input name="sportTutorName" required maxLength={120} />
          </label>
          <label className="field">
            Società sportiva
            <input name="sportClub" required maxLength={160} />
          </label>
        </div>
        <p className="label">
          Del tutor sportivo si tengono solo nome e società: non ha accesso al registro.
        </p>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Riconosci
        </button>
      </form>
    </Dialog>
  );
}
