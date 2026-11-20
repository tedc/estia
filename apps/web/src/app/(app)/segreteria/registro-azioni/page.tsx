'use client';

import {
  type AccessLogEntry,
  AccessLogPageSchema,
  type AuditLogEntry,
  AuditLogPageSchema,
  StudentSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { Block, Empty, ErrorNote, Loading, PageHead, Scroll, Segmented } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { messageOf } from '@/lib/api';
import { formatInstant } from '@/lib/format';

type View = 'actions' | 'access';

/** The areas of the register by their action prefix; the API takes any prefix. */
const AREAS: readonly (readonly [string, string])[] = [
  ['', 'Tutte le azioni'],
  ['student_plan.', 'PEI, PDP e PFI'],
  ['plan_need.', 'Bisogni educativi (L.104, DSA)'],
  ['health_note.', 'Note sanitarie'],
  ['disciplinary_', 'Provvedimenti disciplinari'],
  ['exemption.', 'Esoneri'],
  ['attachment.', 'Allegati'],
  ['grade.', 'Voti'],
  ['attendance', 'Assenze e presenze'],
  ['audit_log.', 'Consultazioni di questo registro'],
];

const ACCESS_EVENT_LABELS: Record<string, string> = {
  sign_in: 'Accesso',
  sign_in_failed: 'Accesso non riuscito',
  identity_linked: 'Identità SPID o CIE collegata',
  password_set: 'Password impostata',
  password_link_requested: 'Link per la password chiesto',
  sign_out: 'Uscita',
};

const METHOD_LABELS: Record<string, string> = { password: 'Password', spid: 'SPID', cie: 'CIE' };

const ACTOR_KIND_LABELS: Record<string, string> = {
  human: 'Persona',
  agent: 'Assistente AI',
  system: 'Sistema',
};

/** Query string of the filters set, without the empty ones. */
function queryOf(filters: Record<string, string | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  return params.toString();
}

/**
 * The register of actions and the sign-in events (SEC-11), for the presidenza: «who opened this
 * student's PEI», who tried to sign in and failed. Read only; every consultation is itself
 * recorded, and the page says so.
 */
export default function AuditLogPage() {
  const { call, can } = useSession();
  const allowed = can.has('audit.read');
  const [view, setView] = useState<View>('actions');
  const [studentId, setStudentId] = useState('');
  const [action, setAction] = useState('');
  const [event, setEvent] = useState('');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);

  const students = useLoad(
    async () => (allowed ? call('/students', { schema: z.array(StudentSchema) }) : []),
    [call, allowed],
  );

  if (!allowed)
    return (
      <Empty title="Il registro delle azioni è della presidenza.">
        Lo consultano il dirigente e i suoi collaboratori, per rispondere a chi chiede chi ha letto
        i propri dati.
      </Empty>
    );

  const studentOptions = [
    ['', 'Tutti gli studenti'] as const,
    ...(students.data ?? [])
      .slice()
      .sort((a, b) =>
        `${a.familyName} ${a.givenName}`.localeCompare(`${b.familyName} ${b.givenName}`),
      )
      .map((s) => [s.id, `${s.familyName} ${s.givenName}`] as const),
  ];

  return (
    <>
      <PageHead
        crumbs="Amministrazione"
        title="Registro delle azioni"
        subtitle="Chi ha fatto o letto cosa, e gli accessi al registro. Ogni consultazione resta a sua volta nel registro."
      />
      <Segmented
        label="Che cosa consultare"
        value={view}
        onChange={setView}
        options={[
          ['actions', 'Azioni e letture'],
          ['access', 'Accessi'],
        ]}
      />
      <Block title="Filtri">
        <div className="actions" style={{ marginTop: 12, flexWrap: 'wrap' }}>
          {view === 'actions' ? (
            <>
              <SelectField
                label="Studente"
                value={studentId}
                onChange={setStudentId}
                options={studentOptions}
              />
              <SelectField label="Area" value={action} onChange={setAction} options={AREAS} />
            </>
          ) : (
            <SelectField
              label="Evento"
              value={event}
              onChange={setEvent}
              options={[
                ['', 'Tutti gli eventi'],
                ...Object.entries(ACCESS_EVENT_LABELS).map(([k, v]) => [k, v] as const),
              ]}
            />
          )}
          <DateField label="Dal giorno" value={from} onChange={setFrom} />
          <DateField label="Al giorno" value={to} onChange={setTo} />
        </div>
      </Block>
      {view === 'actions' ? (
        <ActionsTable query={queryOf({ studentId, action, from, to })} />
      ) : (
        <AccessTable query={queryOf({ event, from, to })} />
      )}
    </>
  );
}

