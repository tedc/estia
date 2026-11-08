'use client';

import { CalendarPlusIcon, UsersThreeIcon } from '@phosphor-icons/react';
import { MeetingDaySchema, MeetingSettingsSchema } from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import {
  BookForFamilyDialog,
  DayMeetingsBlock,
  FamilyActSettingsBlock,
} from '@/components/family-acts';
import { Checkbox, DateField, TimeField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { addDays, capitalize, longDate, todayIso } from '@/lib/format';

/**
 * Colloqui generali (MEE-2): the presidenza or the office open an afternoon with every teacher
 * of some classes; the presidenza chooses how many blocks with the same teacher a family may
 * book for each child.
 */
export default function MeetingDaysPage() {
  const { call, can, directory, className } = useSession();
  const toast = useToast();
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [days, settings] = await Promise.all([
      call(`/meeting-days?from=${today}&to=${addDays(today, 180)}`, {
        schema: z.array(MeetingDaySchema),
      }),
      call('/school/meeting-settings', { schema: MeetingSettingsSchema }),
    ]);
    return { days, settings };
  }, [call, today]);
  const [allClasses, setAllClasses] = useState(true);
  const [booking, setBooking] = useState(false);
  const [dayKey, setDayKey] = useState(0);

  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const classGroupIds = f.getAll('classGroupIds').map(String);
    const body = {
      date: String(f.get('date')),
      from: String(f.get('from')),
      to: String(f.get('to')),
      blockMinutes: Number(f.get('blockMinutes')),
      location: String(f.get('location') ?? '').trim(),
      // The number is the school's choice: only the presidenza gives an afternoon another one.
      ...(can.presidenza ? { blocksPerTeacher: Number(f.get('blocksPerTeacher')) } : {}),
      ...(allClasses ? {} : { classGroupIds }),
    };
    const ok = await toast.run(
      () => call('/meeting-days', { method: 'POST', body }),
      'Pomeriggio dei colloqui pubblicato',
    );
    if (ok) void reload();
  }

  async function saveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await toast.run(
      () =>
        call('/school/meeting-settings', {
          method: 'POST',
          body: { meetingDayBlocksPerTeacher: Number(f.get('meetingDayBlocksPerTeacher')) },
        }),
      'Scelta salvata',
    );
    if (ok) void reload();
  }

  const days = data?.days ?? [];
  const blocks = (n: number) => (n === 1 ? 'un colloquio' : `${n} colloqui`);

  return (
    <>
      <PageHead
        title="Colloqui generali"
        subtitle="Un pomeriggio con tutti i docenti delle classi scelte: le famiglie prenotano dal loro registro."
        aside={
          data ? (
            <div className="actions">
              <div className="stats">
                <Stat label="Pomeriggi" value={days.length} />
                <Stat label="Prenotati" value={days.reduce((n, d) => n + d.booked, 0)} />
              </div>
              <button type="button" className="btn small line" onClick={() => setBooking(true)}>
                Prenota per una famiglia
              </button>
            </div>
          ) : null
        }
      />
      <div className="cols">
        <div className="wide">
          {error ? <ErrorNote error={error} retry={reload} /> : null}
          <DayMeetingsBlock key={dayKey} allTeachers />
          {!data ? (
            <Loading />
          ) : days.length === 0 ? (
            <Empty title="Nessun pomeriggio di colloqui generali nei prossimi sei mesi.">
              Pubblicane uno con il modulo qui accanto: ogni docente delle classi scelte riceve gli
              stessi orari.
            </Empty>
          ) : (
            <Block title="Pomeriggi in programma">
              <ul className="plain todo-list">
                {days.map((d) => (
                  <li key={d.id} className="todo">
                    <UsersThreeIcon size={20} aria-hidden="true" />
                    <div className="what">
                      <strong>
                        {capitalize(longDate(d.date))}, {d.from}–{d.to}
                      </strong>
                      <small>
                        {d.teachers} docenti, blocchi di {d.blockMinutes} minuti
                        {d.location ? `, ${d.location}` : ''};{' '}
                        {d.classGroupIds
                          ? d.classGroupIds.map((id) => className(id)).join(', ')
                          : 'tutte le classi'}
                        . Per ogni figlio al più {blocks(d.blocksPerTeacher)} con lo stesso docente.
                      </small>
                    </div>
                    <span className="tag">
                      {d.booked} / {d.slots} prenotati
                    </span>
                  </li>
                ))}
              </ul>
            </Block>
          )}
        </div>
        <div>
          <Block title="Nuovo pomeriggio">
            {!data ? (
              <Loading rows={4} />
            ) : (
              <form className="form" style={{ marginTop: 12 }} onSubmit={publish}>
                <DateField
                  label="Giorno"
                  name="date"
                  required
                  min={addDays(today, 1)}
                  defaultValue={addDays(today, 7)}
                />
                <div className="form-row">
                  <TimeField label="Dalle" name="from" required defaultValue="15:00" />
                  <TimeField label="Alle" name="to" required defaultValue="18:00" />
                </div>
                <div className="form-row">
                  <label className="field">
                    Minuti a colloquio
                    <input
                      type="number"
                      name="blockMinutes"
                      min={5}
                      max={60}
                      defaultValue={10}
                      required
                    />
                  </label>
                  <label className="field">
                    Colloqui per docente e per figlio
                    <input
                      type="number"
                      name="blocksPerTeacher"
                      min={1}
                      max={10}
                      key={data.settings.meetingDayBlocksPerTeacher}
                      defaultValue={data.settings.meetingDayBlocksPerTeacher}
                      disabled={!can.presidenza}
                      required
                    />
                  </label>
                </div>
                <label className="field">
                  Dove
                  <input name="location" maxLength={200} placeholder="Palestra, aule del piano" />
                </label>
                <fieldset className="field">
                  <legend>Classi</legend>
                  <Checkbox checked={allClasses} onChange={setAllClasses}>
                    Tutte le classi dell’anno
                  </Checkbox>
                  {allClasses
                    ? null
                    : (directory?.classes ?? []).map((c) => (
                        <Checkbox key={c.id} name="classGroupIds" value={c.id}>
                          {c.name}
                        </Checkbox>
                      ))}
                </fieldset>
                <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
                  <CalendarPlusIcon size={18} aria-hidden="true" /> Pubblica
                </button>
                <p className="label">
                  Gli orari che un docente ha già in quel pomeriggio restano com’erano: i blocchi
                  che si sovrappongono si saltano.
                </p>
              </form>
            )}
          </Block>
          <FamilyActSettingsBlock />
          <Block
            title="Regola della scuola"
            hint="Vale per i nuovi pomeriggi; ognuno tiene quella con cui è stato pubblicato"
          >
            {!data ? (
              <Loading rows={2} />
            ) : (
              <form className="form" style={{ marginTop: 12 }} onSubmit={saveSettings}>
                <label className="field">
                  Colloqui con lo stesso docente, per ogni figlio, in un pomeriggio
                  <input
                    type="number"
                    name="meetingDayBlocksPerTeacher"
                    min={1}
                    max={10}
                    key={data.settings.meetingDayBlocksPerTeacher}
                    defaultValue={data.settings.meetingDayBlocksPerTeacher}
                    disabled={!can.presidenza}
                    required
                  />
                </label>
                {can.presidenza ? (
                  <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
                    Salva
                  </button>
                ) : (
                  <p className="label">La sceglie la presidenza.</p>
                )}
              </form>
            )}
          </Block>
        </div>
      </div>
      {booking ? (
        <BookForFamilyDialog
          onClose={() => setBooking(false)}
          onDone={() => {
            void reload();
            setDayKey((k) => k + 1);
          }}
        />
      ) : null}
    </>
  );
}
