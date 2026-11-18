'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  type BodyMeeting,
  CONNECTION_PROVIDERS,
  type ConnectionColumnMapping,
  ConnectionColumnMappingSchema,
  type ConnectionReportDetail,
  ConnectionReportDetailSchema,
  ConnectionReportListSchema,
  type ConnectionReportPreview,
  ConnectionReportPreviewSchema,
  CreatedResponseSchema,
  ImportConnectionReportSchema,
  type PreviewConnectionReport,
  PreviewConnectionReportSchema,
} from '@registro/contracts';
import { useRef, useState } from 'react';
import { PrintPortal, usePrintOnly } from '@/components/collegial-signatures';
import { Checkbox, SelectField } from '@/components/fields';
import { PrintPage } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatInstant } from '@/lib/format';
import { readConnectionCsv } from './connection-report-file';

const PROVIDERS = {
  google_meet: 'Google Meet',
  microsoft_teams: 'Microsoft Teams',
  other: 'Altro',
} as const;
const CONNECTION_LABELS = {
  matched: 'Collegamento riscontrato',
  not_found: 'Non trovato nel resoconto',
  multiple_records: 'Più righe: da verificare',
  no_account: 'Account non associato',
  ambiguous: 'Abbinamento ambiguo',
} as const;
const MATCH_LABELS = {
  matched: 'Abbinata per email',
  unmatched: 'Email non abbinata',
  missing_email: 'Senza email: non abbinata',
  ambiguous: 'Abbinamento ambiguo',
} as const;
const SOURCE_LABELS: Record<string, string> = {
  self: 'segnato da sé',
  register: 'dal segretario nel registro',
  sheet: 'dal foglio firmato',
};
const COLUMN_FIELDS = [
  ['emailColumn', 'Email'],
  ['nameColumn', 'Nome (facoltativo)'],
  ['joinedColumn', 'Ingresso'],
  ['leftColumn', 'Uscita'],
  ['durationColumn', 'Durata'],
] as const;
const MODEL_CSV =
  'Email,Nome,Ingresso,Uscita,Durata\nfinto@example.test,Nome di esempio,2026-11-09T15:00:00+01:00,2026-11-09T16:00:00+01:00,3600\n';
const MODEL_MAPPING: ConnectionColumnMapping = {
  headerRow: 1,
  emailColumn: 0,
  nameColumn: 1,
  joinedColumn: 2,
  leftColumn: 3,
  durationColumn: 4,
  durationUnit: 'seconds',
};
const WARNING =
  'Il resoconto non verifica attenzione né modifica appello. Un collegamento non attesta la presenza; una riga mancante non dimostra un’assenza. Gli anonimi non si abbinano per nome e le durate di più righe non si sommano.';

/** Permissions come from the API: the body's secretary need not be school office staff. */
export function ConnectionReportsPanel({
  meeting,
  title,
}: {
  meeting: BodyMeeting;
  title: string;
}) {
  const { call } = useSession();
  const [selected, setSelected] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const path = `/body-meetings/${meeting.id}/connection-reports`;
  const { data, error, reload } = useLoad(
    () => call(path, { schema: ConnectionReportListSchema }),
    [call, path],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data?.canManage) return null;
  const reportId = selected ?? data.reports[0]?.id;
  return (
    <Block
      title="Resoconti dei collegamenti"
      hint="Riservati a chi gestisce le presenze"
      action={
        !meeting.cancellation && !importing ? (
          <button type="button" className="btn small line" onClick={() => setImporting(true)}>
            Importa un resoconto
          </button>
        ) : null
      }
    >
      <div className="stack">
        <p className="callout">{WARNING}</p>
        {!data.reports.some((r) => !r.cancellation) ? (
          <Empty title="Collegamenti non verificati.">
            Nessun resoconto attivo: l’appello resta indipendente dai collegamenti online.
          </Empty>
        ) : null}
        {importing && !meeting.cancellation ? (
          <ConnectionImportForm
            path={path}
            onClose={() => setImporting(false)}
            onImported={async (id) => {
              await reload();
              setSelected(id);
              setImporting(false);
            }}
          />
        ) : null}
        {data.reports.length ? (
          <SelectField
            label="Resoconto nello storico"
            value={reportId ?? null}
            onChange={setSelected}
            options={data.reports.map(
              (r) =>
                [
                  r.id,
                  `${r.fileName} · ${PROVIDERS[r.provider]} · ${formatInstant(r.createdAt)}${r.cancellation ? ' · Annullato' : ''}`,
                ] as const,
            )}
          />
        ) : null}
        {reportId ? (
          <SavedConnectionReport
            key={reportId}
            path={`${path}/${reportId}`}
            meeting={meeting}
            title={title}
            onChanged={reload}
          />
        ) : null}
      </div>
    </Block>
  );
}

