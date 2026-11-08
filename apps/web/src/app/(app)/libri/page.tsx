'use client';

import { DownloadSimpleIcon, LinkIcon } from '@phosphor-icons/react';
import {
  ADOPTION_KINDS,
  type Adoption,
  AdoptionSchema,
  BodySchema,
  DeliberationSchema,
  NamedSchema,
  TEXTBOOK_FORMATS,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { PublicLink } from '@/components/public-link';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import {
  ADOPTION_KIND_LABELS,
  euro,
  formatDate,
  TEXTBOOK_FORMAT_LABELS,
  todayIso,
} from '@/lib/format';
import { CostsBlock } from './costs-block';

const STATUS: Record<string, [string, string]> = {
  proposed: ['Proposto', 'amber'],
  approved: ['Adottato', 'green'],
  rejected: ['Non adottato', 'red'],
};

/**
 * Libri di testo: teachers propose new adoptions and confirmations (ISBN checked by the API), the
 * teachers' board decides them with a deliberation; the booklist of each class follows.
 */
export default function TextbooksPage() {
  const { call, can, download } = useSession();
  const toast = useToast();
  const { years } = useCurrentYear();
  const today = todayIso();
  // Books are chosen for the next year: default to the latest year, the one being prepared.
  const target = [...years].sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0] ?? null;
  const [yearId, setYearId] = useState<string | null>(null);
  const year = years.find((y) => y.id === (yearId ?? target?.id)) ?? null;
  const [proposing, setProposing] = useState(false);
  const [deciding, setDeciding] = useState<Adoption | null>(null);
  const [withdrawing, setWithdrawing] = useState<Adoption | null>(null);
  const [linking, setLinking] = useState<Adoption | null>(null);
  const { data, error, reload } = useLoad(
    () =>
      year
        ? call(`/textbook-adoptions?schoolYearId=${year.id}`, { schema: z.array(AdoptionSchema) })
        : Promise.resolve([]),
    [call, year?.id],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const live = data.filter((a) => !a.cancellation);
  const groups = [...new Set(live.map((a) => `${a.level}${a.section}`))].sort();
  const proposed = live.filter((a) => a.status === 'proposed').length;

  return (
    <>
      <PageHead
        title="Libri di testo"
        subtitle="Proposte dei docenti e delibera del collegio, per classe"
        aside={
          <div className="actions">
            <div className="stats">
              <Stat label="Da deliberare" value={proposed} tone={proposed ? 'amber' : undefined} />
            </div>
            <SelectField
              className="compact inline-label"
              label="Anno"
              value={year?.id ?? ''}
              onChange={setYearId}
              options={years.map((y) => [y.id, y.label] as const)}
            />
            {can.teacher || can.office ? (
              <button
                type="button"
                className="btn line"
                disabled={!year}
                onClick={() =>
                  year &&
                  void download(
                    `/textbook-adoptions/export?schoolYearId=${year.id}`,
                    `adozioni-${year.label.replace('/', '-')}.csv`,
                  ).catch(toast.error)
                }
              >
                <DownloadSimpleIcon size={16} aria-hidden="true" /> Esporta le adozioni
              </button>
            ) : null}
            {can.teacher || can.office ? (
              <button
                type="button"
                className="btn"
                disabled={!year}
                onClick={() => setProposing(true)}
              >
                Proponi un libro
              </button>
            ) : null}
          </div>
        }
      />
      {live.length === 0 ? (
        <Empty title="Nessun libro per quest’anno.">
          Proponi i libri delle tue classi con «Proponi un libro»: il collegio li delibera.
        </Empty>
      ) : (
        groups.map((g) => {
          const books = live.filter((a) => `${a.level}${a.section}` === g);
          const total = books
            .filter((b) => b.required && b.status !== 'rejected')
            .reduce((n, b) => n + (b.priceCents ?? 0), 0);
          return (
            <Block
              key={g}
              title={`Classe ${books[0]?.level}ª ${books[0]?.section}`}
              hint={`Obbligatori: ${euro(total)}`}
            >
              <Scroll>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Materia</th>
                      <th scope="col">Libro</th>
                      <th scope="col" className="r">
                        Prezzo
                      </th>
                      <th scope="col">Stato</th>
                      <th scope="col" className="r">
                        Azioni
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {books.map((b) => (
                      <tr key={b.id}>
                        <th scope="row">{b.subjectName}</th>
                        <td>
                          {b.title}
                          <div className="label">
                            {b.authors}, {b.publisher}. ISBN {b.isbn}.{' '}
                            {ADOPTION_KIND_LABELS[b.kind]},{' '}
                            {TEXTBOOK_FORMAT_LABELS[b.format] ?? b.format}
                            {b.required ? '' : ', consigliato'}
                          </div>
                          {b.digitalUrl ? (
                            <a
                              className="label"
                              href={b.digitalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Versione digitale
                              <span className="sr-only"> (si apre in una nuova scheda)</span>
                            </a>
                          ) : null}
                        </td>
                        <td className="r num">
                          {b.priceCents !== null ? euro(b.priceCents) : '–'}
                        </td>
                        <td>
                          <span className={`tag ${STATUS[b.status]?.[1] ?? ''}`}>
                            {STATUS[b.status]?.[0]}
                          </span>
                          {b.decisionReference ? (
                            <div className="label">{b.decisionReference}</div>
                          ) : null}
                        </td>
                        <td className="r" style={{ whiteSpace: 'nowrap' }}>
                          {b.status === 'proposed' && can.presidenza ? (
                            <button
                              type="button"
                              className="btn small line"
                              aria-label={`Decidi: ${b.title}`}
                              onClick={() => setDeciding(b)}
                            >
                              Decidi
                            </button>
                          ) : null}
                          {/* Who may withdraw (the proposer, the office) the API decides. */}
                          {b.status === 'proposed' ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Ritira la proposta: ${b.title}`}
                              onClick={() => setWithdrawing(b)}
                            >
                              Ritira
                            </button>
                          ) : null}
                          {/* Who may set it (the proposer, the subject's teachers, the office) the API decides. */}
                          {b.status !== 'rejected' && (can.teacher || can.office) ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Collegamento digitale: ${b.title}`}
                              onClick={() => setLinking(b)}
                            >
                              <LinkIcon size={14} aria-hidden="true" />
                              Collegamento
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            </Block>
          );
        })
      )}
      {year && live.length > 0 ? (
        <CostsBlock key={live.map((a) => `${a.id}${a.status}`).join()} schoolYearId={year.id} />
      ) : null}
      {can.office || can.presidenza ? <PublicLink page="libri" /> : null}
      {proposing && year ? (
        <ProposeDialog
          schoolYearId={year.id}
          onClose={() => setProposing(false)}
          onDone={() => {
            setProposing(false);
            void reload();
          }}
        />
      ) : null}
      {deciding && year ? (
        <DecideDialog
          adoption={deciding}
          schoolYearId={year.id}
          today={today}
          onClose={() => setDeciding(null)}
          onDone={() => {
            setDeciding(null);
            void reload();
          }}
        />
      ) : null}
      {linking ? (
        <DigitalLinkDialog
          adoption={linking}
          onClose={() => setLinking(null)}
          onDone={() => {
            setLinking(null);
            void reload();
          }}
        />
      ) : null}
      {withdrawing ? (
        <CancelDialog
          title={`Ritira la proposta: ${withdrawing.title}`}
          confirm="Ritira la proposta"
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/textbook-adoptions/${withdrawing.id}/withdraw`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Proposta ritirata',
              )
            ) {
              setWithdrawing(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

function ProposeDialog({
  schoolYearId,
  onClose,
  onDone,
}: {
  schoolYearId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call, directory } = useSession();
  const toast = useToast();
  const { data: courses } = useLoad(
    () => call('/courses', { schema: z.array(NamedSchema) }),
    [call],
  );
  return (
    <Dialog title="Proponi un libro" wide onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const s = (k: string) => String(f.get(k) ?? '').trim();
          const price = s('price').replace(',', '.');
          if (
            await toast.run(
              () =>
                call('/textbook-adoptions', {
                  method: 'POST',
                  body: {
                    schoolYearId,
                    level: Number(f.get('level')),
                    section: s('section'),
                    ...(s('courseId') ? { courseId: s('courseId') } : {}),
                    subjectId: s('subjectId'),
                    kind: s('kind'),
                    format: s('format'),
                    isbn: s('isbn'),
                    title: s('title'),
                    authors: s('authors'),
                    publisher: s('publisher'),
                    ...(price ? { priceCents: Math.round(Number(price) * 100) } : {}),
                    required: f.get('required') === 'on',
                    ...(s('digitalUrl') ? { digitalUrl: s('digitalUrl') } : {}),
                  },
                }),
              'Libro proposto: lo delibera il collegio',
            )
          )
            onDone();
        }}
      >
        <div className="form-row">
          <SelectField
            label="Anno di corso"
            name="level"
            defaultValue="1"
            options={[1, 2, 3, 4, 5].map((l) => [String(l), `${l}ª`] as const)}
          />
          <label className="field">
            Sezione
            <input name="section" required maxLength={10} placeholder="B" />
          </label>
          <SelectField
            label="Indirizzo"
            name="courseId"
            defaultValue=""
            options={[['', '–'], ...(courses ?? []).map((c) => [c.id, c.name] as const)]}
          />
        </div>
        <div className="form-row">
          <SelectField
            label="Materia"
            name="subjectId"
            required
            options={(directory?.subjects ?? []).map((s) => [s.id, s.name] as const)}
          />
          <SelectField
            label="Tipo"
            name="kind"
            defaultValue={ADOPTION_KINDS[0]}
            options={ADOPTION_KINDS.map((k) => [k, ADOPTION_KIND_LABELS[k] ?? k] as const)}
          />
          <label className="field">
            ISBN
            <input name="isbn" required minLength={10} maxLength={17} inputMode="numeric" />
          </label>
        </div>
        <label className="field">
          Titolo
          <input name="title" required minLength={2} maxLength={300} />
        </label>
        <div className="form-row">
          <label className="field">
            Autori
            <input name="authors" required minLength={2} maxLength={300} />
          </label>
          <label className="field">
            Editore
            <input name="publisher" required minLength={2} maxLength={200} />
          </label>
          <SelectField
            label="Formato"
            name="format"
            defaultValue={TEXTBOOK_FORMATS[0]}
            options={TEXTBOOK_FORMATS.map((f) => [f, TEXTBOOK_FORMAT_LABELS[f] ?? f] as const)}
          />
          <label className="field">
            Prezzo in euro
            <input name="price" inputMode="decimal" required />
          </label>
        </div>
        <label className="field">
          Versione digitale o piattaforma dell’editore (facoltativo)
          <input name="digitalUrl" type="url" maxLength={500} placeholder="https://" />
        </label>
        <Checkbox name="required" defaultChecked>
          Obbligatorio (non solo consigliato)
        </Checkbox>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Proponi
        </button>
      </form>
    </Dialog>
  );
}

/**
 * The link to the digital version or the publisher's platform (TXT-2): it can change after the
 * decision, as it is not part of what the board decided. Empty removes it.
 */
function DigitalLinkDialog({
  adoption,
  onClose,
  onDone,
}: {
  adoption: Adoption;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  return (
    <Dialog title={`Collegamento digitale di «${adoption.title}»`} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const url = String(new FormData(e.currentTarget).get('digitalUrl') ?? '').trim();
          if (
            await toast.run(
              () =>
                call(`/textbook-adoptions/${adoption.id}/digital-link`, {
                  method: 'POST',
                  body: { digitalUrl: url || null },
                }),
              url ? 'Collegamento salvato' : 'Collegamento tolto',
            )
          )
            onDone();
        }}
      >
        <label className="field">
          Versione digitale o piattaforma dell’editore
          <input
            name="digitalUrl"
            type="url"
            maxLength={500}
            placeholder="https://"
            defaultValue={adoption.digitalUrl ?? ''}
            aria-describedby="digital-link-hint"
          />
        </label>
        <p id="digital-link-hint" className="label">
          Studenti e famiglie lo aprono dall’elenco dei libri. Lascia vuoto per toglierlo.
        </p>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Salva
        </button>
      </form>
    </Dialog>
  );
}

function DecideDialog({
  adoption,
  schoolYearId,
  today,
  onClose,
  onDone,
}: {
  adoption: Adoption;
  schoolYearId: string;
  today: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  // The deliberations of the teachers' board of the current year and of the year of the books.
  const { data } = useLoad(async () => {
    const bodies = await call('/bodies', { schema: z.array(BodySchema) });
    const boards = bodies.filter((b) => b.kind === 'teachers_board' && !b.cancellation);
    return (
      await Promise.all(
        boards.map((b) =>
          call(`/bodies/${b.id}/deliberations`, { schema: z.array(DeliberationSchema) }).catch(
            () => [],
          ),
        ),
      )
    )
      .flat()
      .filter((d) => d.outcome === 'approved' && !d.cancellation);
  }, [call, schoolYearId]);
  return (
    <Dialog title={`Delibera su «${adoption.title}»`} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const deliberationId = String(f.get('deliberationId') ?? '');
          const reference = String(f.get('reference') ?? '').trim();
          if (
            await toast.run(
              () =>
                call(`/textbook-adoptions/${adoption.id}/decide`, {
                  method: 'POST',
                  body: {
                    status: String(f.get('status')),
                    decidedOn: String(f.get('decidedOn')),
                    ...(deliberationId ? { deliberationId } : {}),
                    ...(reference ? { reference } : {}),
                  },
                }),
              'Decisione registrata',
            )
          )
            onDone();
        }}
      >
        <div className="form-row">
          <SelectField
            label="Decisione"
            name="status"
            defaultValue="approved"
            options={[
              ['approved', 'Adottato'],
              ['rejected', 'Non adottato'],
            ]}
          />
          <DateField label="Deciso il" name="decidedOn" required defaultValue={today} max={today} />
        </div>
        <SelectField
          label="Delibera del collegio nel registro"
          name="deliberationId"
          defaultValue=""
          options={[
            ['', '–'],
            ...(data ?? []).map(
              (d) => [d.id, `${d.reference}: ${d.title} (${formatDate(d.meetingDate)})`] as const,
            ),
          ]}
        />
        <label className="field">
          Oppure il riferimento (se la delibera non è nel registro)
          <input name="reference" maxLength={300} placeholder="Delibera n. 12 del 15/05/2027" />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Registra
        </button>
      </form>
    </Dialog>
  );
}
