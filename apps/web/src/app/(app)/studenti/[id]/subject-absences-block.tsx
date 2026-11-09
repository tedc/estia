'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  PeriodSchema,
  type StudentSubjectAbsence,
  StudentSubjectAbsencesSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { PrintPage, PrintSheet, printSheet } from '@/components/print-sheet';
import { useSession } from '@/components/session';
import { Block, Empty, ErrorNote, Loading, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { ATTENDANCE_LABELS, formatDate, formatMinutes, hours, ordinal } from '@/lib/format';

const percent = (share: number | null) =>
  share === null ? '–' : `${Math.round(share * 1000) / 10}`.replace('.', ',') + '%';

/**
 * «Nelle mie ore» (REG-9): at a glance, how many hours of the teacher's subject the student
 * missed, the share of the lessons held and the list of the lessons missed, printable. With more
 * subjects in the class, the teacher picks one; the coordinator, the presidenza and the office see
 * the table of every subject.
 */
export function SubjectAbsencesBlock({
  studentId,
  studentName,
  classLabel,
}: {
  studentId: string;
  studentName: string;
  classLabel: string;
}) {
  const { call, school } = useSession();
  const { year } = useCurrentYear();
  const [periodId, setPeriodId] = useState('year');
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const periods = useLoad(
    async () =>
      year ? call(`/school-years/${year.id}/periods`, { schema: z.array(PeriodSchema) }) : [],
    [call, year?.id],
  );
  const { data, error, reload } = useLoad(
    () =>
      call(
        `/students/${studentId}/subject-absences${periodId === 'year' ? '' : `?periodId=${periodId}`}`,
        { schema: StudentSubjectAbsencesSchema },
      ),
    [call, studentId, periodId],
  );
  useEffect(() => {
    if (!printing) return;
    printSheet();
    setPrinting(false);
  }, [printing]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={2} />;
  const mine = data.subjects.filter((s) => s.mine);
  const shown: StudentSubjectAbsence | undefined =
    data.subjects.find((s) => s.subjectId === subjectId) ?? mine[0] ?? data.subjects[0];
  const periodName =
    periodId === 'year'
      ? 'Anno scolastico'
      : (periods.data?.find((p) => p.id === periodId)?.name ?? '');

  return (
    <Block
      title={mine.length > 0 ? 'Nelle mie ore' : 'Assenze per materia'}
      hint={`Lezioni perse dal ${formatDate(data.from)} al ${formatDate(data.to)}`}
      action={
        shown && shown.lessons.length > 0 ? (
          <button type="button" className="btn small line" onClick={() => setPrinting(true)}>
            <PrinterIcon size={16} aria-hidden="true" /> Stampa l’elenco
          </button>
        ) : undefined
      }
    >
      <div className="actions" style={{ marginTop: 8 }}>
        <SelectField
          label="Periodo"
          className="compact inline-label"
          value={periodId}
          onChange={setPeriodId}
          options={[
            ['year', 'Tutto l’anno'] as const,
            ...(periods.data ?? []).map((p) => [p.id, p.name] as const),
          ]}
        />
        {data.subjects.length > 1 && shown ? (
          <SelectField
            label="Materia"
            className="compact inline-label"
            value={shown.subjectId}
            onChange={setSubjectId}
            options={(data.allSubjects ? data.subjects : mine).map(
              (s) => [s.subjectId, s.subjectName] as const,
            )}
          />
        ) : null}
      </div>
      {!shown ? (
        <Empty title="Nessuna lezione della tua materia in questo periodo.">
          Le ore contano dalle lezioni firmate nel registro della classe.
        </Empty>
      ) : (
        <>
          <div className="stats" style={{ marginTop: 12 }}>
            <Stat
              label={`Ore perse di ${shown.subjectName}`}
              value={hours(shown.missedMinutes)}
              of={hours(shown.heldMinutes)}
              tone={shown.missedMinutes > 0 ? 'amber' : undefined}
            />
            <Stat label="Lezioni perse" value={shown.missedLessons} of={shown.heldLessons} />
            <Stat label="Quota" value={percent(shown.share)} />
          </div>
          {shown.lessons.length === 0 ? (
            <Empty title="Nessuna lezione persa in questo periodo." />
          ) : (
            <Scroll>
              <table className="table">
                <caption className="sr-only">Lezioni di {shown.subjectName} perse</caption>
                <thead>
                  <tr>
                    <th scope="col">Giorno</th>
                    <th scope="col">Ora</th>
                    <th scope="col">Perso</th>
                    <th scope="col">Motivo</th>
                    <th scope="col">Stato</th>
                  </tr>
                </thead>
                <tbody>
                  {[...shown.lessons].reverse().map((l) => (
                    <tr key={l.lessonId}>
                      <th scope="row">{formatDate(l.date)}</th>
                      <td>{ordinal(l.slot)}</td>
                      <td className="num">
                        {l.missedMinutes >= l.durationMinutes
                          ? 'Tutta l’ora'
                          : formatMinutes(l.missedMinutes)}
                      </td>
                      <td>{ATTENDANCE_LABELS[l.reason] ?? l.reason}</td>
                      <td>
                        {!l.requiresJustification ? (
                          <span className="tag">Con permesso</span>
                        ) : l.justified ? (
                          <span className="tag green">Giustificata</span>
                        ) : (
                          <span className="tag amber">Da giustificare</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
        </>
      )}
      {data.allSubjects && data.subjects.length > 0 ? (
        <Scroll>
          <table className="table" style={{ marginTop: 16 }}>
            <caption className="sr-only">Assenze per materia</caption>
            <thead>
              <tr>
                <th scope="col">Materia</th>
                <th scope="col" className="r">
                  Ore perse
                </th>
                <th scope="col" className="r">
                  Lezioni perse
                </th>
                <th scope="col" className="r">
                  Quota
                </th>
              </tr>
            </thead>
            <tbody>
              {data.subjects.map((s) => (
                <tr key={s.subjectId}>
                  <th scope="row">{s.subjectName}</th>
                  <td className="r num">
                    {hours(s.missedMinutes)} su {hours(s.heldMinutes)}
                  </td>
                  <td className="r num">
                    {s.missedLessons} su {s.heldLessons}
                  </td>
                  <td className="r num">{percent(s.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      ) : null}
      {shown ? (
        <PrintSheet>
          <PrintPage
            school={school.schoolName}
            title={`Lezioni di ${shown.subjectName} perse da ${studentName}`}
            subtitle={`${classLabel} · ${periodName}, dal ${formatDate(data.from)} al ${formatDate(data.to)} · ${hours(shown.missedMinutes)} su ${hours(shown.heldMinutes)} (${percent(shown.share)})`}
            columns={['Giorno', 'Ora', 'Perso', 'Motivo', 'Giustificata']}
            signature={false}
            empty="Nessuna lezione persa."
            rows={shown.lessons.map((l) => ({
              key: l.lessonId,
              cells: [
                formatDate(l.date),
                ordinal(l.slot),
                l.missedMinutes >= l.durationMinutes
                  ? 'Tutta l’ora'
                  : formatMinutes(l.missedMinutes),
                ATTENDANCE_LABELS[l.reason] ?? l.reason,
                !l.requiresJustification ? 'Con permesso' : l.justified ? 'Sì' : 'No',
              ],
            }))}
          />
        </PrintSheet>
      ) : null}
    </Block>
  );
}
