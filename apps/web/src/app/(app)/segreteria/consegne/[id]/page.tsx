'use client';

import { DeliveryDashboardSchema, type DeliveryRow } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  DELIVERY_AUDIENCE_LABELS,
  DELIVERY_CAMPAIGN_STATUS_LABELS,
  DELIVERY_STATE_LABELS,
  formatDate,
  schoolLevelLabel,
  todayIso,
} from '@/lib/format';

type Filters = { campusId: string; schoolOrder: string; classGroupId: string };
type Modal =
  | { kind: 'paper'; row: DeliveryRow }
  | { kind: 'cancel-paper'; row: DeliveryRow }
  | { kind: 'deadline' }
  | { kind: 'cancel' };

const ALL = 'all';

/**
 * The dashboard of a delivery campaign (DOC-4): who handed in, who is late, whose document was
 * sent back; by campus, school order and class; as CSV. The office records here a document handed
 * in on paper, which counts as handed in; it changes the deadline, closes or cancels the campaign.
 */
export default function DeliveryDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const { call, download } = useSession();
  const toast = useToast();
  const [filters, setFilters] = useState<Filters>({
    campusId: ALL,
    schoolOrder: ALL,
    classGroupId: ALL,
  });
  const [modal, setModal] = useState<Modal | null>(null);
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, v]) => v !== ALL) as [string, string][],
  ).toString();
  const { data, error, reload } = useLoad(
    () =>
      call(`/delivery-campaigns/${id}${query ? `?${query}` : ''}`, {
        schema: DeliveryDashboardSchema,
      }),
    [call, id, query],
  );
  // The filters offer what the unfiltered campaign has.
  const { data: all } = useLoad(
    () => call(`/delivery-campaigns/${id}`, { schema: DeliveryDashboardSchema }),
    [call, id],
  );

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const { campaign, rows } = data;
  const open = campaign.status === 'open';
  const paperTaken = campaign.channel !== 'register';
  const status = DELIVERY_CAMPAIGN_STATUS_LABELS[campaign.status];
  const every = all?.rows ?? rows;
  const unique = (pairs: [string | null, string | null][]) =>
    [
      ...new Map(
        pairs.filter(([k]) => k).map(([k, v]) => [k as string, v ?? (k as string)]),
      ).entries(),
    ].sort((a, b) => a[1].localeCompare(b[1], 'it'));
  const campusOptions = unique(every.map((r) => [r.campusId, r.campusName]));
  const orderOptions = unique(
    every.map((r) => [r.schoolOrder, r.schoolOrder ? schoolLevelLabel(r.schoolOrder) : null]),
  );
  const classOptions = unique(every.map((r) => [r.classGroupId, r.className]));
  const done = () => {
    setModal(null);
    void reload();
  };

  return (
    <>
      <PageHead
        title={campaign.title}
        subtitle={`${campaign.templateName} · ${DELIVERY_AUDIENCE_LABELS[campaign.audience] ?? ''} · entro il ${formatDate(campaign.deadline)}`}
        aside={
          <div className="stats">
            <Stat label="Consegnati" value={campaign.counts.delivered} />
            <Stat
              label="In ritardo"
              value={campaign.counts.overdue}
              tone={campaign.counts.overdue > 0 ? 'red' : undefined}
            />
            <Stat label="Consegnati in ritardo" value={campaign.counts.delivered_late} />
            <Stat
              label="Restituiti"
              value={campaign.counts.returned}
              tone={campaign.counts.returned > 0 ? 'amber' : undefined}
            />
            <Stat label="Da consegnare" value={campaign.counts.pending} />
          </div>
        }
      />
      <p>
        <Link href="/segreteria/consegne">Tutte le consegne</Link> ·{' '}
        <span className={`tag ${status?.tone ?? ''}`}>{status?.label ?? campaign.status}</span>
        {campaign.proposedDeadline && campaign.proposedDeadline !== campaign.deadline ? (
          <span className="label">
            {' '}
            · il modello proponeva il {formatDate(campaign.proposedDeadline)}
          </span>
        ) : null}
      </p>
      {campaign.cancellation ? (
        <p className="callout red">Annullata: {campaign.cancellation.reason}</p>
      ) : null}
      {campaign.note ? <p className="label">{campaign.note}</p> : null}
      <Block
        title="Chi ha consegnato"
        hint={`${rows.length} documenti`}
        action={
          <>
            <button
              type="button"
              className="btn small line"
              onClick={() =>
                void download(
                  `/delivery-campaigns/${id}/export${query ? `?${query}` : ''}`,
                  'consegne.csv',
                )
              }
            >
              Esporta CSV
            </button>
            {open ? (
              <>
                <button
                  type="button"
                  className="btn small line"
                  onClick={() => setModal({ kind: 'deadline' })}
                >
                  Cambia la scadenza
                </button>
                <button
                  type="button"
                  className="btn small line"
                  onClick={async () => {
                    if (
                      await toast.run(
                        () => call(`/delivery-campaigns/${id}/close`, { method: 'POST', body: {} }),
                        'Consegna chiusa',
                      )
                    )
                      void reload();
                  }}
                >
                  Chiudi la consegna
                </button>
                <button
                  type="button"
                  className="btn small danger"
                  onClick={() => setModal({ kind: 'cancel' })}
                >
                  Annulla la consegna
                </button>
              </>
            ) : null}
          </>
        }
      >
        <div className="form-row" style={{ marginTop: 12 }}>
          <SelectField
            label="Plesso"
            value={filters.campusId}
            onChange={(v) => setFilters({ ...filters, campusId: v })}
            options={[[ALL, 'Tutti'] as const, ...campusOptions]}
          />
          <SelectField
            label="Ordine di scuola"
            value={filters.schoolOrder}
            onChange={(v) => setFilters({ ...filters, schoolOrder: v })}
            options={[[ALL, 'Tutti'] as const, ...orderOptions]}
          />
          <SelectField
            label="Classe"
            value={filters.classGroupId}
            onChange={(v) => setFilters({ ...filters, classGroupId: v })}
            options={[[ALL, 'Tutte'] as const, ...classOptions]}
          />
        </div>
        {rows.length === 0 ? (
          <Empty title="Nessun documento atteso qui.">
            Cambia i filtri, o controlla le cattedre e i coordinatori delle classi della consegna.
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Classe</th>
                  <th scope="col">Materia</th>
                  <th scope="col">Chi consegna</th>
                  <th scope="col">Stato</th>
                  <th scope="col">Consegnato il</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const state = DELIVERY_STATE_LABELS[r.state];
                  const who =
                    `${r.className ?? ''} ${r.subjectName ?? ''} ${r.personName ?? ''}`.trim();
                  return (
                    <tr key={r.objectId}>
                      <th scope="row">{r.className ?? '—'}</th>
                      <td>{r.subjectName ?? '—'}</td>
                      <td>{r.personName ?? <span className="label">nessun coordinatore</span>}</td>
                      <td>
                        <span className={`tag ${state?.tone ?? ''}`}>
                          {state?.label ?? r.state}
                        </span>
                        {r.returnReason ? <div className="label">{r.returnReason}</div> : null}
                      </td>
                      <td className="num">
                        {r.deliveredOn
                          ? `${formatDate(r.deliveredOn)} ${r.channel === 'paper' ? '(su carta)' : '(nel registro)'}`
                          : '—'}
                      </td>
                      <td className="r">
                        {open && paperTaken && r.channel !== 'register' ? (
                          r.paper ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Annulla la consegna su carta: ${who}`}
                              onClick={() => setModal({ kind: 'cancel-paper', row: r })}
                            >
                              Annulla la carta
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn small line"
                              aria-label={`Consegnato su carta: ${who}`}
                              onClick={() => setModal({ kind: 'paper', row: r })}
                            >
                              Su carta
                            </button>
                          )
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
        )}
        {!paperTaken ? (
          <p className="label">
            Il modello si consegna solo nel registro: la carta non è prevista.
          </p>
        ) : null}
      </Block>
      {modal?.kind === 'paper' ? (
        <PaperDialog campaignId={id} row={modal.row} onClose={() => setModal(null)} onDone={done} />
      ) : null}
      {modal?.kind === 'cancel-paper' ? (
        <CancelDialog
          title="Annulla la consegna su carta"
          hint="Resta registrata come annullata, con il motivo."
          confirm="Annulla la consegna su carta"
          onClose={() => setModal(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/delivery-campaigns/${id}/paper-deliveries/cancel`, {
                  method: 'POST',
                  body: { objectId: modal.row.objectId, reason },
                }),
              'Consegna su carta annullata',
            );
            if (ok) done();
          }}
        />
      ) : null}
      {modal?.kind === 'cancel' ? (
        <CancelDialog
          title="Annulla la consegna"
          hint="La consegna resta, segnata come annullata; i documenti già consegnati non cambiano."
          confirm="Annulla la consegna"
          onClose={() => setModal(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () => call(`/delivery-campaigns/${id}/cancel`, { method: 'POST', body: { reason } }),
              'Consegna annullata',
            );
            if (ok) done();
          }}
        />
      ) : null}
      {modal?.kind === 'deadline' ? (
        <DeadlineDialog
          campaignId={id}
          current={campaign.deadline}
          onClose={() => setModal(null)}
          onDone={done}
        />
      ) : null}
    </>
  );
}

