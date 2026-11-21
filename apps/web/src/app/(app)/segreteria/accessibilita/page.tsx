'use client';

import {
  AccessibilityLinksSchema,
  type AccessibilityReport,
  AccessibilityReportListSchema,
  AccessibilitySettingsSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { accessibilityPageOf } from '@/components/accessibility-footer';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, PageState } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatInstant } from '@/lib/format';

/**
 * Accessibility of the school for the presidenza (A11Y-16, Legge 4/2004): the address of the
 * statement published on form.agid.gov.it and the contact for the reports (a group of criteria of
 * the school), then the reports of barriers with the days left of the 30 and the answer, once.
 */
export default function AccessibilityAdminPage() {
  const { can } = useSession();
  if (!can.presidenza)
    return (
      <PageState
        title="Accessibilità"
        error="La dichiarazione di accessibilità e le segnalazioni sono della presidenza."
        status={403}
      />
    );
  return (
    <>
      <PageHead
        title="Accessibilità"
        subtitle="La dichiarazione della scuola e le segnalazioni di chi trova una barriera"
      />
      <SettingsBlock />
      <ReportsBlock />
    </>
  );
}

function SettingsBlock() {
  const { call, schoolCode } = useSchoolCode();
  const toast = useToast();
  const { data, error, status, reload } = useLoad(
    () => call('/school/accessibility-settings', { schema: AccessibilitySettingsSchema }),
    [call],
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const text = (name: string) => String(f.get(name) ?? '').trim() || null;
    const body = { statementUrl: text('statementUrl'), contactEmail: text('contactEmail') };
    const ok = await toast.run(
      () => call('/school/accessibility-settings', { method: 'POST', body }),
      'Dati di accessibilità salvati',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Dichiarazione e contatto"
      hint="Ogni pagina del registro li collega: l’accesso, il menu, l’albo e le altre pagine pubbliche"
    >
      {error ? <ErrorNote error={error} status={status} retry={reload} /> : null}
      {!data ? (
        error ? null : (
          <Loading rows={2} />
        )
      ) : (
        <form key={JSON.stringify(data)} className="form" style={{ marginTop: 12 }} onSubmit={save}>
          {!data.statementUrl ? (
            <p className="callout accent">
              Manca la dichiarazione di accessibilità. La scuola la compila su form.agid.gov.it
              entro il 23 settembre di ogni anno e pubblica gli obiettivi di accessibilità entro il
              31 marzo; poi copia qui l’indirizzo della dichiarazione.
            </p>
          ) : null}
          <label className="field">
            Indirizzo della dichiarazione su form.agid.gov.it
            <input
              name="statementUrl"
              type="url"
              maxLength={500}
              defaultValue={data.statementUrl ?? ''}
              placeholder="https://form.agid.gov.it/view/…"
              aria-describedby="statement-hint"
            />
          </label>
          <p id="statement-hint" className="label">
            Le Linee guida AgID chiedono che ogni pagina del servizio colleghi la dichiarazione.
          </p>
          <label className="field">
            Email per le segnalazioni
            <input
              name="contactEmail"
              type="email"
              maxLength={200}
              defaultValue={data.contactEmail ?? ''}
              aria-describedby="contact-hint"
            />
          </label>
          <p id="contact-hint" className="label">
            Compare accanto al modulo delle segnalazioni
            {schoolCode ? (
              <>
                {' '}
                (<Link href={accessibilityPageOf(schoolCode)}>pagina pubblica</Link>)
              </>
            ) : null}
            . Le segnalazioni arrivano comunque qui.
          </p>
          <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}

function ReportsBlock() {
  const { call, personName } = useSession();
  const toast = useToast();
  const [answering, setAnswering] = useState<AccessibilityReport | null>(null);
  const { data, error, status, reload } = useLoad(
    () => call('/accessibility-reports', { schema: AccessibilityReportListSchema }),
    [call],
  );
  const open = (data ?? []).filter((r) => r.answer === null);

  async function answer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answering) return;
    const body = { answer: String(new FormData(event.currentTarget).get('answer') ?? '') };
    const ok = await toast.run(
      () => call(`/accessibility-reports/${answering.id}/answer`, { method: 'POST', body }),
      'Risposta registrata',
    );
    if (ok) {
      setAnswering(null);
      void reload();
    }
  }

  return (
    <Block
      title="Segnalazioni"
      hint={data ? `${open.length} da rispondere · la scuola risponde entro 30 giorni` : undefined}
    >
      {error ? <ErrorNote error={error} status={status} retry={reload} /> : null}
      {!data ? (
        error ? null : (
          <Loading rows={3} />
        )
      ) : data.length === 0 ? (
        <Empty title="Nessuna segnalazione.">
          Chi trova una barriera la segnala dal collegamento «Segnala un problema di accessibilità»
          in fondo a ogni pagina.
        </Empty>
      ) : (
        <ul className="plain todo-list" style={{ marginTop: 12 }}>
          {data.map((r) => (
            <li key={r.id} className="todo">
              <div className="what">
                {r.body}
                <small>
                  Ricevuta il {formatInstant(r.createdAt)}
                  {r.page ? ` · pagina ${r.page}` : ''}
                  {r.contactEmail ? ` · ${r.contactEmail}` : ' · senza contatto'}
                </small>
                {r.answer ? (
                  <small>
                    Risposta del {r.answeredAt ? formatInstant(r.answeredAt) : '—'}
                    {r.answeredBy ? `, ${personName(r.answeredBy)}` : ''}: {r.answer}
                  </small>
                ) : null}
              </div>
              <div className="actions">
                {r.daysLeft !== null ? (
                  <>
                    <span className={`tag ${r.daysLeft <= 5 ? 'red' : 'amber'}`}>
                      {r.daysLeft > 1
                        ? `${r.daysLeft} giorni per rispondere`
                        : r.daysLeft === 1
                          ? '1 giorno per rispondere'
                          : r.daysLeft === 0
                            ? 'Scade oggi'
                            : `In ritardo di ${-r.daysLeft} giorni`}
                    </span>
                    <button
                      type="button"
                      className="btn small line"
                      onClick={() => setAnswering(r)}
                      aria-label={`Rispondi alla segnalazione del ${formatInstant(r.createdAt)}`}
                    >
                      Rispondi
                    </button>
                  </>
                ) : (
                  <span className="tag green">Risposta data</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {answering ? (
        <Dialog title="Rispondi alla segnalazione" onClose={() => setAnswering(null)}>
          <form className="form" onSubmit={answer}>
            <p className="label">{answering.body}</p>
            <label className="field">
              Risposta
              <textarea name="answer" required maxLength={4000} rows={5} />
            </label>
            <p className="label">
              La risposta resta nel registro con la data e il tuo nome e non si riscrive
              {answering.contactEmail
                ? `; mandala anche a ${answering.contactEmail}, che aspetta la risposta.`
                : '.'}
            </p>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra la risposta
            </button>
          </form>
        </Dialog>
      ) : null}
    </Block>
  );
}

/** The session and the school's codice meccanografico, for the link to the public page. */
function useSchoolCode() {
  const { call } = useSession();
  const { data } = useLoad(
    () => call('/accessibility', { schema: AccessibilityLinksSchema }),
    [call],
  );
  return { call, schoolCode: data?.school.ministryCode ?? null };
}
