'use client';

import {
  ADOPTION_KINDS,
  type Adoption,
  AdoptionSchema,
  BodySchema,
  DeliberationSchema,
  NamedSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { ADOPTION_KIND_LABELS, euro, formatDate, todayIso } from '@/lib/format';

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
  const { call, can } = useSession();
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
            <label className="label actions">
              Anno
              <select
                className="input small"
                style={{ width: 'auto' }}
                value={year?.id ?? ''}
                onChange={(e) => setYearId(e.target.value)}
              >
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.label}
                  </option>
                ))}
              </select>
            </label>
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
                            {ADOPTION_KIND_LABELS[b.kind]}
                            {b.required ? '' : ', consigliato'}
                          </div>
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
                    isbn: s('isbn'),
                    title: s('title'),
                    authors: s('authors'),
                    publisher: s('publisher'),
                    ...(price ? { priceCents: Math.round(Number(price) * 100) } : {}),
                    required: f.get('required') === 'on',
                  },
                }),
              'Libro proposto: lo delibera il collegio',
            )
          )
            onDone();
        }}
      >
        <div className="form-row">
          <label className="field">
            Anno di corso
            <select name="level">
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>
                  {l}ª
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Sezione
            <input name="section" required maxLength={10} placeholder="B" />
          </label>
          <label className="field">
            Indirizzo
            <select name="courseId" defaultValue="">
              <option value="">–</option>
              {(courses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            Materia
            <select name="subjectId" required>
              {(directory?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Tipo
            <select name="kind">
              {ADOPTION_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ADOPTION_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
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
          <label className="field">
            Prezzo in euro
            <input name="price" inputMode="decimal" />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" name="required" defaultChecked /> Obbligatorio (non solo
          consigliato)
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Proponi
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
          <label className="field">
            Decisione
            <select name="status">
              <option value="approved">Adottato</option>
              <option value="rejected">Non adottato</option>
            </select>
          </label>
          <label className="field">
            Deciso il
            <input type="date" name="decidedOn" required defaultValue={today} max={today} />
          </label>
        </div>
        <label className="field">
          Delibera del collegio nel registro
          <select name="deliberationId" defaultValue="">
            <option value="">–</option>
            {(data ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.reference}: {d.title} ({formatDate(d.meetingDate)})
              </option>
            ))}
          </select>
        </label>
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
