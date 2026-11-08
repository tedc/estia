'use client';

import { FloppyDiskIcon, PrinterIcon } from '@phosphor-icons/react';
import {
  EvacuationListSchema,
  type EvacuationRollCall,
  EvacuationRollCallSchema,
  PaperRegisterSettingsSchema,
} from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { Checkbox, SelectField, TimeField } from '@/components/fields';
import { PaperScan } from '@/components/paper-scan';
import { PrintPage, PrintSheet, printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { capitalize, longDate, nowClock, ordinal, PRESENCE_LABELS, todayIso } from '@/lib/format';

/**
 * Who must be at the assembly point, now: printable on one page, with a box to tick for each
 * student. The API works out absences, entries, exits, out of class and religion. The ticks are
 * saved as the roll call (HYB-11): by the teacher from the phone, or by the office from the ticked
 * sheet with its scan, as the school chose; who is not ticked is missing.
 */
export default function EvacuationPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, can, me, className, school } = useSession();
  const toast = useToast();
  const [slot, setSlot] = useState<string>('');
  // An exact clock time (e.g. when the alarm rang) wins over the hour: the API finds the hour.
  const [time, setTime] = useState<string>('');
  const [present, setPresent] = useState<Set<string>>(new Set());
  const [calledAt, setCalledAt] = useState<string>('');
  const [source, setSource] = useState<'register' | 'paper'>('register');
  const [cancelling, setCancelling] = useState<string | null>(null);
  const today = todayIso();
  const query = time ? `?date=${today}&time=${time}` : slot ? `?slot=${slot}` : '';
  const { data, error, reload } = useLoad(
    () => call(`/classes/${classId}/evacuation-list${query}`, { schema: EvacuationListSchema }),
    [call, classId, query],
  );
  const saved = useLoad(async () => {
    const [rollCalls, settings] = await Promise.all([
      call(`/classes/${classId}/evacuation-roll-calls?from=${today}&to=${today}`, {
        schema: z.array(EvacuationRollCallSchema),
      }),
      call('/school/paper-register-settings', { schema: PaperRegisterSettingsSchema }),
    ]);
    return { rollCalls, settings };
  }, [call, classId, today]);

  const channel = saved.data?.settings.evacuationRollCall ?? 'both';
  // The sources this person may use under the school's choice: the office also from the sheet.
  const sources = [
    ...(channel !== 'paper' ? (['register'] as const) : []),
    ...(can.office && channel !== 'register' ? (['paper'] as const) : []),
  ];
  const chosen = sources.includes(source) ? source : sources[0];
  const standing = (saved.data?.rollCalls ?? []).filter((r) => !r.cancellation);
  const savedHere = data ? standing.find((r) => r.slot === data.slot) : undefined;

  async function saveRollCall() {
    if (!data || !chosen) return;
    const ok = await toast.run(
      () =>
        call(`/classes/${classId}/evacuation-roll-calls`, {
          method: 'POST',
          body: {
            date: data.date,
            slot: data.slot,
            time: data.time,
            calledAt: calledAt || nowClock(),
            presentStudentIds: [...present],
            source: chosen,
          },
        }),
      'Appello salvato',
    );
    if (ok) {
      setPresent(new Set());
      setCalledAt('');
      void saved.reload();
    }
  }

  // The header and the hour picker stay visible on errors: out of lesson hours «now» has no list,
  // and the teacher must still be able to pick an hour.
  return (
    <>
      <section aria-labelledby="evac" style={{ marginTop: 18 }}>
        <div className="head">
          <div>
            <h2 id="evac" className="title" style={{ color: 'var(--red)' }}>
              Elenco di evacuazione, {className(classId)}
            </h2>
            {data ? (
              <p className="subtitle">
                {capitalize(longDate(data.date))}, {ordinal(data.slot)} ora
                {data.time ? `, alle ${data.time}` : ''}. Devono essere al punto di raccolta:{' '}
                <strong>{data.expected.length}</strong>.
              </p>
            ) : null}
          </div>
          <div className="actions no-print">
            <SelectField
              className="compact inline-label"
              label="Ora"
              value={slot}
              onChange={(v) => {
                setSlot(v);
                setTime('');
              }}
              options={[
                ['', 'Adesso'],
                ...Array.from({ length: 8 }, (_, i) => i + 1).map(
                  (s) => [String(s), `${ordinal(s)} ora`] as const,
                ),
              ]}
            />
            <TimeField
              className="compact inline-label"
              label="Alle"
              value={time}
              onChange={(t) => {
                setTime(t ?? '');
                if (t) setSlot('');
              }}
            />
            <button type="button" className="btn small line" onClick={() => void reload()}>
              Aggiorna
            </button>
            <button type="button" className="btn small" onClick={printSheet} disabled={!data}>
              <PrinterIcon size={16} aria-hidden="true" /> Stampa
            </button>
          </div>
        </div>
        {error ? (
          <div style={{ marginTop: 16 }}>
            <ErrorNote error={error} retry={reload} />
            {!slot && !time ? (
              <p className="label">Scegli un’ora o un orario qui sopra per preparare l’elenco.</p>
            ) : null}
          </div>
        ) : !data ? (
          <Loading text="Preparo l’elenco…" />
        ) : (
          <div className="cols">
            <div className="wide">
              <table className="table" style={{ marginTop: 16, fontSize: 17 }}>
                <caption className="sr-only">Studenti attesi al punto di raccolta</caption>
                <thead>
                  <tr>
                    <th scope="col">N.</th>
                    <th scope="col">Studente</th>
                    <th scope="col" className="c">
                      Presente al punto di raccolta
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.expected.map((p, i) => (
                    <tr key={p.studentId}>
                      <td className="num">{i + 1}</td>
                      <th scope="row">
                        {p.familyName} {p.givenName}
                      </th>
                      <td className="c">
                        <Checkbox
                          checked={present.has(p.studentId)}
                          onChange={(on) =>
                            setPresent((old) => {
                              const next = new Set(old);
                              if (on) next.add(p.studentId);
                              else next.delete(p.studentId);
                              return next;
                            })
                          }
                        >
                          <span className="sr-only">{`${p.familyName} ${p.givenName} presente`}</span>
                        </Checkbox>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {sources.length > 0 && !savedHere ? (
                <form
                  className="form no-print"
                  style={{ marginTop: 16 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveRollCall();
                  }}
                >
                  <div className="form-row">
                    <TimeField
                      label="Ora dell’appello (vuoto = adesso)"
                      value={calledAt}
                      onChange={(t) => setCalledAt(t ?? '')}
                    />
                    {sources.length > 1 ? (
                      <SelectField
                        label="Da dove"
                        value={chosen}
                        onChange={(v) => setSource(v)}
                        options={[
                          ['register', 'Appello fatto ora, dal registro'],
                          ['paper', 'Dal foglio spuntato'],
                        ]}
                      />
                    ) : null}
                  </div>
                  <p className="label">
                    Presenti {present.size} su {data.expected.length}: chi non è spuntato risulta
                    mancante. L’appello si collega alla prova di evacuazione annotata oggi.
                  </p>
                  <button type="submit" className="btn" style={{ width: 'fit-content' }}>
                    <FloppyDiskIcon size={16} aria-hidden="true" /> Salva l’appello
                  </button>
                </form>
              ) : null}
            </div>
            <div>
              <h3 style={{ fontSize: 16.5, fontWeight: 600, marginTop: 16 }}>
                Non in aula ({data.away.length})
              </h3>
              <ul className="plain stack tight" style={{ marginTop: 8 }}>
                {data.away.map((p) => (
                  <li key={p.studentId}>
                    {p.familyName} {p.givenName}{' '}
                    <span className="label">— {PRESENCE_LABELS[p.status] ?? p.status}</span>
                  </li>
                ))}
              </ul>
              {data.away.length === 0 ? (
                <p className="label">Tutti gli iscritti sono in aula.</p>
              ) : null}
              <p className="label" style={{ marginTop: 16 }}>
                Firma del docente: ______________________
              </p>
              <RollCalls
                rollCalls={saved.data?.rollCalls ?? null}
                error={saved.error}
                retry={saved.reload}
                names={
                  new Map(
                    [...data.expected, ...data.away].map((p) => [
                      p.studentId,
                      `${p.familyName} ${p.givenName}`,
                    ]),
                  )
                }
                mayCancel={(r) => can.office || r.recordedBy === me.user.id}
                office={can.office}
                onCancel={setCancelling}
              />
            </div>
          </div>
        )}
      </section>
      {data ? (
        <PrintSheet>
          <PrintPage
            school={school.schoolName}
            title={`Elenco di evacuazione, ${className(classId)}`}
            date={data.date}
            subtitle={`${ordinal(data.slot)} ora${data.time ? `, alle ${data.time}` : ''}; attesi ${data.expected.length}`}
            columns={['N.', 'Studente']}
            signatureLabel="Presente"
            rows={data.expected.map((p, i) => ({
              key: p.studentId,
              cells: [String(i + 1), `${p.familyName} ${p.givenName}`],
            }))}
            empty="Nessuno studente atteso in aula."
          >
            {data.away.length ? (
              <>
                <h3>Non in aula</h3>
                <ul>
                  {data.away.map((p) => (
                    <li key={p.studentId}>
                      {p.familyName} {p.givenName} — {PRESENCE_LABELS[p.status] ?? p.status}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <p>Ora dell’appello: ________ Firma del docente: ______________________</p>
          </PrintPage>
        </PrintSheet>
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla l’appello"
          hint="Resta registrato con il motivo; poi si può salvare di nuovo."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/evacuation-roll-calls/${cancelling}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Appello annullato',
              )
            ) {
              setCancelling(null);
              void saved.reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

/** The roll calls saved today: who is missing, from where, the scan of the ticked sheet. */
function RollCalls({
  rollCalls,
  error,
  retry,
  names,
  mayCancel,
  office,
  onCancel,
}: {
  rollCalls: EvacuationRollCall[] | null;
  error: string | null;
  retry: () => void;
  names: Map<string, string>;
  mayCancel: (r: EvacuationRollCall) => boolean;
  office: boolean;
  onCancel: (id: string) => void;
}) {
  if (error) return <ErrorNote error={error} retry={retry} />;
  if (!rollCalls) return <Loading rows={1} />;
  const standing = rollCalls.filter((r) => !r.cancellation);
  return (
    <div className="no-print" style={{ marginTop: 16 }}>
      <h3 style={{ fontSize: 16.5, fontWeight: 600 }}>Appelli salvati oggi ({standing.length})</h3>
      {standing.length === 0 ? (
        <p className="label">Nessun appello salvato: spunta i presenti e salva.</p>
      ) : (
        <ul className="plain stack" style={{ marginTop: 8 }}>
          {standing.map((r) => (
            <li key={r.id} className="card" style={{ padding: 12 }}>
              <p>
                <strong>{ordinal(r.slot)} ora</strong>, appello alle {r.calledAt}{' '}
                <span className="tag ink">
                  {r.source === 'paper' ? 'dal foglio' : 'dal registro'}
                </span>{' '}
                {r.classEventId ? <span className="tag accent">prova di evacuazione</span> : null}
              </p>
              <p className="label">
                Presenti {r.presentStudentIds.length} su {r.expectedCount}
                {r.extraStudentIds.length ? `, più ${r.extraStudentIds.length} non attesi` : ''}.
              </p>
              {r.missingStudentIds.length ? (
                <p>
                  <span className="tag red">Mancanti</span>{' '}
                  {r.missingStudentIds.map((id) => names.get(id) ?? 'Studente').join(', ')}
                </p>
              ) : (
                <p>
                  <span className="tag green">Tutti presenti</span>
                </p>
              )}
              {r.source === 'paper' || office ? (
                <PaperScan
                  ownerKind="evacuation_roll_call"
                  ownerId={r.id}
                  canAttach={office}
                  label="Scansione del foglio spuntato (PDF o immagine)"
                />
              ) : null}
              {mayCancel(r) ? (
                <button
                  type="button"
                  className="btn small ghost"
                  style={{ marginTop: 8 }}
                  onClick={() => onCancel(r.id)}
                >
                  Annulla l’appello
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