function ConnectionImportForm({
  path,
  onClose,
  onImported,
}: {
  path: string;
  onClose: () => void;
  onImported: (id: string) => Promise<void>;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [provider, setProvider] = useState<PreviewConnectionReport['provider']>('other');
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null);
  const [mapping, setMapping] = useState(() => ConnectionColumnMappingSchema.parse({}));
  const [columns, setColumns] = useState<string[]>([]);
  const [preview, setPreview] = useState<{
    input: PreviewConnectionReport;
    result: ConnectionReportPreview;
    revision: number;
  } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const revision = useRef(0);
  const fileRead = useRef(0);

  function invalidate() {
    revision.current++;
    setPreview(null);
    setConfirmed(false);
  }

  async function loadFile(chosen: File | undefined) {
    const mine = ++fileRead.current;
    invalidate();
    setFile(null);
    setColumns([]);
    if (!chosen) {
      setReading(false);
      return;
    }
    setReading(true);
    try {
      if (!chosen.name.toLowerCase().endsWith('.csv') || chosen.name.length > 200)
        throw new Error('Scegli un file .csv con un nome di non più di 200 caratteri.');
      const csv = await readConnectionCsv(chosen);
      if (mine === fileRead.current) setFile({ name: chosen.name, csv });
    } catch (error) {
      if (mine === fileRead.current) toast.error(error);
    } finally {
      if (mine === fileRead.current) setReading(false);
    }
  }

  async function readPreview() {
    if (!file || reading || working.current) return;
    working.current = true;
    setBusy(true);
    invalidate();
    const mine = revision.current;
    await toast.run(async () => {
      const input = PreviewConnectionReportSchema.parse({
        provider,
        fileName: file.name,
        csv: file.csv,
        mapping,
      });
      const result = await call(`${path}/preview`, {
        method: 'POST',
        body: input,
        schema: ConnectionReportPreviewSchema,
      });
      // An older response must never make a changed input importable again.
      if (mine !== revision.current) return;
      setColumns(result.columns);
      setPreview({ input, result, revision: mine });
    }, 'Anteprima aggiornata: verifica colonne, righe e confronto');
    working.current = false;
    setBusy(false);
  }

  async function save() {
    if (
      !preview?.result.canImport ||
      preview.revision !== revision.current ||
      !confirmed ||
      reading ||
      working.current
    )
      return;
    working.current = true;
    setBusy(true);
    await toast.run(async () => {
      const result = await call(path, {
        method: 'POST',
        body: ImportConnectionReportSchema.parse({ ...preview.input, confirmedMeeting: true }),
        schema: CreatedResponseSchema,
      });
      await onImported(result.id);
    }, 'Resoconto importato: l’appello non è stato modificato');
    working.current = false;
    setBusy(false);
  }

  return (
    <form
      className="form card"
      style={{ padding: 16 }}
      onSubmit={(e) => {
        e.preventDefault();
        void readPreview();
      }}
    >
      <h3>Importa CSV con colonne selezionabili</h3>
      <p className="label">
        Non è un’importazione nativa dei formati Meet o Teams. Massimo 400 kB e 100000 caratteri,
        2000 righe di dati e 100 colonne. Codifica UTF-8, oppure UTF-16 con BOM.
      </p>
      <div className="actions">
        <a
          className="btn small line"
          download="modello-collegamenti.csv"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(MODEL_CSV)}`}
        >
          Scarica il modello CSV (dati finti)
        </a>
        <button
          type="button"
          className="btn small line"
          disabled={busy || reading}
          onClick={() => {
            invalidate();
            if (mapping.headerRow !== 1) setColumns([]);
            setMapping({ ...MODEL_MAPPING });
          }}
        >
          Usa colonne del modello
        </button>
      </div>
      <div className="form-row">
        <SelectField
          label="Servizio di provenienza"
          value={provider}
          disabled={busy || reading}
          onChange={(v) => {
            invalidate();
            setProvider(v);
          }}
          options={CONNECTION_PROVIDERS.map((value) => [value, PROVIDERS[value]] as const)}
        />
        <label className="field">
          File CSV del resoconto
          <input
            type="file"
            accept=".csv,text/csv"
            required
            disabled={busy || reading}
            onChange={(e) => void loadFile(e.target.files?.[0])}
          />
        </label>
        <label className="field">
          Riga di intestazione (da 1)
          <input
            type="number"
            min={1}
            max={100}
            required
            disabled={busy || reading}
            value={mapping.headerRow}
            onChange={(e) => {
              invalidate();
              setColumns([]);
              setMapping({ ...mapping, headerRow: Number(e.target.value) });
            }}
          />
        </label>
      </div>
      <p className="label">
        Leggi le colonne, poi scegli gli indici a partire da 0. Il nome è facoltativo: l’abbinamento
        usa solo l’email dell’account. Puoi ignorare un eventuale secondo cognome. Ingressi e uscite
        richiedono date ISO con fuso, per esempio 2026-11-09T15:00:00+01:00; la durata è un numero
        nell’unità scelta. Se il file usa formati locali, non associare tempi e durata oppure
        normalizzali in un foglio di calcolo prima di caricarlo.
      </p>
      {columns.length ? (
        <fieldset className="form" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Colonne del CSV (indici da 0)</legend>
          <div className="form-row">
            {COLUMN_FIELDS.map(([key, label]) => (
              <SelectField
                key={key}
                label={label}
                value={mapping[key] === null ? '' : String(mapping[key])}
                disabled={busy || reading}
                onChange={(v) => {
                  invalidate();
                  setMapping({ ...mapping, [key]: v === '' ? null : Number(v) });
                }}
                options={[
                  ['', 'Non associare'],
                  ...columns.map(
                    (column, i) => [String(i), `${i} · ${column || '(senza titolo)'}`] as const,
                  ),
                ]}
              />
            ))}
          </div>
        </fieldset>
      ) : null}
      <SelectField
        label="Unità della durata"
        value={mapping.durationUnit}
        disabled={busy || reading}
        onChange={(v) => {
          invalidate();
          setMapping({ ...mapping, durationUnit: v });
        }}
        options={[
          ['seconds', 'Secondi'],
          ['minutes', 'Minuti'],
        ]}
      />
      <div className="actions">
        <button type="submit" className="btn line" disabled={!file || busy || reading}>
          {columns.length ? 'Anteprima' : 'Leggi le colonne'}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>
          Chiudi l’importazione
        </button>
      </div>
      {reading || busy ? <Loading rows={2} /> : null}
      {preview ? (
        <div className="stack">
          <h3>Anteprima del resoconto</h3>
          {preview.result.errors.length ? (
            <div className="callout" role="alert">
              <ul>
                {preview.result.errors.map((error) => (
                  <li key={`${error.row}-${error.message}`}>
                    Riga {error.row}: {error.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <ComparisonTable rows={preview.result.comparison} />
          <ConnectionRows rows={preview.result.rows} />
          {!preview.result.canImport ? (
            <p>Non importabile: correggi gli errori o il file e ripeti l’anteprima.</p>
          ) : null}
        </div>
      ) : null}
      <Checkbox
        name="confirmedMeeting"
        checked={confirmed}
        onChange={setConfirmed}
        disabled={!preview?.result.canImport || busy}
      >
        Ho verificato che il resoconto riguarda questa seduta
      </Checkbox>
      <p className="label">
        Conferma obbligatoria: lo stesso link può essere riutilizzato per sedute diverse. Verifica
        la data e l’effettiva seduta di provenienza; i partecipanti anonimi restano da verificare.
      </p>
      <button
        type="button"
        className="btn accent"
        style={{ width: 'fit-content' }}
        disabled={!preview?.result.canImport || !confirmed || busy || reading}
        onClick={() => void save()}
      >
        Importa il resoconto
      </button>
    </form>
  );
}

function SavedConnectionReport({
  path,
  meeting,
  title,
  onChanged,
}: {
  path: string;
  meeting: BodyMeeting;
  title: string;
  onChanged: () => Promise<void>;
}) {
  const { call, school, personName } = useSession();
  const toast = useToast();
  const [cancelling, setCancelling] = useState(false);
  const [printing, print] = usePrintOnly();
  const { data, error, loading, reload } = useLoad(
    () => call(path, { schema: ConnectionReportDetailSchema }),
    [call, path, meeting.attendance],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data || loading) return <Loading />;
  const { report } = data;
  const metadata = (
    <div className="stack">
      <p>
        <strong>{report.fileName}</strong> · {PROVIDERS[report.provider]}. Importato il{' '}
        {formatInstant(report.createdAt)} da {personName(report.createdBy)}.
      </p>
      <p style={{ overflowWrap: 'anywhere' }}>
        SHA-256: <code>{report.sha256}</code>
      </p>
      <p>
        {report.cancellation
          ? `Annullato il ${formatInstant(report.cancellation.cancelledAt)} da ${personName(report.cancellation.cancelledBy)}: ${report.cancellation.reason}. Conservato nello storico, non utilizzabile come riscontro attivo.`
          : 'Resoconto attivo.'}
      </p>
    </div>
  );
  return (
    <div className="stack">
      {metadata}
      <p className="label">
        Mapping salvato: intestazione alla riga {data.mapping.headerRow};{' '}
        {COLUMN_FIELDS.map(
          ([key, label]) =>
            `${label}: ${data.mapping[key] === null ? 'non associata' : `colonna ${data.mapping[key]}`}`,
        ).join('; ')}
        . Durata in {data.mapping.durationUnit === 'seconds' ? 'secondi' : 'minuti'}.
      </p>
      <h3>Appello attuale e collegamenti salvati all’importazione</h3>
      <p className="label">
        Il confronto usa l’appello attuale e gli abbinamenti salvati nel resoconto: non riabbina
        account cambiati dopo l’importazione.
      </p>
      <ComparisonTable rows={data.comparison} />
      <ConnectionRows rows={data.rows} />
      <div className="actions">
        <button type="button" className="btn small line" onClick={() => void reload()}>
          Aggiorna il confronto con l’appello
        </button>
        <button type="button" className="btn small line" onClick={print}>
          <PrinterIcon size={14} aria-hidden="true" /> Stampa il riepilogo dei collegamenti
        </button>
        {!report.cancellation ? (
          <button type="button" className="btn small danger" onClick={() => setCancelling(true)}>
            Annulla il resoconto
          </button>
        ) : null}
      </div>
      {cancelling ? (
        <CancelDialog
          title="Annulla il resoconto"
          hint="Il resoconto e le sue righe restano nello storico. L’appello non cambia."
          confirm="Conferma l’annullamento"
          onClose={() => setCancelling(false)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`${path}/cancel`, {
                    method: 'POST',
                    body: { reason },
                    schema: CreatedResponseSchema,
                  }),
                'Resoconto annullato: conservato nello storico',
              )
            ) {
              setCancelling(false);
              await Promise.all([reload(), onChanged()]);
            }
          }}
        />
      ) : null}
      {printing ? (
        <PrintPortal>
          <PrintPage
            school={school.schoolName}
            title={`Resoconto dei collegamenti: ${title}`}
            subtitle={`Seduta del ${formatInstant(meeting.scheduledAt)}, ${meeting.place}`}
            signature={false}
            columns={[
              'Componente',
              'Appello / fonte',
              'Riscontro salvato',
              'Ingresso',
              'Uscita',
              'Durata',
            ]}
            rows={data.comparison.map((row) => ({
              key: row.attendanceId,
              cells: [
                row.displayName,
                attendanceText(row),
                CONNECTION_LABELS[row.connection],
                instantText(row.firstJoinedAt),
                instantText(row.lastLeftAt),
                durationText(row.durationSeconds),
              ],
            }))}
            intro={
              <div className="stack" style={{ marginBottom: 16 }}>
                {metadata}
                {meeting.cancellation ? (
                  <p>Seduta annullata: {meeting.cancellation.reason}</p>
                ) : null}
                <p>
                  Confronto con l’appello ATTUALE, non con l’appello al momento dell’importazione.
                </p>
                <p>{WARNING}</p>
              </div>
            }
          >
            <ConnectionRowSummary rows={data.rows} />
          </PrintPage>
        </PrintPortal>
      ) : null}
    </div>
  );
}

function ComparisonTable({ rows }: { rows: ConnectionReportDetail['comparison'] }) {
  return (
    <Scroll>
      <table className="table">
        <caption className="sr-only">Confronto con l’appello attuale</caption>
        <thead>
          <tr>
            {[
              'Componente',
              'Appello attuale / fonte',
              'Riscontro nel resoconto',
              'Primo ingresso',
              'Ultima uscita',
              'Durata',
            ].map((label) => (
              <th scope="col" key={label}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.attendanceId}>
              <th scope="row">{row.displayName}</th>
              <td>{attendanceText(row)}</td>
              <td>{CONNECTION_LABELS[row.connection]}</td>
              <td>{instantText(row.firstJoinedAt)}</td>
              <td>{instantText(row.lastLeftAt)}</td>
              <td>{durationText(row.durationSeconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

function ConnectionRows({ rows }: { rows: ConnectionReportDetail['rows'] }) {
  return (
    <div className="stack">
      <ConnectionRowSummary rows={rows} />
      {rows.length ? (
        <Scroll>
          <table className="table">
            <caption className="sr-only">
              Righe del resoconto, riservate a chi gestisce le presenze
            </caption>
            <thead>
              <tr>
                {[
                  'Riga',
                  'Email',
                  'Nome nel file',
                  'Abbinamento',
                  'Primo ingresso',
                  'Ultima uscita',
                  'Durata',
                ].map((label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.row}>
                  <th scope="row">{row.row}</th>
                  <td style={{ overflowWrap: 'anywhere' }}>{row.email ?? 'Non disponibile'}</td>
                  <td>{row.displayName ?? 'Non disponibile'}</td>
                  <td>
                    {MATCH_LABELS[row.match]}
                    {row.duplicate ? ' · Duplicata: da verificare' : ''}
                  </td>
                  <td>{instantText(row.firstJoinedAt)}</td>
                  <td>{instantText(row.lastLeftAt)}</td>
                  <td>{durationText(row.durationSeconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      ) : null}
    </div>
  );
}

function ConnectionRowSummary({ rows }: { rows: ConnectionReportDetail['rows'] }) {
  return (
    <p>
      Righe non abbinate: {rows.filter((row) => row.match !== 'matched').length}; righe duplicate:{' '}
      {rows.filter((row) => row.duplicate).length}. Le durate non vengono sommate.
    </p>
  );
}

function attendanceText(row: ConnectionReportDetail['comparison'][number]) {
  const present = row.present === null ? 'Non registrato' : row.present ? 'Presente' : 'Assente';
  return `${present} · ${row.source === null ? 'fonte non disponibile' : (SOURCE_LABELS[row.source] ?? row.source)}`;
}

function instantText(value: string | null) {
  return value === null ? 'Non disponibile' : formatInstant(value);
}

function durationText(value: number | null) {
  return value === null ? 'Sconosciuta' : `${value} s`;
}