function PaperDialog({
  campaignId,
  row,
  onClose,
  onDone,
}: {
  campaignId: string;
  row: DeliveryRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [on, setOn] = useState<string | null>(todayIso());
  return (
    <Dialog
      title={`Consegnato su carta: ${row.personName ?? row.className ?? ''}`}
      onClose={onClose}
    >
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const note = String(new FormData(e.currentTarget).get('note') ?? '');
          const ok = await toast.run(
            () =>
              call(`/delivery-campaigns/${campaignId}/paper-deliveries`, {
                method: 'POST',
                body: { objectId: row.objectId, deliveredOn: on, ...(note ? { note } : {}) },
              }),
            'Consegna su carta registrata: conta come consegnata',
          );
          if (ok) onDone();
        }}
      >
        <DateField label="Consegnato il" required value={on} onChange={setOn} max={todayIso()} />
        <label className="field">
          Nota (facoltativa)
          <input name="note" maxLength={500} />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Registra la consegna su carta
        </button>
      </form>
    </Dialog>
  );
}

function DeadlineDialog({
  campaignId,
  current,
  onClose,
  onDone,
}: {
  campaignId: string;
  current: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [deadline, setDeadline] = useState<string | null>(current);
  return (
    <Dialog title="Cambia la scadenza" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await toast.run(
            () =>
              call(`/delivery-campaigns/${campaignId}/deadline`, {
                method: 'POST',
                body: { deadline },
              }),
            'Scadenza cambiata',
          );
          if (ok) onDone();
        }}
      >
        <DateField label="Nuova scadenza" required value={deadline} onChange={setDeadline} />
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Salva la scadenza
        </button>
      </form>
    </Dialog>
  );
}