/** A page at a time, newest first: «Carica altre» asks the next page with the cursor. */
function usePages<T>(
  path: string,
  load: (url: string) => Promise<{ items: T[]; nextCursor: string | null }>,
) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const next = async (after: string | null, reset: boolean) => {
    setLoading(true);
    try {
      const sep = path.includes('?') ? '&' : '?';
      const page = await load(after ? `${path}${sep}cursor=${encodeURIComponent(after)}` : path);
      setItems((old) => (reset ? page.items : [...old, ...page.items]));
      setCursor(page.nextCursor);
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setLoading(false);
    }
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new path starts from the first page.
  useEffect(() => {
    void next(null, true);
  }, [path]);
  return { items, cursor, error, loading, more: () => next(cursor, false) };
}

function ActionsTable({ query }: { query: string }) {
  const { call } = useSession();
  const pages = usePages<AuditLogEntry>(`/audit-log${query ? `?${query}` : ''}`, (url) =>
    call(url, { schema: AuditLogPageSchema }),
  );
  if (pages.error) return <ErrorNote error={pages.error} />;
  if (pages.loading && pages.items.length === 0) return <Loading />;
  if (pages.items.length === 0)
    return <Empty title="Nessuna azione trovata.">Cambia lo studente, l’area o i giorni.</Empty>;
  return (
    <Block title="Azioni e letture" hint={`${pages.items.length} righe`}>
      <Scroll>
        <table className="table">
          <caption className="sr-only">Azioni e letture, dalla più recente</caption>
          <thead>
            <tr>
              <th scope="col">Quando</th>
              <th scope="col">Chi</th>
              <th scope="col">Azione</th>
              <th scope="col">Su</th>
            </tr>
          </thead>
          <tbody>
            {pages.items.map((e) => (
              <tr key={e.id}>
                <th scope="row" style={{ whiteSpace: 'nowrap' }}>
                  {formatInstant(e.occurredAt)}
                </th>
                <td>
                  {e.actorName ?? e.actorId ?? '—'}
                  <div className="label">{ACTOR_KIND_LABELS[e.actorKind] ?? e.actorKind}</div>
                </td>
                <td>
                  <code>{e.action}</code>
                  {typeof e.details.refused === 'string' ? (
                    <div className="label">Rifiutata: {e.details.refused}</div>
                  ) : null}
                </td>
                <td>
                  {e.targetId ?? '—'}
                  {e.studentId && e.studentId !== e.targetId ? (
                    <div className="label">Studente {e.studentId}</div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      {pages.cursor ? (
        <div className="actions" style={{ marginTop: 12 }}>
          <button type="button" className="btn" disabled={pages.loading} onClick={pages.more}>
            Carica altre
          </button>
        </div>
      ) : null}
    </Block>
  );
}

function AccessTable({ query }: { query: string }) {
  const { call } = useSession();
  const pages = usePages<AccessLogEntry>(`/access-log${query ? `?${query}` : ''}`, (url) =>
    call(url, { schema: AccessLogPageSchema }),
  );
  if (pages.error) return <ErrorNote error={pages.error} />;
  if (pages.loading && pages.items.length === 0) return <Loading />;
  if (pages.items.length === 0)
    return <Empty title="Nessun accesso trovato.">Cambia l’evento o i giorni.</Empty>;
  return (
    <Block title="Accessi" hint={`${pages.items.length} righe`}>
      <Scroll>
        <table className="table">
          <caption className="sr-only">Accessi al registro, dal più recente</caption>
          <thead>
            <tr>
              <th scope="col">Quando</th>
              <th scope="col">Chi</th>
              <th scope="col">Evento</th>
              <th scope="col">Metodo</th>
              <th scope="col">Indirizzo</th>
            </tr>
          </thead>
          <tbody>
            {pages.items.map((e) => (
              <tr key={e.id}>
                <th scope="row" style={{ whiteSpace: 'nowrap' }}>
                  {formatInstant(e.occurredAt)}
                </th>
                <td>{e.userName ?? e.userId ?? '—'}</td>
                <td>{ACCESS_EVENT_LABELS[e.event] ?? e.event}</td>
                <td>{e.method ? (METHOD_LABELS[e.method] ?? e.method) : '—'}</td>
                <td className="num">{e.ipAddress ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      {pages.cursor ? (
        <div className="actions" style={{ marginTop: 12 }}>
          <button type="button" className="btn" disabled={pages.loading} onClick={pages.more}>
            Carica altri
          </button>
        </div>
      ) : null}
    </Block>
  );
}
