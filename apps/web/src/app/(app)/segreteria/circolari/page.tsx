'use client';

import {
  ADHESION_KINDS,
  AdhesionsSchema,
  type CircularDraft,
  CircularDraftSchema,
  CommunicationSchema,
  CreatedResponseSchema,
  PublishedCircularSchema,
  ReceiptsSchema,
  RemindedSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { AudienceFields, audienceOf, describeAudience } from '@/components/audience';
import { DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import {
  Block,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  Meter,
  PageHead,
  Scroll,
  Stat,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import {
  ADHESION_CHOICE_LABELS,
  ADHESION_KIND_LABELS,
  formatDate,
  formatInstant,
  plural,
} from '@/lib/format';
import { CircularSheetPrint } from './circular-sheet';
import { PaperAdhesionForm, PaperReadsForm, PaperReadsList, SheetScan } from './paper-records';
import { PaperSettingsBlock } from './paper-settings-block';

/**
 * Circolari: the office drafts, the principal signs and publishes (which numbers them), then the
 * read receipts and the adhesions of the personnel, with who is missing and a reminder. Between
 * paper and register (HYB-3): the printable sheet, «firmato sul foglio», the adhesions collected
 * on paper, the scan of the signed sheet, and where the school takes them.
 */
export default function CircularsPage() {
  const { call, can, className } = useSession();
  const toast = useToast();
  const { year, error: yearError } = useCurrentYear();
  const [writing, setWriting] = useState(false);
  const [openDraft, setOpenDraft] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ id: string; kind: 'receipts' | 'adhesions' } | null>(null);
  // The sheet to print: a new `at` prints again.
  const [printing, setPrinting] = useState<{ id: string; at: number } | null>(null);
  const mayDraft = can.has('circulars.draft');
  const maySign = can.has('circulars.sign');
  const { data, error, reload } = useLoad(async () => {
    const [drafts, published] = await Promise.all([
      call('/circulars/drafts', { schema: z.array(CircularDraftSchema) }),
      year
        ? call(`/circulars?schoolYearId=${year.id}`, { schema: z.array(CommunicationSchema) })
        : Promise.resolve([]),
    ]);
    return { drafts: drafts.filter((d) => !d.cancellation), published };
  }, [call, year?.id]);

  if (error || yearError) return <ErrorNote error={error ?? yearError ?? ''} retry={reload} />;
  if (!data) return <Loading />;
  const draft = data.drafts.find((d) => d.id === openDraft) ?? data.drafts[0] ?? null;
  const published = [...data.published].sort((a, b) => (b.number ?? 0) - (a.number ?? 0));

  return (
    <>
      <PageHead
        title="Circolari"
        subtitle={
          year
            ? `Anno ${year.label}: la segreteria scrive, il dirigente firma e pubblica, il registro numera`
            : 'Crea prima l’anno scolastico in «Anno e periodi».'
        }
        aside={
          <div className="actions">
            <div className="stats">
              <Stat
                label="In firma"
                value={data.drafts.length}
                tone={data.drafts.length ? 'amber' : undefined}
              />
              <Stat label="Pubblicate" value={published.length} />
            </div>
            {mayDraft ? (
              <button type="button" className="btn" onClick={() => setWriting(true)}>
                Nuova circolare
              </button>
            ) : null}
          </div>
        }
      />

      <div className="cols">
        <div className="wide">
          <Block
            title="In attesa di firma"
            hint={data.drafts.length ? `${data.drafts.length}` : undefined}
          >
            {data.drafts.length === 0 ? (
              <Empty title="Nessuna bozza.">
                {mayDraft
                  ? 'Scrivi una circolare con «Nuova circolare»: il dirigente la firma e la pubblica.'
                  : 'Le bozze della segreteria compaiono qui per la firma.'}
              </Empty>
            ) : (
              <>
                {data.drafts.length > 1 ? (
                  <fieldset className="tabs" style={{ marginTop: 12 }}>
                    <legend className="sr-only">Bozza da vedere</legend>
                    {data.drafts.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        aria-pressed={draft?.id === d.id}
                        onClick={() => setOpenDraft(d.id)}
                      >
                        {d.title}
                      </button>
                    ))}
                  </fieldset>
                ) : null}
                {draft ? (
                  <DraftView
                    draft={draft}
                    audience={describeAudience(draft.audience, className)}
                    maySign={maySign}
                    onPublished={() => void reload()}
                  />
                ) : null}
              </>
            )}
          </Block>

          <Block title="Pubblicate" hint={year ? `Anno ${year.label}` : undefined}>
            {published.length === 0 ? (
              <Empty title="Nessuna circolare pubblicata quest’anno.">
                Una circolare compare qui con il suo numero appena il dirigente la firma.
              </Empty>
            ) : (
              <Scroll>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col" className="num">
                        N.
                      </th>
                      <th scope="col">Circolare</th>
                      <th scope="col">Pubblicata</th>
                      <th scope="col">Presa visione</th>
                      <th scope="col" className="r">
                        Azioni
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {published.map((c) => (
                      <tr key={c.id} className={c.cancellation ? 'cancelled' : undefined}>
                        <td className="num">{c.number}</td>
                        <th scope="row">
                          <Link href={`/comunicazioni/${c.id}`}>{c.title}</Link>
                          {c.cancellation ? (
                            <div className="label">Ritirata: {c.cancellation.reason}</div>
                          ) : null}
                          {c.adhesion ? (
                            <div className="label">
                              Adesione: {ADHESION_KIND_LABELS[c.adhesion.kind]}
                              {c.adhesion.dueOn ? ` entro il ${formatDate(c.adhesion.dueOn)}` : ''}
                            </div>
                          ) : null}
                        </th>
                        <td className="num">{formatInstant(c.publishedAt)}</td>
                        <td>
                          {c.ackDueOn ? `Entro il ${formatDate(c.ackDueOn)}` : 'Senza scadenza'}
                        </td>
                        <td className="r" style={{ whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn small line"
                            aria-label={`Chi manca: circolare n. ${c.number}`}
                            onClick={() => setDetail({ id: c.id, kind: 'receipts' })}
                          >
                            Chi manca
                          </button>{' '}
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Stampa il foglio firme: circolare n. ${c.number}`}
                            onClick={() => setPrinting({ id: c.id, at: Date.now() })}
                          >
                            Foglio
                          </button>{' '}
                          {c.adhesion ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Adesioni: circolare n. ${c.number}`}
                              onClick={() => setDetail({ id: c.id, kind: 'adhesions' })}
                            >
                              Adesioni
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            )}
          </Block>
        </div>
        <div>
          <PaperSettingsBlock />
        </div>
      </div>
      {printing ? <CircularSheetPrint key={printing.at} id={printing.id} /> : null}

      {writing && mayDraft ? (
        <Dialog title="Nuova circolare" wide onClose={() => setWriting(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const ackDueOn = String(f.get('ackDueOn') ?? '');
              const adhesionKind = String(f.get('adhesionKind') ?? '');
              const adhesionDueOn = String(f.get('adhesionDueOn') ?? '');
              let id = '';
              const ok = await toast.run(async () => {
                id = (
                  await call('/circulars', {
                    method: 'POST',
                    schema: CreatedResponseSchema,
                    body: {
                      title: String(f.get('title')).trim(),
                      body: String(f.get('body')).trim(),
                      audience: audienceOf(f),
                      ...(ackDueOn ? { ackDueOn } : {}),
                      ...(adhesionKind
                        ? {
                            adhesion: {
                              kind: adhesionKind,
                              ...(adhesionDueOn ? { dueOn: adhesionDueOn } : {}),
                            },
                          }
                        : {}),
                    },
                  })
                ).id;
              }, 'Bozza salvata: ora la firma il dirigente');
              if (ok) {
                setWriting(false);
                setOpenDraft(id);
                void reload();
              }
            }}
          >
            <AudienceFields
              scopes={['school', 'class', 'campus', 'people']}
              defaultRoles={['teacher', 'guardian', 'student']}
            />
            <label className="field">
              Oggetto
              <input name="title" required minLength={3} maxLength={200} />
            </label>
            <label className="field">
              Testo
              <textarea name="body" required maxLength={20000} style={{ minHeight: 200 }} />
            </label>
            <div className="form-row">
              <DateField label="Presa visione entro (facoltativo)" name="ackDueOn" />
              <SelectField
                label="Adesione del personale"
                name="adhesionKind"
                defaultValue=""
                options={[
                  ['', 'Nessuna'],
                  ...ADHESION_KINDS.map((k) => [k, ADHESION_KIND_LABELS[k] ?? k] as const),
                ]}
              />
              <DateField
                label="Adesione entro (per uno sciopero, 4 giorni se vuoto)"
                name="adhesionDueOn"
              />
            </div>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Invia al dirigente per la firma
            </button>
          </form>
        </Dialog>
      ) : null}
      {detail?.kind === 'receipts' ? (
        <ReceiptsDialog
          id={detail.id}
          withdrawn={Boolean(published.find((c) => c.id === detail.id)?.cancellation)}
          strike={published.find((c) => c.id === detail.id)?.adhesion?.kind === 'strike'}
          onPrint={() => setPrinting({ id: detail.id, at: Date.now() })}
          onClose={() => setDetail(null)}
        />
      ) : null}
      {detail?.kind === 'adhesions' ? (
        <AdhesionsDialog
          id={detail.id}
          choices={published.find((c) => c.id === detail.id)?.adhesion?.choices ?? []}
          withdrawn={Boolean(published.find((c) => c.id === detail.id)?.cancellation)}
          onClose={() => setDetail(null)}
        />
      ) : null}
    </>
  );
}

/** The draft as it will be published, its settings and the procedure. */
function DraftView({
  draft,
  audience,
  maySign,
  onPublished,
}: {
  draft: CircularDraft;
  audience: string;
  maySign: boolean;
  onPublished: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  return (
    <div className="cols" style={{ marginTop: 12 }}>
      <div className="wide">
        <h3 style={{ fontSize: 17, fontWeight: 600 }}>{draft.title}</h3>
        <dl className="props">
          <dt>Destinatari</dt>
          <dd>{audience}</dd>
          <dt>Numero</dt>
          <dd>Assegnato alla firma, in ordine nell’anno</dd>
          <dt>Presa visione</dt>
          <dd>{draft.ackDueOn ? `Entro il ${formatDate(draft.ackDueOn)}` : 'Senza scadenza'}</dd>
          <dt>Adesione</dt>
          <dd>
            {draft.adhesion
              ? `${ADHESION_KIND_LABELS[draft.adhesion.kind]}${draft.adhesion.dueOn ? `, entro il ${formatDate(draft.adhesion.dueOn)}` : ''}`
              : 'Non richiesta'}
          </dd>
        </dl>
        <div className="doc" style={{ marginTop: 16 }}>
          {draft.body}
        </div>
      </div>
      <div>
        <h3 className="label" style={{ marginTop: 12, fontWeight: 600 }}>
          Iter
        </h3>
        <ol className="steps">
          <li className="done">
            <span className="n" aria-hidden="true">
              ✓
            </span>
            <div>
              Redatta<span className="sr-only">: fatto</span>
              <small>
                {draft.authorName}, {formatInstant(draft.createdAt)}
              </small>
            </div>
          </li>
          <li className="cur">
            <span className="n" aria-hidden="true">
              2
            </span>
            <div>
              Firma del dirigente<span className="sr-only">: in corso</span>
              <small>Con la firma riceve il numero ed è pubblicata</small>
            </div>
          </li>
          <li>
            <span className="n" aria-hidden="true">
              3
            </span>
            <div>
              Numero, protocollo e pubblicazione
              <small>Il numero è automatico; il protocollo si registra in «Protocollo»</small>
            </div>
          </li>
          <li>
            <span className="n" aria-hidden="true">
              4
            </span>
            <div>
              Prese visione e adesioni
              <small>Con l’elenco di chi manca e il sollecito</small>
            </div>
          </li>
        </ol>
        {maySign ? (
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const ackDueOn = String(f.get('ackDueOn') ?? '');
              const adhesionDueOn = String(f.get('adhesionDueOn') ?? '');
              let number = 0;
              const ok = await toast.run(async () => {
                number = (
                  await call(`/circulars/${draft.id}/publish`, {
                    method: 'POST',
                    schema: PublishedCircularSchema,
                    body: {
                      ...(ackDueOn ? { ackDueOn } : {}),
                      ...(adhesionDueOn ? { adhesionDueOn } : {}),
                    },
                  })
                ).number;
              }, 'Circolare firmata e pubblicata');
              if (ok) {
                toast.ok(`Circolare n. ${number} firmata e pubblicata`);
                onPublished();
              }
            }}
          >
            <DateField
              label="Presa visione entro"
              name="ackDueOn"
              defaultValue={draft.ackDueOn ?? ''}
            />
            {draft.adhesion ? (
              <DateField
                label="Adesione entro"
                name="adhesionDueOn"
                defaultValue={draft.adhesion.dueOn ?? ''}
              />
            ) : null}
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Firma e pubblica
            </button>
          </form>
        ) : (
          <p className="label">La firma il dirigente: la circolare resta qui fino ad allora.</p>
        )}
      </div>
    </div>
  );
}

function ReceiptsDialog({
  id,
  withdrawn,
  strike,
  onPrint,
  onClose,
}: {
  id: string;
  withdrawn: boolean;
  /** A strike's sheet carries who strikes: its scan is for who manages the personnel only. */
  strike: boolean;
  onPrint: () => void;
  onClose: () => void;
}) {
  const { call, can } = useSession();
  const toast = useToast();
  const mayScan = !strike || can.has('staff.admin');
  const [unmarking, setUnmarking] = useState<{ userId: string; name: string } | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/communications/${id}/receipts`, { schema: ReceiptsSchema }),
    [call, id],
  );
  if (unmarking)
    return (
      <CancelDialog
        title={`Annulla «firmato sul foglio» di ${unmarking.name}`}
        hint="Resta nel registro come annullata, con il motivo; torna tra chi deve prendere visione."
        confirm="Annulla la registrazione"
        onClose={() => setUnmarking(null)}
        onConfirm={async (reason) => {
          const ok = await toast.run(
            () =>
              call(`/communications/${id}/paper-reads/${unmarking.userId}/cancel`, {
                method: 'POST',
                body: { reason },
              }),
            'Registrazione annullata',
          );
          if (ok) {
            setUnmarking(null);
            void reload();
          }
        }}
      />
    );
  const paper = data ? data.channel !== 'register' : false;
  return (
    <Dialog title="Presa visione" onClose={onClose}>
      {error ? <ErrorNote error={error} /> : null}
      {!data ? (
        <Loading />
      ) : (
        <div className="stack">
          <p>
            <strong className="num">{data.read}</strong> su {data.total} hanno preso visione
            {data.ackDueOn
              ? `; scadenza ${formatDate(data.ackDueOn)}${data.pastDue ? ', passata' : ''}`
              : ''}
            .
          </p>
          <Meter
            ratio={data.total ? data.read / data.total : 0}
            tone={data.pastDue ? 'red' : undefined}
          />
          <div className="stats">
            <Stat label="Nel registro" value={data.readInRegister} />
            <Stat label="Sul foglio" value={data.readOnPaper} />
            <Stat label="Mancano" value={data.unread} tone={data.unread ? 'amber' : undefined} />
          </div>
          <div className="actions">
            <button type="button" className="btn small line" onClick={onPrint}>
              {paper ? 'Stampa il foglio firme' : 'Stampa l’elenco'}
            </button>
          </div>
          {data.missing.length === 0 ? (
            <p className="label">Hanno preso visione tutti.</p>
          ) : (
            <>
              <h3 className="label" style={{ fontWeight: 600 }}>
                Mancano ({data.missing.length})
              </h3>
              {paper && !withdrawn ? (
                <PaperReadsForm id={id} missing={data.missing} onRecorded={() => void reload()} />
              ) : (
                <Scroll label="Chi manca" style={{ maxHeight: 280, overflowY: 'auto' }}>
                  <ul className="plain stack tight">
                    {data.missing.map((m) => (
                      <li key={m.userId}>{m.displayName}</li>
                    ))}
                  </ul>
                </Scroll>
              )}
              <button
                type="button"
                className="btn accent"
                style={{ width: 'fit-content' }}
                onClick={async () => {
                  try {
                    const r = await call(`/communications/${id}/remind`, {
                      method: 'POST',
                      body: {},
                      schema: RemindedSchema,
                    });
                    toast.ok(`Sollecito inviato a ${plural(r.notified, 'persona', 'persone')}`);
                  } catch (e) {
                    toast.error(e);
                  }
                }}
              >
                Sollecita chi manca
              </button>
            </>
          )}
          <PaperReadsList
            recipients={data.recipients}
            onCancel={(userId, name) => setUnmarking({ userId, name })}
          />
          {paper && mayScan ? <SheetScan id={id} /> : null}
          {paper && !mayScan ? (
            <p className="label">
              La scansione del foglio dello sciopero la allega l’ufficio del personale.
            </p>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}

function AdhesionsDialog({
  id,
  choices,
  withdrawn,
  onClose,
}: {
  id: string;
  choices: readonly string[];
  withdrawn: boolean;
  onClose: () => void;
}) {
  const { call } = useSession();
  const { data, error, reload } = useLoad(
    () => call(`/communications/${id}/adhesions`, { schema: AdhesionsSchema }),
    [call, id],
  );
  return (
    <Dialog title="Adesioni del personale" onClose={onClose}>
      {error ? <ErrorNote error={error} /> : null}
      {!data ? (
        <Loading />
      ) : (
        <div className="stack">
          <p className="label">
            {ADHESION_KIND_LABELS[data.kind]}
            {data.dueOn ? `, risposte entro il ${formatDate(data.dueOn)}` : ''}
            {data.closed ? ': termine scaduto' : ''}
          </p>
          <div className="stats">
            <Stat label="Aderiscono" value={data.summary.join} />
            <Stat label="Non aderiscono" value={data.summary.notJoin} />
            <Stat label="Non hanno deciso" value={data.summary.undecided} />
            <Stat
              label="Senza risposta"
              value={data.summary.noAnswer}
              tone={data.summary.noAnswer ? 'amber' : undefined}
            />
          </div>
          {data.channel !== 'register' ? (
            <p className="label">
              Nel registro: {data.byChannel.register.join} aderiscono,{' '}
              {data.byChannel.register.notJoin} no, {data.byChannel.register.undecided} da decidere.
              Sul foglio: {data.byChannel.paper.join} aderiscono, {data.byChannel.paper.notJoin} no,{' '}
              {data.byChannel.paper.undecided} da decidere.
            </p>
          ) : null}
          <Scroll style={{ maxHeight: 300 }}>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Persona</th>
                  <th scope="col">Risposta</th>
                </tr>
              </thead>
              <tbody>
                {data.recipients.map((r) => (
                  <tr key={r.userId}>
                    <th scope="row">{r.displayName}</th>
                    <td>
                      {r.choice ? (
                        <>
                          {`${ADHESION_CHOICE_LABELS[r.choice]}${r.answeredAt ? `, ${formatInstant(r.answeredAt)}` : ''}`}
                          {r.where === 'paper' ? (
                            <>
                              {' '}
                              <span className="tag ink">sul foglio</span>
                            </>
                          ) : null}
                        </>
                      ) : (
                        <span className="tag amber">Nessuna risposta</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
          {!withdrawn ? (
            <PaperAdhesionForm
              id={id}
              data={data}
              choices={choices}
              onRecorded={() => void reload()}
            />
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
