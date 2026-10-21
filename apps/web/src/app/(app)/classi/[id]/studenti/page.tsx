'use client';

import {
  EnrollmentSchema,
  ExemptionSchema,
  PlanMeasuresSchema,
  ReligionChoiceSchema,
  StandingPermissionSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Avatar, Block, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  byName,
  EXEMPTION_LABELS,
  formatDate,
  PERMISSION_LABELS,
  PLAN_LABELS,
  RELIGION_LABELS,
  todayIso,
  WEEKDAYS_SHORT,
} from '@/lib/format';

/** The students of the class with what a teacher must know: religion, exemptions, permits, plans. */
export default function ClassStudentsPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, can, directory } = useSession();
  const toast = useToast();
  const today = todayIso();
  const schoolYearId = directory?.classes.find((c) => c.id === classId)?.schoolYearId ?? '';

  const { data, error, reload } = useLoad(async () => {
    const [enrollments, religion] = await Promise.all([
      call(`/classes/${classId}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
      call(`/classes/${classId}/religion-choices`, { schema: z.array(ReligionChoiceSchema) }).catch(
        () => [],
      ),
    ]);
    const per = await Promise.all(
      enrollments.map(async (e) => {
        const [exemptions, permissions, plans] = await Promise.all([
          call(`/students/${e.studentId}/exemptions`, { schema: z.array(ExemptionSchema) }).catch(
            () => [],
          ),
          call(`/students/${e.studentId}/standing-permissions`, {
            schema: z.array(StandingPermissionSchema),
          }).catch(() => []),
          call(`/students/${e.studentId}/plan-measures`, { schema: PlanMeasuresSchema }).catch(
            () => null,
          ),
        ]);
        return { studentId: e.studentId, exemptions, permissions, plans };
      }),
    );
    return { enrollments, religion, per };
  }, [call, classId, today]);

  async function setReligion(studentId: string, choice: string, previous: string | null) {
    const ok = await toast.run(async () => {
      if (previous)
        await call(`/religion-choices/${previous}/cancel`, {
          method: 'POST',
          body: { reason: 'Nuova scelta della famiglia' },
        });
      await call('/religion-choices', {
        method: 'POST',
        body: { studentId, schoolYearId, choice },
      });
    }, 'Scelta registrata');
    if (ok) void reload();
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const rows = data.enrollments
    .map((e) => ({ ...e.student, id: e.studentId, startsOn: e.startsOn }))
    .sort(byName);
  if (rows.length === 0)
    return (
      <Empty title="Nessuno studente iscritto.">
        La segreteria iscrive gli studenti in «Studenti».
      </Empty>
    );

  return (
    <Block
      title={`${rows.length} studenti`}
      hint="Le misure dei PEI e PDP le vedono solo i docenti della classe"
    >
      <div className="wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Studente</th>
              <th scope="col">Nato il</th>
              <th scope="col">Religione</th>
              <th scope="col">Esoneri e permessi</th>
              <th scope="col">Piani</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const extra = data.per.find((p) => p.studentId === s.id);
              const choice =
                data.religion.find((r) => r.studentId === s.id && !r.cancellation) ?? null;
              return (
                <tr key={s.id}>
                  <th scope="row">
                    <div className="who">
                      <Avatar givenName={s.givenName} familyName={s.familyName} />
                      <Link href={`/studenti/${s.id}`} style={{ color: 'inherit' }}>
                        {s.familyName} {s.givenName}
                      </Link>
                    </div>
                  </th>
                  <td className="num">{formatDate(s.birthDate)}</td>
                  <td>
                    {can.office ? (
                      <select
                        className="input small"
                        style={{ width: 'auto' }}
                        aria-label={`Scelta sulla religione di ${s.familyName} ${s.givenName}`}
                        value={choice?.choice ?? ''}
                        onChange={(e) => void setReligion(s.id, e.target.value, choice?.id ?? null)}
                      >
                        <option value="" disabled>
                          Non indicata
                        </option>
                        {Object.entries(RELIGION_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="label">
                        {choice ? RELIGION_LABELS[choice.choice] : 'Non indicata'}
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="tags">
                      {extra?.exemptions
                        .filter((x) => !x.cancellation && x.endsOn >= today)
                        .map((x) => (
                          <span key={x.id} className="tag">
                            {EXEMPTION_LABELS[x.kind]}
                          </span>
                        ))}
                      {extra?.permissions
                        .filter((p) => !p.cancellation && p.endsOn >= today)
                        .map((p) => (
                          <span key={p.id} className="tag amber">
                            {PERMISSION_LABELS[p.kind]} alle {p.clockTime},{' '}
                            {p.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(' ')}
                          </span>
                        ))}
                    </div>
                  </td>
                  <td>
                    {extra?.plans?.plans.length ? (
                      <Link href={`/studenti/${s.id}/piano`} className="tag accent">
                        {extra.plans.plans.map((p) => PLAN_LABELS[p.kind]).join(', ')}
                      </Link>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Block>
  );
}
