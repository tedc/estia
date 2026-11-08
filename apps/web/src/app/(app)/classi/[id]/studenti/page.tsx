'use client';

import {
  type AttendanceEvent,
  EnrollmentSchema,
  ExemptionSchema,
  PlanMeasuresSchema,
  ReligionChoiceSchema,
  StandingPermissionSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { JustificationFormSheet, PaperJustificationsDialog } from '@/components/justifications';
import { printSheet } from '@/components/print-sheet';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Avatar, Block, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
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

/**
 * The students of the class with what a teacher must know: religion, exemptions, permits, plans;
 * and the booklet (HYB-4): justifications brought on paper, and the form to print.
 */
export default function ClassStudentsPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, can, directory, school, className } = useSession();
  const [booklet, setBooklet] = useState<{ id: string; name: string } | null>(null);
  const [printing, setPrinting] = useState<{ name: string; events: AttendanceEvent[] } | null>(
    null,
  );
  useEffect(() => {
    if (printing) printSheet();
  }, [printing]);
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
    <>
      <Block
        title={`${rows.length} studenti`}
        hint="Le misure dei PEI e PDP le vedono solo i docenti della classe"
      >
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Studente</th>
                <th scope="col">Nato il</th>
                <th scope="col">Religione</th>
                <th scope="col">Esoneri e permessi</th>
                <th scope="col">Piani</th>
                <th scope="col">Giustificazioni</th>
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
                        <SelectField
                          className="compact"
                          hideLabel
                          label={`Scelta sulla religione di ${s.familyName} ${s.givenName}`}
                          value={choice?.choice ?? ''}
                          onChange={(v) => void setReligion(s.id, v, choice?.id ?? null)}
                          options={[
                            { value: '', label: 'Non indicata', disabled: true },
                            ...Object.entries(RELIGION_LABELS).map(([k, v]) => ({
                              value: k,
                              label: v,
                            })),
                          ]}
                        />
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
                    <td>
                      <button
                        type="button"
                        className="btn small line"
                        aria-label={`Libretto di ${s.familyName} ${s.givenName}`}
                        onClick={() =>
                          setBooklet({ id: s.id, name: `${s.givenName} ${s.familyName}` })
                        }
                      >
                        Libretto
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Scroll>
      </Block>
      {booklet ? (
        <PaperJustificationsDialog
          studentId={booklet.id}
          studentName={booklet.name}
          onClose={() => setBooklet(null)}
          onPrint={(events) => setPrinting({ name: booklet.name, events })}
        />
      ) : null}
      {printing ? (
        <JustificationFormSheet
          school={school.schoolName}
          student={printing.name}
          className={className(classId)}
          events={printing.events}
        />
      ) : null}
    </>
  );
}
