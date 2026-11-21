'use client';

import {
  ClassTimetableSchema,
  SlotTimeSchema,
  type TimetableEntryResponse,
} from '@registro/contracts';
import { useParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { TimetableGrid } from '@/components/timetable-grid';
import { useToast } from '@/components/toast';
import { Block, Dialog, ErrorNote, Loading, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatMinutes, ordinal, todayIso, WEEKDAYS } from '@/lib/format';
import { bellSchedule } from '@/lib/slots';

/** The weekly timetable of the class; the office edits it in place. */
export default function ClassTimetablePage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, can, directory, personName, subjectName } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [adding, setAdding] = useState<{ weekday: number; slot: number } | null>(null);
  const [ending, setEnding] = useState<TimetableEntryResponse | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [timetable, slotTimes] = await Promise.all([
      call(`/classes/${classId}/timetable?on=${today}`, { schema: ClassTimetableSchema }),
      call(`/slot-times?on=${today}`, { schema: z.array(SlotTimeSchema) }),
    ]);
    return { timetable, bells: bellSchedule(slotTimes) };
  }, [call, classId, today]);
  const posts = (directory?.teachings ?? []).filter((t) => t.classGroupId === classId);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!adding) return;
    const teachingId = String(new FormData(e.currentTarget).get('teachingId'));
    const ok = await toast.run(
      () =>
        call('/timetable-entries', {
          method: 'POST',
          body: { teachingId, weekday: adding.weekday, slot: adding.slot, validFrom: today },
        }),
      'Ora aggiunta all’orario',
    );
    if (ok) {
      setAdding(null);
      void reload();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const t = data.timetable;
  return (
    <>
      <Block
        title="Orario settimanale"
        hint={
          can.office
            ? 'Clicca una cella vuota per aggiungere un’ora, un’ora per toglierla da oggi'
            : undefined
        }
        action={
          <div className="stats">
            <Stat label="Ore a settimana" value={formatMinutes(t.weeklyMinutes)} />
            <Stat
              label="Monte ore annuo"
              value={t.annualMinutes ? formatMinutes(t.annualMinutes) : '–'}
            />
          </div>
        }
      >
        <TimetableGrid
          bells={data.bells}
          caption="Orario della classe"
          items={t.entries.map((e) => ({
            key: e.id,
            weekday: e.weekday,
            slot: e.slot,
            content: can.office ? (
              <button
                type="button"
                className="cellbtn"
                style={{ textAlign: 'left', color: 'inherit', width: '100%' }}
                onClick={() => setEnding(e)}
              >
                <strong>{e.subjectName}</strong>
                <br />
                {e.teacherName}
                {/* What the button does, after what it shows (WCAG 2.4.6). */}
                <span className="sr-only">, togli dall’orario da oggi</span>
              </button>
            ) : (
              <>
                <strong>{e.subjectName}</strong>
                <br />
                {e.teacherName}
              </>
            ),
          }))}
          emptyCell={
            can.office
              ? (weekday, slot) => (
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Aggiungi un’ora ${WEEKDAYS[weekday]} alla ${ordinal(slot)} ora`}
                    onClick={() => setAdding({ weekday, slot })}
                  >
                    +
                  </button>
                )
              : undefined
          }
        />
        {t.entries.length === 0 ? (
          <p className="empty">
            L’orario non è ancora caricato.{' '}
            {can.office
              ? 'Aggiungi le ore dalle celle: servono per le ore da firmare e per il monte ore.'
              : 'Lo carica la segreteria.'}
          </p>
        ) : null}
        <p className="label" style={{ marginTop: 8 }}>
          {t.annualMinutesSource === 'timetable'
            ? 'Il monte ore annuo è calcolato dall’orario (33 settimane).'
            : t.annualMinutesSource === 'class'
              ? 'Il monte ore annuo è quello indicato per la classe.'
              : 'Monte ore annuo non disponibile: la validità dell’anno non si può calcolare.'}
        </p>
      </Block>
      {adding ? (
        <Dialog
          title={`${WEEKDAYS[adding.weekday]}, ${ordinal(adding.slot)} ora`}
          onClose={() => setAdding(null)}
        >
          {posts.length === 0 ? (
            <p>Prima assegna le cattedre della classe in «Classi e cattedre».</p>
          ) : (
            <form className="form" onSubmit={add}>
              <SelectField
                label="Cattedra"
                name="teachingId"
                required
                options={posts.map(
                  (p) => [p.id, `${subjectName(p.subjectId)}, ${personName(p.teacherId)}`] as const,
                )}
              />
              <p className="label">Valida da oggi.</p>
              <div className="actions">
                <button type="submit" className="btn accent">
                  Aggiungi
                </button>
              </div>
            </form>
          )}
        </Dialog>
      ) : null}
      {ending ? (
        <Dialog title={`Togli ${ending.subjectName} dall’orario`} onClose={() => setEnding(null)}>
          <p>
            {WEEKDAYS[ending.weekday]}, {ordinal(ending.slot)} ora, {ending.teacherName}. L’ora
            resta nello storico fino a ieri.
          </p>
          <div className="actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn danger"
              onClick={async () => {
                if (
                  await toast.run(
                    () =>
                      call(`/timetable-entries/${ending.id}/end`, {
                        method: 'POST',
                        body: { validTo: today },
                      }),
                    'Ora tolta dall’orario',
                  )
                ) {
                  setEnding(null);
                  void reload();
                }
              }}
            >
              Togli da oggi
            </button>
            <button type="button" className="btn ghost" onClick={() => setEnding(null)}>
              Lascia
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
