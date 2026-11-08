'use client';

import { FilePdfIcon, PrinterIcon, SealCheckIcon } from '@phosphor-icons/react';
import {
  IssuedStaffCertificateSchema,
  PendingCertificateRequestSchema,
  type StaffCertificate,
  StaffCertificateSchema,
  StaffCertificateSettingsViewSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import {
  formatDate,
  formatInstant,
  STAFF_CERTIFICATE_FORM_LABELS,
  STAFF_CERTIFICATE_KIND_LABELS,
} from '@/lib/format';
import { SelectField } from './fields';
import { CancelDialog } from './register/hours-table';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Dialog, Empty, ErrorNote, Loading, Scroll } from './ui';
import { useLoad } from './use-load';

type Kind = 'service' | 'declaration';
type Form = 'digital' | 'paper';

/**
 * Certificates of service and declarations of a person (PERS-11), in their personal file: the
 * office issues them (protocolled, filed, sent to the person) and cancels a wrong one; the person
 * reads and downloads their own. Digital act or paper is the school's choice.
 */
export function StaffCertificatesBlock({
  userId,
  editable,
}: {
  userId: string;
  editable: boolean;
}) {
  const { call, download } = useSession();
  const toast = useToast();
  const [issuing, setIssuing] = useState(false);
  const [cancelling, setCancelling] = useState<StaffCertificate | null>(null);
  const { data, error, reload } = useLoad(
    () =>
      call(`/staff-records/${userId}/certificates`, { schema: z.array(StaffCertificateSchema) }),
    [call, userId],
  );

  return (
    <Block
      title="Certificati e dichiarazioni"
      hint={data ? `${data.length}` : undefined}
      action={
        editable ? (
          <button type="button" className="btn small accent" onClick={() => setIssuing(true)}>
            <SealCheckIcon size={14} aria-hidden="true" /> Rilascia
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : data.length === 0 ? (
        <Empty title="Nessun certificato rilasciato.">
          {editable
            ? 'Rilascia un certificato di servizio o una dichiarazione: è protocollato e mandato alla persona.'
            : 'Chiedilo dallo sportello del personale: «Certificato o dichiarazione».'}
        </Empty>
      ) : (
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Documento</th>
                <th scope="col">Forma</th>
                <th scope="col">Protocollo</th>
                <th scope="col">Rilasciato</th>
                <th scope="col" className="r">
                  Azioni
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id} className={c.cancellation ? 'muted' : undefined}>
                  <th scope="row">
                    {c.title}
                    {c.purpose ? <small> · uso: {c.purpose}</small> : null}
                    {c.cancellation ? (
                      <span className="tag" style={{ marginLeft: 6 }}>
                        Annullato: {c.cancellation.reason}
                      </span>
                    ) : null}
                  </th>
                  <td>{STAFF_CERTIFICATE_FORM_LABELS[c.form] ?? c.form}</td>
                  <td className="num">{c.protocolSignature}</td>
                  <td className="num">{formatInstant(c.issuedAt)}</td>
                  <td className="r">
                    <div className="actions">
                      <button
                        type="button"
                        className="btn ghost small"
                        onClick={() =>
                          void toast.run(
                            () =>
                              download(
                                `/staff-certificates/${c.id}/pdf`,
                                `${c.kind === 'service' ? 'certificato' : 'dichiarazione'}-${c.protocolSignature.replace('/', '-')}.pdf`,
                              ),
                            'Documento scaricato',
                          )
                        }
                      >
                        {c.form === 'paper' ? (
                          <>
                            <PrinterIcon size={14} aria-hidden="true" /> Da stampare
                          </>
                        ) : (
                          <>
                            <FilePdfIcon size={14} aria-hidden="true" /> Scarica
                          </>
                        )}
                      </button>
                      {editable && !c.cancellation ? (
                        <button
                          type="button"
                          className="btn ghost small"
                          onClick={() => setCancelling(c)}
                        >
                          Annulla
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
      {issuing ? (
        <IssueDialog
          userId={userId}
          onClose={() => setIssuing(false)}
          onDone={() => {
            setIssuing(false);
            void reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla «${cancelling.title}», prot. ${cancelling.protocolSignature}`}
          hint="Resta tra i documenti come annullato, con il motivo. La registrazione di protocollo si annulla dal protocollo."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/staff-certificates/${cancelling.id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Certificato annullato',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </Block>
  );
}

/** The office issues a certificate of service or a declaration from one of the school's models. */
function IssueDialog({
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
  const { data: settings, error } = useLoad(
    () =>
      call('/school/staff-certificate-settings', { schema: StaffCertificateSettingsViewSchema }),
    [call],
  );
  const { data: requests } = useLoad(
    () =>
      call('/staff-certificates/requests', {
        schema: z.array(PendingCertificateRequestSchema),
      }),
    [call],
  );
  const [kind, setKind] = useState<Kind>('service');
  const [form, setForm] = useState<Form | ''>('');
  const [templateKey, setTemplateKey] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [purpose, setPurpose] = useState('');
  const [requestId, setRequestId] = useState('');
  const theirs = (requests ?? []).filter((r) => r.applicantId === userId);

  function pickTemplate(key: string) {
    setTemplateKey(key);
    const t = settings?.templates.find((m) => m.key === key);
    if (t) {
      setTitle(t.title);
      setBody(t.body);
    }
  }

  async function submit() {
    if (!settings) return;
    let signature = '';
    const ok = await toast.run(async () => {
      signature = (
        await call(`/staff-records/${userId}/certificates`, {
          method: 'POST',
          schema: IssuedStaffCertificateSchema,
          body: {
            kind,
            ...(form ? { form } : {}),
            ...(purpose.trim() ? { purpose: purpose.trim() } : {}),
            ...(kind === 'declaration' ? { title: title.trim(), body: body.trim() } : {}),
            ...(requestId ? { requestId } : {}),
          },
        })
      ).protocolSignature;
    }, 'Rilasciato');
    if (ok) {
      toast.ok(`Rilasciato e mandato alla persona, protocollo ${signature}`);
      onDone();
    }
  }

  return (
    <Dialog title="Rilascia un certificato o una dichiarazione" onClose={onClose} wide>
      {error ? <ErrorNote error={error} /> : null}
      {!settings ? (
        <Loading rows={3} />
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="form-row">
            <SelectField<Kind>
              label="Documento"
              name="kind"
              value={kind}
              onChange={setKind}
              options={[
                ['service', STAFF_CERTIFICATE_KIND_LABELS.service ?? 'Certificato di servizio'],
                ['declaration', 'Dichiarazione da un modello'],
              ]}
            />
            <SelectField<Form | ''>
              label="Forma"
              name="form"
              value={form}
              onChange={setForm}
              disabled={!settings.otherFormAllowed}
              options={[
                [
                  '',
                  `Quella della scuola: ${(STAFF_CERTIFICATE_FORM_LABELS[settings.defaultForm] ?? '').toLowerCase()}`,
                ],
                ...(settings.otherFormAllowed
                  ? ([
                      ['digital', STAFF_CERTIFICATE_FORM_LABELS.digital ?? 'Documento informatico'],
                      ['paper', STAFF_CERTIFICATE_FORM_LABELS.paper ?? 'Su carta'],
                    ] as const)
                  : []),
              ]}
              hint={
                settings.otherFormAllowed
                  ? undefined
                  : 'La scuola rilascia i certificati in una sola forma (Parametri).'
              }
            />
          </div>
          {kind === 'service' ? (
            <p className="label">
              Periodi, qualifica, rapporto
              {settings.includeHours ? ' e ore settimanali' : ''} vengono dallo stato giuridico del
              fascicolo.
            </p>
          ) : (
            <>
              <SelectField
                label="Modello"
                name="template"
                value={templateKey}
                onChange={pickTemplate}
                options={[
                  [
                    '',
                    settings.templates.length
                      ? 'Scegli un modello'
                      : 'Nessun modello: scrivi il testo',
                  ],
                  ...settings.templates.map((t) => [t.key, t.title] as const),
                ]}
              />
              <label className="field">
                Titolo
                <input
                  name="title"
                  required
                  minLength={3}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label className="field">
                Testo
                <textarea
                  name="body"
                  rows={6}
                  required
                  minLength={10}
                  maxLength={5000}
                  aria-describedby="declaration-placeholders"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </label>
              <p id="declaration-placeholders" className="label">
                Il registro sostituisce {'{name}'}, {'{qualification}'}, {'{employment}'},{' '}
                {'{competitionClass}'}, {'{serviceStart}'}, {'{weeklyHours}'}, {'{school}'},{' '}
                {'{date}'} con i dati del fascicolo.
              </p>
            </>
          )}
          <label className="field">
            Uso (facoltativo)
            <input
              name="purpose"
              maxLength={300}
              placeholder="Per esempio: domanda di mutuo"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            />
          </label>
          {theirs.length > 0 ? (
            <SelectField
              label="Risponde alla richiesta"
              name="requestId"
              value={requestId}
              onChange={setRequestId}
              options={[
                ['', 'Nessuna richiesta'],
                ...theirs.map(
                  (r) =>
                    [
                      r.id,
                      `Prot. ${r.protocolSignature} del ${formatDate(r.submittedAt.slice(0, 10))}${r.reason ? `: ${r.reason}` : ''}`,
                    ] as const,
                ),
              ]}
            />
          ) : null}
          <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
            Rilascia e protocolla
          </button>
        </form>
      )}
    </Dialog>
  );
}

/**
 * The requests of certificates at the desk waiting for the office of the personnel: each opens
 * the person's file, where the certificate is issued in answer to it.
 */
export function CertificateRequestsBlock() {
  const { call } = useSession();
  const { data, error, reload } = useLoad(
    () =>
      call('/staff-certificates/requests', {
        schema: z.array(PendingCertificateRequestSchema),
      }),
    [call],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={2} />;
  return (
    <Block title="Certificati richiesti" hint={`${data.length}`}>
      {data.length === 0 ? (
        <p className="empty">
          Nessuna richiesta di certificato in attesa. Quelle nuove arrivano qui dallo sportello.
        </p>
      ) : (
        <ul className="plain todo-list">
          {data.map((r) => (
            <li key={r.id} className="todo">
              <div className="what">
                {r.applicantName}
                <small>
                  Prot. {r.protocolSignature}, {formatInstant(r.submittedAt)}
                  {r.reason ? ` · ${r.reason}` : ''}
                </small>
              </div>
              <Link className="btn small accent" href={`/segreteria/personale/${r.applicantId}`}>
                Rilascia dal fascicolo
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}
