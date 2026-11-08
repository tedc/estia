'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  type ClassDaySheet,
  ClassDaySheetSchema,
  CreatedResponseSchema,
  type DaySheetHour,
} from '@registro/contracts';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { DateField } from '@/components/fields';
import { PaperScan } from '@/components/paper-scan';
import { PrintPage, PrintSheet, printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, ordinal, todayIso } from '@/lib/format';
import { stateOf } from './day-sheet-state';

/** The page's main, where a printable sheet goes (`body.printing-sheet .main > .print-sheet`). */
const mainOf = () =>
  typeof document === 'undefined' ? null : document.getElementById('contenuto');

/**
 * The class's sheet of the day (HYB-11): its hours with subject and teacher from the timetable,
 * the topic and signature of each, the students for the roll call; printable on A4. Where the
 * school takes paper, the office records «firmata sul foglio» for an hour (cancelled with a
 * reason) and attaches the scan of the signed sheet.
 */
export function DaySheetBlock({ classId }: { classId: string }) {
  const { call, can, school, subjectName, personName, className } = useSession();
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const [unmarking, setUnmarking] = useState<string | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/classes/${classId}/day-sheet?date=${date}`, { schema: ClassDaySheetSchema }),
    [call, classId, date],
  );

  async function markPaper(sheet: ClassDaySheet, h: DaySheetHour) {
    const ok = await toast.run(
      () =>
        call(`/classes/${classId}/paper-signatures`, {
          method: 'POST',
          body: { date: sheet.date, slot: h.slot, teacherId: h.teacherId, subjectId: h.subjectId },
        }),
      'Ora segnata come firmata sul foglio',
    );
    if (ok) void reload();
  }

  const office = can.office;
  return (
    <Block
      title="Foglio del giorno"
      hint="Ore, docenti e argomenti della classe, da stampare se il registro non si può usare"
      className="wide"
      action={
        <div className="actions no-print">
          <DateField
            className="compact inline-label"
            label="Giorno"
            value={date}
            onChange={(d) => d && setDate(d)}
          />
          <button type="button" className="btn small line" onClick={printSheet} disabled={!data}>
            <PrinterIcon size={16} aria-hidden="true" /> Stampa
          </button>
        </div>
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        error ? null : (
          <Loading rows={3} />
        )
      ) : (
        <>
          {data.hours.length === 0 ? (
            <Empty title="Nessuna ora per questo giorno">
              La classe non ha ore nell’orario né lezioni nel registro: scegli un altro giorno.
            </Empty>
          ) : (
            <Scroll>
              <table className="table">
                <caption className="sr-only">Ore della classe il {formatDate(data.date)}</caption>
                <thead>
                  <tr>
                    <th scope="col">Ora</th>
                    <th scope="col">Materia</th>
                    <th scope="col">Docente</th>
                    <th scope="col">Argomento</th>
                    <th scope="col">Firma</th>
                    {office && data.signatures ? <th scope="col">Foglio</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {data.hours.map((h) => {
                    const state = stateOf(h);
                    return (
                      <tr key={`${h.slot}-${h.teacherId}`}>
                        <th scope="row">{ordinal(h.slot)}</th>
                        <td>{subjectName(h.subjectId)}</td>
                        <td>
                          {personName(h.teacherId)}
                          {h.inTimetable ? null : <small className="label"> (fuori orario)</small>}
                        </td>
                        <td className="label">{h.topic ?? '—'}</td>
                        <td>
                          <span className={`tag ${state.tone}`}>{state.text}</span>
                        </td>
                        {office && data.signatures ? (
                          <td>
                            {h.paperSignature ? (
                              <button
                                type="button"
                                className="btn small ghost"
                                onClick={() => setUnmarking(h.paperSignature?.id ?? null)}
                              >
                                Togli il segno
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn small line"
                                aria-label={`Firmata sul foglio: ${ordinal(h.slot)} ora, ${personName(h.teacherId)}`}
                                onClick={() => void markPaper(data, h)}
                              >
                                Firmata sul foglio
                              </button>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Scroll>
          )}
          {data.signatures ? (
            <>
              <h3 style={{ fontSize: 16, fontWeight: 600, marginTop: 16 }}>Foglio firmato</h3>
              <PaperScan
                ownerKind="class_day_sheet"
                ownerId={data.sheetId}
                canAttach={office}
                open={async () =>
                  (
                    await call(`/classes/${classId}/day-sheet`, {
                      method: 'POST',
                      body: { date: data.date },
                      schema: CreatedResponseSchema,
                    })
                  ).id
                }
                onAttached={() => void reload()}
              />
            </>
          ) : (
            <p className="label" style={{ marginTop: 12 }}>
              La scuola firma le ore solo nel registro: il foglio stampato è un promemoria senza
              colonna per la firma.
            </p>
          )}
          {/* Printed alone (`printSheet`): the sheet must sit right under the page's main. */}
          {mainOf()
            ? createPortal(
                <PrintSheet>
                  <PrintPage
                    school={school.schoolName}
                    title={`Registro di classe, ${className(classId)}`}
                    date={data.date}
                    columns={['Ora', 'Materia', 'Docente', 'Argomento']}
                    signature={data.signatures}
                    rows={data.hours.map((h) => ({
                      key: `${h.slot}-${h.teacherId}`,
                      cells: [
                        ordinal(h.slot),
                        subjectName(h.subjectId),
                        personName(h.teacherId),
                        h.topic ?? '',
                      ],
                      signed: h.progress.where ? stateOf(h).text : null,
                    }))}
                    empty="Nessuna ora nell’orario per questo giorno."
                  />
                  <PrintPage
                    school={school.schoolName}
                    title={`Appello, ${className(classId)}`}
                    date={data.date}
                    columns={['N.', 'Studente']}
                    signatureLabel="Assenze, entrate, uscite"
                    rows={data.students.map((st, i) => ({
                      key: st.studentId,
                      cells: [String(i + 1), `${st.familyName} ${st.givenName}`],
                    }))}
                    empty="Nessuno studente iscritto."
                  />
                </PrintSheet>,
                mainOf() as HTMLElement,
              )
            : null}
        </>
      )}
      {unmarking ? (
        <CancelDialog
          title="Togli «firmata sul foglio»"
          onClose={() => setUnmarking(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/lesson-paper-signatures/${unmarking}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Segno annullato: resta nella storia del registro',
              )
            ) {
              setUnmarking(null);
              void reload();
            }
          }}
        />
      ) : null}
    </Block>
  );
}
