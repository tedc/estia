'use client';

import {
  AttendanceSheetSchema,
  BodyMeetingSchema,
  BodySchema,
  CollegialSignatureSettingsSchema,
  DeliberationSchema,
  RecordedDeliberationSchema,
} from '@registro/contracts';
import { focusWhenReady, useDisclosureFocus } from '@registro/ui/focus';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { CollegialSignaturesPanel } from '@/components/collegial-signatures';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ConfirmDialog, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  BODY_KIND_LABELS,
  BODY_ROLE_LABELS,
  capitalize,
  clockOf,
  dateOfInstant,
  formatInstant,
  longDate,
} from '@/lib/format';
import { AttendanceSheetActions, attendanceSourceText } from './attendance-sheet';
import { ConnectionReportsPanel } from './connection-reports';

/**
 * A session of a collegial body, as it happens: who is present (the API counts the quorum on
 * each deliberation), the minutes written point by point of the agenda, a deliberation with the
 * open or secret vote on a point. Saving the minutes makes a new version; approving it closes it.
 */
export default function MeetingPage() {
  const { id } = useParams<{ id: string }>();
  const { call, school } = useSession();
  const toast = useToast();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [current, setCurrent] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const { data, error, reload } = useLoad(async () => {
    const meeting = await call(`/body-meetings/${id}`, { schema: BodyMeetingSchema });
    const [bodies, deliberations, sheet, settings] = await Promise.all([
      call('/bodies', { schema: z.array(BodySchema) }),
      call(`/bodies/${meeting.bodyId}/deliberations`, {
        schema: z.array(DeliberationSchema),
      }).catch(() => []),
      call(`/body-meetings/${id}/attendance-sheet`, { schema: AttendanceSheetSchema }),
      // The school's choice (HYB-7): the staff reads it; a representative sees the meeting as is.
      call('/school/collegial-signature-settings', {
        schema: CollegialSignatureSettingsSchema,
      }).catch(() => null),
    ]);
    return {
      meeting,
      sheet,
      settings,
      body: bodies.find((b) => b.id === meeting.bodyId) ?? null,
      deliberations: deliberations.filter((d) => d.meetingId === id),
    };
  }, [call, id]);

  const latest = data ? [...data.meeting.minutes].sort((a, b) => b.version - a.version)[0] : null;
  // The points of the latest version, as the API reads them back (none for one text).
  useEffect(() => {
    if (!data) return;
    setNotes(Object.fromEntries((latest?.points ?? []).map((p) => [p.agendaItemId, p.text])));
    setCurrent((c) => c ?? data.meeting.agenda[0]?.id ?? null);
  }, [data, latest?.points]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const m = data.meeting;
  const present = m.attendance.filter((a) => a.present).length;
  const recorded = m.attendance.some((a) => a.present !== null);
  const approved = latest?.approvedAt ?? null;
  const date = dateOfInstant(m.scheduledAt);
  const agendaInOrder = [...m.agenda].sort((a, b) => a.position - b.position);
  // Who enters late or leaves early does so at an item after the first (the API checks it).
  const movementOptions: [string, string][] = [
    ['', 'Mai'],
    ...agendaInOrder
      .filter((item) => item.position > 1)
      .map((item): [string, string] => [item.id, `Punto ${item.position}`]),
  ];
  const positionOf = (itemId: string | null) =>
    m.agenda.find((item) => item.id === itemId)?.position ?? null;

  // With paper only, the secretary records from the signed sheet; with both, they say so.
  const sheetOnly = data.sheet.channel === 'paper';
  const sheetUsed = data.sheet.channel !== 'register';
  // Signing closes the minutes (HYB-7); approving without signatures stays for paper only.
  const approvable = !data.settings || data.settings.minutes === 'paper';
  const sourceOf = new Map(data.sheet.rows.map((r) => [r.attendanceId, attendanceSourceText(r)]));

  async function saveAttendance(form: HTMLFormElement) {
    const f = new FormData(form);
    const fromSheet = sheetOnly || f.get('fromSheet') === 'on';
    const ok = await toast.run(
      () =>
        call(`/body-meetings/${id}/attendance`, {
          method: 'POST',
          body: {
            entries: m.attendance.map((a) => ({
              attendanceId: a.id,
              present: f.get(`p-${a.id}`) === 'on',
              justified: f.get(`j-${a.id}`) === 'on',
              arrivedAtAgendaItemId: String(f.get(`in-${a.id}`) ?? '') || null,
              leftBeforeAgendaItemId: String(f.get(`out-${a.id}`) ?? '') || null,
            })),
            fromSheet,
          },
        }),
      'Presenze registrate',
    );
    if (ok) void reload();
  }

  async function saveMinutes() {
    const points = m.agenda
      .map((item) => ({ agendaItemId: item.id, text: notes[item.id]?.trim() ?? '' }))
      .filter((p) => p.text);
    if (points.length === 0) {
      toast.error(new Error('Scrivi almeno qualche riga in un punto prima di salvare.'));
      return;
    }
    const ok = await toast.run(
      () => call(`/body-meetings/${id}/minutes`, { method: 'POST', body: { points } }),
      'Verbale salvato: nuova versione',
    );
    if (ok) void reload();
  }

  return (
    <>
      <PageHead
        crumbs={<Link href="/organi">Organi collegiali</Link>}
        title={`${data.body?.name ?? 'Seduta'}, ${longDate(date)} alle ${clockOf(m.scheduledAt)}`}
        subtitle={`${data.body ? BODY_KIND_LABELS[data.body.kind] : ''}. ${m.place}${m.urgentReason ? `. Convocata d’urgenza: ${m.urgentReason}` : ''}`}
        aside={
          <div className="actions">
            <div className="stats">
              <Stat label="Presenti" value={recorded ? present : '–'} of={m.attendance.length} />
              <Stat label="Delibere" value={data.deliberations.length} />
            </div>
            {latest && !approved && approvable ? (
              <button type="button" className="btn accent" onClick={() => setApproving(true)}>
                Approva il verbale (versione {latest.version})
              </button>
            ) : null}
          </div>
        }
      />
      {m.cancellation ? (
        <p className="callout red" style={{ marginTop: 16 }}>
          Seduta annullata: {m.cancellation.reason}
        </p>
      ) : null}
      {m.onlineUrl && !m.cancellation ? (
        <div className="stack no-print" style={{ marginTop: 16 }}>
          <p>
            <a href={m.onlineUrl} target="_blank" rel="noopener noreferrer" className="btn line">
              Partecipa alla riunione
            </a>
          </p>
          <p className="label">L’apertura del link non attesta la presenza alla seduta.</p>
        </div>
      ) : null}
      {approved ? (
        <p
          id="verbale-approvato"
          className="callout accent"
          tabIndex={-1}
          style={{ marginTop: 16 }}
        >
          Verbale approvato il {formatInstant(approved)}: non si modifica più.
        </p>
      ) : null}
      {latest ? (
        <CollegialSignaturesPanel
          key={`${latest.version}-${approved ?? ''}`}
          path={`/body-meetings/${id}/minutes/${latest.version}`}
          paperKind="meeting_minutes_paper"
          title={`Firme del verbale, versione ${latest.version}`}
          printed={{
            school: school.schoolName,
            title: `Verbale: ${data.body?.name ?? 'seduta'}`,
            subtitle: `${capitalize(longDate(date))} alle ${clockOf(m.scheduledAt)}, ${m.place}`,
            body: latest.body,
          }}
          onChanged={() => void reload()}
        />
      ) : null}
      {latest && !latest.points ? (
        <Block
          title={`Verbale, versione ${latest.version}`}
          hint="Scritto come testo unico, senza i punti dell’ordine del giorno"
        >
          <div className="doc" style={{ whiteSpace: 'pre-wrap' }}>
            {latest.body}
          </div>
          {!approved ? (
            <p className="label" style={{ marginTop: 10 }}>
              Se scrivi il verbale punto per punto qui sotto, la nuova versione prende il posto di
              questo testo; questa versione resta nello storico.
            </p>
          ) : null}
        </Block>
      ) : null}
      <div className="cols">
        <Block
          className="wide"
          title="Ordine del giorno"
          hint="Il verbale si scrive punto per punto, durante la seduta"
        >
          <ol className="plain" style={{ marginTop: 8 }}>
            {agendaInOrder.map((item) => {
              const open = current === item.id;
              const deliberations = data.deliberations.filter((d) => d.agendaItemId === item.id);
              return (
                <li
                  key={item.id}
                  className={`point${open ? ' cur' : ''}`}
                  style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}
                >
                  <div className="actions" style={{ justifyContent: 'space-between' }}>
                    <button
                      type="button"
                      className="cellbtn"
                      aria-expanded={open}
                      onClick={() => setCurrent(open ? null : item.id)}
                      style={{ fontWeight: 600, textAlign: 'left' }}
                    >
                      {item.position}. {item.title}
                    </button>
                    <span className="actions">
                      {deliberations.map((d) => (
                        <span
                          key={d.id}
                          className={`tag ${d.outcome === 'approved' ? 'green' : 'red'}`}
                        >
                          {d.reference}: {d.outcome === 'approved' ? 'approvata' : 'respinta'}
                        </span>
                      ))}
                      {notes[item.id]?.trim() ? (
                        <span className="tag">Verbalizzato</span>
                      ) : (
                        <span className="label">Da fare</span>
                      )}
                    </span>
                  </div>
                  {open ? (
                    <div className="stack" style={{ marginTop: 10 }}>
                      <label className="field">
                        Verbale del punto {item.position}
                        <textarea
                          value={notes[item.id] ?? ''}
                          readOnly={Boolean(approved)}
                          onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })}
                          style={{ minHeight: 120, fontSize: 16 }}
                        />
                      </label>
                      {!approved ? (
                        <div className="actions">
                          <button
                            type="button"
                            className="btn small"
                            onClick={() => void saveMinutes()}
                          >
                            Salva il verbale
                          </button>
                        </div>
                      ) : null}
                      {!approved ? (
                        <DeliberationForm
                          meetingId={id}
                          agendaItemId={item.id}
                          present={item.presentCount}
                          onDone={() => void reload()}
                        />
                      ) : null}
                      {deliberations.map((d) => (
                        <div key={d.id} className="note">
                          <p>
                            <strong>{d.reference}</strong>: {d.title}
                          </p>
                          <p className="label">
                            {d.voting === 'secret' ? 'A scrutinio segreto: f' : 'F'}avorevoli{' '}
                            {d.votesFor}, contrari {d.votesAgainst}, astenuti {d.abstentions}
                            {d.voting === 'secret'
                              ? `, schede bianche ${d.blankBallots}, nulle ${d.invalidBallots}`
                              : ''}
                            ; presenti {d.presentCount} su {d.membersCount}.{' '}
                            {d.outcome === 'approved' ? 'Approvata' : 'Respinta'}
                            {d.decidedByChair ? ' con il voto del presidente' : ''}.
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {m.minutes.length > 0 ? (
            <p className="label" style={{ marginTop: 12 }}>
              Versioni del verbale:{' '}
              {[...m.minutes]
                .sort((a, b) => a.version - b.version)
                .map((v) => `${v.version}${v.approvedAt ? ' (approvata)' : ''}`)
                .join(', ')}
            </p>
          ) : null}
        </Block>
        <Block
          title="Presenti"
          hint={recorded ? `${present} su ${m.attendance.length}` : 'Da registrare'}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveAttendance(e.currentTarget);
            }}
          >
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Componente</th>
                    <th scope="col" className="c">
                      Presente
                    </th>
                    <th scope="col" className="c">
                      Assenza giustificata
                    </th>
                    {movementOptions.length > 1 ? (
                      <>
                        <th scope="col">Entra al punto</th>
                        <th scope="col">Esce prima del punto</th>
                      </>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {m.attendance.map((a) => (
                    <tr key={a.id}>
                      <th scope="row">
                        {a.displayName}
                        <div className="label">
                          {BODY_ROLE_LABELS[a.role]}
                          {a.arrivedAtAgendaItemId
                            ? `, entra al punto ${positionOf(a.arrivedAtAgendaItemId)}`
                            : ''}
                          {a.leftBeforeAgendaItemId
                            ? `, esce prima del punto ${positionOf(a.leftBeforeAgendaItemId)}`
                            : ''}
                          {a.qualification ? ` · ${a.qualification}` : ''}
                          {a.userId ? '' : ' · senza account'}
                          {sourceOf.get(a.id) ? `, ${sourceOf.get(a.id)}` : ''}
                        </div>
                      </th>
                      <td className="c">
                        {/* Not yet recorded: shown present, as members sign in on entering. */}
                        <Checkbox name={`p-${a.id}`} defaultChecked={a.present !== false}>
                          <span className="sr-only">{`${a.displayName} presente`}</span>
                        </Checkbox>
                      </td>
                      <td className="c">
                        <Checkbox name={`j-${a.id}`} defaultChecked={a.justified}>
                          <span className="sr-only">{`${a.displayName} assente giustificato`}</span>
                        </Checkbox>
                      </td>
                      {movementOptions.length > 1 ? (
                        <>
                          <td>
                            <SelectField
                              label={`${a.displayName}: entra al punto`}
                              hideLabel
                              name={`in-${a.id}`}
                              defaultValue={a.arrivedAtAgendaItemId ?? ''}
                              options={movementOptions}
                            />
                          </td>
                          <td>
                            <SelectField
                              label={`${a.displayName}: esce prima del punto`}
                              hideLabel
                              name={`out-${a.id}`}
                              defaultValue={a.leftBeforeAgendaItemId ?? ''}
                              options={movementOptions}
                            />
                          </td>
                        </>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
            {m.attendance.length === 0 ? (
              <p className="label">
                Nessun componente: la segreteria li aggiunge all’organo (i docenti della classe ne
                fanno parte di diritto).
              </p>
            ) : (
              <div className="actions" style={{ marginTop: 10 }}>
                {sheetUsed && !sheetOnly ? (
                  <Checkbox name="fromSheet">Dal foglio presenze firmato</Checkbox>
                ) : null}
                <button type="submit" className="btn small">
                  {sheetOnly ? 'Registra le presenze dal foglio firmato' : 'Registra le presenze'}
                </button>
              </div>
            )}
          </form>
          <AttendanceSheetActions
            meetingId={id}
            sheet={data.sheet}
            title={data.body?.name ?? 'Seduta'}
            date={date}
            onChanged={() => void reload()}
          />
          <p className="label" style={{ marginTop: 12 }}>
            {capitalize(longDate(date))}: chi entra in ritardo o esce prima della fine si segna al
            punto in cui entra o prima del quale esce; le delibere contano i presenti a quel punto.
          </p>
        </Block>
      </div>
      <ConnectionReportsPanel key={id} meeting={m} title={data.body?.name ?? 'Seduta'} />
      {approving && latest ? (
        <ConfirmDialog
          title={`Approva il verbale, versione ${latest.version}`}
          confirm="Approva il verbale"
          onClose={() => setApproving(false)}
          onConfirm={async () => {
            if (
              await toast.run(
                () =>
                  call(`/body-meetings/${id}/minutes/${latest.version}/approve`, {
                    method: 'POST',
                    body: {},
                  }),
                'Verbale approvato',
              )
            ) {
              setApproving(false);
              await reload();
              // «Approva il verbale» is gone: focus goes to the note that says it is approved.
              focusWhenReady(() => document.getElementById('verbale-approvato'));
            }
          }}
        >
          <p>
            La versione {latest.version} diventa il verbale approvato della seduta: dopo non si
            modifica più, né si scrivono altre versioni o delibere su questa seduta.
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}

function DeliberationForm({
  meetingId,
  agendaItemId,
  present,
  onDone,
}: {
  meetingId: string;
  agendaItemId: string;
  present: number | null;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [voting, setVoting] = useState<'open' | 'secret'>('open');
  const secret = voting === 'secret';
  // Opening moves focus to the first field, closing back to the button (A11Y-7).
  const { opener, first } = useDisclosureFocus<HTMLButtonElement, HTMLInputElement>(open);
  if (!open)
    return (
      <button
        ref={opener}
        type="button"
        className="btn small line"
        style={{ width: 'fit-content' }}
        onClick={() => setOpen(true)}
      >
        Registra una delibera su questo punto
      </button>
    );
  return (
    <form
      className="form card"
      style={{ padding: 14 }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) setOpen(false);
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const n = (k: string) => Number(f.get(k) || 0);
        const chairVote = String(f.get('chairVote') ?? '');
        let reference = '';
        const ok = await toast.run(async () => {
          const r = await call(`/body-meetings/${meetingId}/deliberations`, {
            method: 'POST',
            schema: RecordedDeliberationSchema,
            body: {
              agendaItemId,
              title: String(f.get('title')).trim(),
              text: String(f.get('text')).trim(),
              votesFor: n('votesFor'),
              votesAgainst: n('votesAgainst'),
              abstentions: n('abstentions'),
              voting,
              ...(secret
                ? { blankBallots: n('blankBallots'), invalidBallots: n('invalidBallots') }
                : chairVote
                  ? { chairVote }
                  : {}),
            },
          });
          reference = `${r.reference}: ${r.outcome === 'approved' ? 'approvata' : 'respinta'}`;
        }, 'Delibera registrata');
        if (ok) {
          toast.ok(reference);
          setOpen(false);
          onDone();
        }
      }}
    >
      <label className="field">
        Oggetto della delibera
        <input ref={first} name="title" required minLength={3} maxLength={300} />
      </label>
      <label className="field">
        Testo
        <textarea name="text" required minLength={10} maxLength={100000} />
      </label>
      <SelectField
        label="Votazione"
        name="voting"
        value={voting}
        onChange={(v) => setVoting(v)}
        options={[
          ['open', 'Palese'],
          ['secret', 'A scrutinio segreto'],
        ]}
      />
      <fieldset className="form-row" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label">
          {secret ? 'Esito dello spoglio' : 'Votazione palese'}
          {present !== null ? `, presenti ${present}` : ''}
        </legend>
        <label className="field">
          Favorevoli
          <input
            type="number"
            name="votesFor"
            min={0}
            max={1000}
            required
            defaultValue={present ?? 0}
          />
        </label>
        <label className="field">
          Contrari
          <input type="number" name="votesAgainst" min={0} max={1000} required defaultValue={0} />
        </label>
        <label className="field">
          Astenuti
          <input type="number" name="abstentions" min={0} max={1000} required defaultValue={0} />
        </label>
        {secret ? (
          <>
            <label className="field">
              Schede bianche
              <input
                type="number"
                name="blankBallots"
                min={0}
                max={1000}
                required
                defaultValue={0}
              />
            </label>
            <label className="field">
              Schede nulle
              <input
                type="number"
                name="invalidBallots"
                min={0}
                max={1000}
                required
                defaultValue={0}
              />
            </label>
          </>
        ) : (
          <SelectField
            label="Voto del presidente (in caso di parità)"
            name="chairVote"
            defaultValue=""
            options={[
              ['', '–'],
              ['for', 'Favorevole'],
              ['against', 'Contrario'],
              ['abstain', 'Astenuto'],
            ]}
          />
        )}
      </fieldset>
      {secret ? (
        <p className="label">
          Si registrano solo i totali. Il voto del presidente non è noto e non prevale: in parità la
          proposta è respinta. Le schede bianche contano come voti espressi solo se lo prevede il
          regolamento della scuola (Parametri › Organi collegiali).
        </p>
      ) : null}
      <div className="actions">
        <button type="submit" className="btn accent">
          Registra la delibera
        </button>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
          Lascia stare
        </button>
      </div>
    </form>
  );
}
