'use client';

import {
  EMPLOYMENT_KINDS,
  NamedSchema,
  STAFF_QUALIFICATIONS,
  type StaffContractRow,
  StaffRecordSchema,
} from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import {
  EMPLOYMENT_KIND_LABELS,
  formatDate,
  formatInstant,
  ROLE_LABELS,
  STAFF_QUALIFICATION_LABELS,
  todayIso,
} from '@/lib/format';
import { DateField, SelectField } from './fields';
import { CancelDialog } from './register/hours-table';
import { useSession } from './session';
import { StaffBalance } from './staff-balance';
import { StaffCertificatesBlock } from './staff-certificates';
import { useToast } from './toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll } from './ui';
import { useLoad } from './use-load';

const hoursOf = (minutes: number | null) =>
  minutes === null
    ? '—'
    : `${Math.floor(minutes / 60)}${minutes % 60 ? `.${minutes % 60}` : ''} ore`;

/**
 * The personal file of a member of the personnel: the legal position in force and its history,
 * the degrees, the documents of the fascicolo personale. The office keeps it (`editable`); the
 * person reads their own.
 */
export function StaffRecordView({
  userId,
  editable,
  crumbs,
}: {
  userId: string;
  editable: boolean;
  crumbs?: React.ReactNode;
}) {
  const { call, can } = useSession();
  const toast = useToast();
  const [adding, setAdding] = useState<'contract' | 'degree' | null>(null);
  const [cancelling, setCancelling] = useState<{
    path: string;
    title: string;
    done: string;
  } | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/staff-records/${userId}`, { schema: StaffRecordSchema }),
    [call, userId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const c = data.current;

  return (
    <>
      <PageHead
        crumbs={crumbs}
        title={editable ? data.displayName : 'Il mio fascicolo'}
        subtitle={data.roles.map((r) => ROLE_LABELS[r] ?? r).join(', ')}
        aside={
          editable ? (
            <div className="actions">
              <button type="button" className="btn line" onClick={() => setAdding('degree')}>
                Aggiungi un titolo
              </button>
              <button type="button" className="btn accent" onClick={() => setAdding('contract')}>
                Registra una variazione
              </button>
            </div>
          ) : null
        }
      />
      {editable ? <StaffBalance userId={userId} /> : null}
      <div className="cols">
        <Block title="Stato giuridico" hint={c ? `dal ${formatDate(c.validFrom)}` : undefined}>
          {c ? (
            <dl className="props">
              <dt>Qualifica</dt>
              <dd>{c.qualification ? STAFF_QUALIFICATION_LABELS[c.qualification] : '—'}</dd>
              <dt>Rapporto</dt>
              <dd>{c.employmentKind ? EMPLOYMENT_KIND_LABELS[c.employmentKind] : '—'}</dd>
              <dt>Classe di concorso</dt>
              <dd>{c.competitionClass ?? '—'}</dd>
              <dt>Ore settimanali</dt>
              <dd>
                {hoursOf(c.weeklyMinutes)}
                {c.partTimePercent < 100 ? ` · part time ${c.partTimePercent}%` : ''}
              </dd>
              <dt>Plesso</dt>
              <dd>{c.campusName ?? 'Tutta la scuola'}</dd>
              <dt>Presa di servizio</dt>
              <dd>{c.serviceStartOn ? formatDate(c.serviceStartOn) : '—'}</dd>
              {c.serviceEndOn ? (
                <>
                  <dt>Cessazione</dt>
                  <dd>
                    {formatDate(c.serviceEndOn)}
                    {c.endReason ? `, ${c.endReason}` : ''}
                  </dd>
                </>
              ) : null}
            </dl>
          ) : (
            <Empty title="Nessuno stato giuridico registrato.">
              {editable
                ? 'Registra qualifica, rapporto e ore con «Registra una variazione».'
                : 'Lo registra la segreteria del personale.'}
            </Empty>
          )}
        </Block>
        <Block title="Titoli di studio" hint={`${data.degrees.length}`}>
          {data.degrees.length === 0 ? (
            <p className="empty">Nessun titolo registrato.</p>
          ) : (
            <ul className="plain todo-list">
              {data.degrees.map((d) => (
                <li key={d.id} className="todo">
                  <div className="what">
                    {d.title}
                    <small>{[d.institution, d.year].filter(Boolean).join(', ')}</small>
                  </div>
                  {editable ? (
                    <button
                      type="button"
                      className="btn ghost small"
                      onClick={() =>
                        setCancelling({
                          path: `/staff-degrees/${d.id}/cancel`,
                          title: `Annulla il titolo «${d.title}»`,
                          done: 'Titolo annullato',
                        })
                      }
                    >
                      Annulla
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Block>
      </div>

      <Block
        title="Storia"
        hint={`${data.contracts.length} ${data.contracts.length === 1 ? 'riga' : 'righe'}`}
      >
        {data.contracts.length === 0 ? (
          <p className="empty">Ancora nessuna riga.</p>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Dal</th>
                  <th scope="col">Qualifica e rapporto</th>
                  <th scope="col">Ore</th>
                  <th scope="col">Registrata</th>
                  {editable ? (
                    <th scope="col" className="r">
                      Azioni
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {data.contracts.map((row) => (
                  <HistoryRow
                    key={row.id}
                    row={row}
                    editable={editable}
                    onCancel={() =>
                      setCancelling({
                        path: `/staff-contracts/${row.id}/cancel`,
                        title: `Annulla la riga dal ${formatDate(row.validFrom)}`,
                        done: 'Riga annullata',
                      })
                    }
                  />
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>

      <Block
        title="Fascicolo personale"
        hint={data.file ? `prot. ${data.file.signature}` : undefined}
        action={
          editable && !data.file && can.has('protocol.register') ? (
            <button
              type="button"
              className="btn small accent"
              onClick={async () => {
                if (
                  await toast.run(
                    () => call(`/staff-records/${userId}/file`, { method: 'POST' }),
                    'Fascicolo aperto',
                  )
                )
                  void reload();
              }}
            >
              Apri il fascicolo
            </button>
          ) : null
        }
      >
        {!data.file ? (
          <Empty title="Il fascicolo personale non è ancora aperto.">
            {editable
              ? 'Aprilo: da allora le domande dello sportello, le decisioni e le nomine vi entrano da sole.'
              : 'Lo apre la segreteria del personale.'}
          </Empty>
        ) : data.file.entries.length === 0 ? (
          <p className="empty">
            Nessun documento. Le domande, le decisioni e le nomine vi entrano da sole; un altro
            documento si fascicola dal protocollo.
          </p>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Protocollo</th>
                  <th scope="col">Data</th>
                  <th scope="col">Oggetto</th>
                </tr>
              </thead>
              <tbody>
                {data.file.entries.map((e) => (
                  <tr key={e.entryId}>
                    <th scope="row" className="num">
                      {e.signature}
                    </th>
                    <td className="num">{formatInstant(e.registeredAt)}</td>
                    <td>
                      {e.direction === 'incoming'
                        ? 'In entrata: '
                        : e.direction === 'outgoing'
                          ? 'In uscita: '
                          : ''}
                      {e.subject}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>

      <StaffCertificatesBlock userId={userId} editable={editable} />

      {adding === 'contract' ? (
        <ContractDialog
          userId={userId}
          current={c}
          onClose={() => setAdding(null)}
          onDone={() => {
            setAdding(null);
            void reload();
          }}
        />
      ) : null}
      {adding === 'degree' ? (
        <DegreeDialog
          userId={userId}
          onClose={() => setAdding(null)}
          onDone={() => {
            setAdding(null);
            void reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={cancelling.title}
          hint="Resta nella storia come annullata, con il motivo."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(cancelling.path, { method: 'POST', body: { reason } }),
                cancelling.done,
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

function HistoryRow({
  row,
  editable,
  onCancel,
}: {
  row: StaffContractRow;
  editable: boolean;
  onCancel: () => void;
}) {
  return (
    <tr className={row.cancelled ? 'muted' : undefined}>
      <th scope="row" className="num">
        {formatDate(row.validFrom)}
      </th>
      <td>
        {[
          row.qualification ? STAFF_QUALIFICATION_LABELS[row.qualification] : null,
          row.employmentKind ? EMPLOYMENT_KIND_LABELS[row.employmentKind] : null,
          row.competitionClass,
          row.serviceEndOn ? `cessazione ${formatDate(row.serviceEndOn)}` : null,
        ]
          .filter(Boolean)
          .join(' · ') || '—'}
        {row.cancelled ? (
          <span className="tag" style={{ marginLeft: 6 }}>
            Annullata{row.cancellationReason ? `: ${row.cancellationReason}` : ''}
          </span>
        ) : null}
      </td>
      <td>
        {hoursOf(row.weeklyMinutes)}
        {row.partTimePercent < 100 ? ` (${row.partTimePercent}%)` : ''}
      </td>
      <td className="num">{formatInstant(row.recordedAt)}</td>
      {editable ? (
        <td className="r">
          {row.cancelled ? null : (
            <button type="button" className="btn ghost small" onClick={onCancel}>
              Annulla
            </button>
          )}
        </td>
      ) : null}
    </tr>
  );
}

/** A new row of the legal position from a date: it starts from the one in force. */
function ContractDialog({
  userId,
  current,
  onClose,
  onDone,
}: {
  userId: string;
  current: StaffContractRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const { data: campuses } = useLoad(
    () => call('/campuses', { schema: z.array(NamedSchema) }),
    [call],
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const hours = Number(text('hours').replace(',', '.'));
    const body: Record<string, unknown> = {
      userId,
      validFrom: text('validFrom'),
      partTimePercent: Number(text('partTime') || 100),
    };
    for (const k of [
      'qualification',
      'employmentKind',
      'competitionClass',
      'campusId',
      'serviceStartOn',
      'serviceEndOn',
      'endReason',
    ])
      if (text(k)) body[k] = text(k);
    if (text('hours')) body.weeklyMinutes = Math.round(hours * 60);
    if (
      await toast.run(
        () => call('/staff-requests/contracts', { method: 'POST', body }),
        'Variazione registrata',
      )
    )
      onDone();
  }

  return (
    <Dialog title="Registra una variazione" onClose={onClose} wide>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <p className="label">
          Una riga nuova vale dalla sua data; la precedente resta nella storia.
        </p>
        <div className="form-row">
          <DateField name="validFrom" label="Vale dal" required defaultValue={todayIso()} />
          <DateField
            name="serviceStartOn"
            label="Presa di servizio"
            defaultValue={current?.serviceStartOn ?? undefined}
          />
        </div>
        <div className="form-row">
          <SelectField
            name="qualification"
            label="Qualifica"
            defaultValue={current?.qualification ?? 'teacher'}
            options={STAFF_QUALIFICATIONS.map(
              (q) => [q, STAFF_QUALIFICATION_LABELS[q] ?? q] as const,
            )}
          />
          <SelectField
            name="employmentKind"
            label="Rapporto"
            defaultValue={current?.employmentKind ?? 'permanent'}
            options={EMPLOYMENT_KINDS.map((k) => [k, EMPLOYMENT_KIND_LABELS[k] ?? k] as const)}
          />
        </div>
        <div className="form-row">
          <label className="field">
            Classe di concorso
            <input
              name="competitionClass"
              maxLength={8}
              defaultValue={current?.competitionClass ?? ''}
              placeholder="Per esempio A-12"
            />
          </label>
          <label className="field">
            Ore settimanali
            <input
              name="hours"
              inputMode="decimal"
              defaultValue={current?.weeklyMinutes ? String(current.weeklyMinutes / 60) : ''}
              placeholder="18"
            />
          </label>
          <label className="field">
            Part time (%)
            <input
              name="partTime"
              inputMode="numeric"
              pattern="[0-9]{1,3}"
              defaultValue={String(current?.partTimePercent ?? 100)}
            />
          </label>
        </div>
        {campuses && campuses.length > 0 ? (
          <SelectField
            name="campusId"
            label="Plesso"
            defaultValue={current?.campusId ?? ''}
            options={[
              ['', 'Tutta la scuola'] as const,
              ...campuses.map((p) => [p.id, p.name] as const),
            ]}
          />
        ) : null}
        <div className="form-row">
          <DateField name="serviceEndOn" label="Cessazione (se c’è)" />
          <label className="field">
            Motivo della cessazione
            <input
              name="endReason"
              maxLength={300}
              placeholder="Fine del contratto, pensione, trasferimento…"
            />
          </label>
        </div>
        <button type="submit" className="btn accent">
          Registra
        </button>
      </form>
    </Dialog>
  );
}

function DegreeDialog({
  userId,
  onClose,
  onDone,
}: {
  userId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const body: Record<string, unknown> = { title: text('title') };
    if (text('institution')) body.institution = text('institution');
    if (text('year')) body.year = Number(text('year'));
    if (
      await toast.run(
        () => call(`/staff-records/${userId}/degrees`, { method: 'POST', body }),
        'Titolo aggiunto',
      )
    )
      onDone();
  }
  return (
    <Dialog title="Aggiungi un titolo di studio" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label className="field">
          Titolo
          <input name="title" required minLength={3} maxLength={300} />
        </label>
        <label className="field">
          Istituto o università
          <input name="institution" maxLength={300} />
        </label>
        <label className="field">
          Anno
          <input name="year" inputMode="numeric" pattern="[0-9]{4}" />
        </label>
        <button type="submit" className="btn accent">
          Aggiungi
        </button>
      </form>
    </Dialog>
  );
}
