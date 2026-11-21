'use client';

import {
  IMPORT_KINDS,
  type ImportPreview,
  ImportPreviewSchema,
  ImportResultSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { DateField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, PageHead, Scroll, Segmented, Stat } from '@/components/ui';
import { useCurrentYear } from '@/components/use-year';
import { todayIso } from '@/lib/format';
import { importText } from '@/lib/spreadsheet';

type Kind = (typeof IMPORT_KINDS)[number];

const KIND_LABELS: Record<Kind, string> = {
  students: 'Studenti',
  guardians: 'Genitori',
  teachers: 'Docenti',
};

/** An example of the first lines, as a help: the preview says what is missing. */
const EXAMPLES: Record<Kind, string> = {
  students:
    'cognome;nome;data_nascita;codice_fiscale;classe\nRossi;Anna;14/03/2010;RSSNNA10C54D612X;4B',
  guardians:
    'codice_fiscale_studente;email;nome;parentela\nRSSNNA10C54D612X;mario.rossi@example.test;Mario Rossi;padre',
  teachers: 'email;nome\nlaura.bianchi@example.test;Laura Bianchi',
};

/** What the preview found, in one sentence for screen readers: rows, errors, what to do. */
function previewSummary(p: ImportPreview, ready: boolean): string {
  const parts = [`Anteprima: ${p.rows} righe, ${p.valid} valide, ${p.errors.length} con errori.`];
  if (p.missingColumns.length) parts.push(`Mancano le colonne: ${p.missingColumns.join(', ')}.`);
  parts.push(
    ready
      ? 'Tutto in ordine: puoi importare.'
      : '«Importa» resta disattivato finché ci sono errori: correggili e ripeti l’anteprima.',
  );
  return parts.join(' ');
}

/**
 * Imports from a CSV or an Excel file exported by another register or a spreadsheet, or cells pasted: first a preview with the
 * errors line by line, then the import, which skips who is already there. Also the export.
 */
export default function ImportPage() {
  const { call, download } = useSession();
  const toast = useToast();
  const { year } = useCurrentYear();
  const [kind, setKind] = useState<Kind>('students');
  const [csv, setCsv] = useState('');
  const [from, setFrom] = useState(todayIso());
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);

  const body = () => ({
    kind,
    csv,
    ...(kind === 'students' && year ? { schoolYearId: year.id, enrolledFrom: from } : {}),
  });

  async function check() {
    setBusy(true);
    try {
      setPreview(
        await call('/imports/preview', {
          method: 'POST',
          body: body(),
          schema: ImportPreviewSchema,
        }),
      );
    } catch (e) {
      toast.error(e);
    }
    setBusy(false);
  }

  async function run() {
    setBusy(true);
    try {
      const r = await call('/imports', {
        method: 'POST',
        body: body(),
        schema: ImportResultSchema,
      });
      toast.ok(`Importati ${r.created}, già presenti ${r.skipped}`);
      setPreview(null);
      setCsv('');
    } catch (e) {
      toast.error(e);
    }
    setBusy(false);
  }

  // The API imports a file only without errors: fix the lines and check again.
  const ready =
    preview &&
    preview.missingColumns.length === 0 &&
    preview.errors.length === 0 &&
    preview.valid > 0;
  return (
    <>
      <PageHead
        crumbs={<Link href="/segreteria/studenti">Studenti</Link>}
        title="Importazioni ed esportazioni"
        subtitle="Da un file CSV o Excel, o dalle celle copiate da un foglio, con l’anteprima prima di importare"
        aside={
          year ? (
            <button
              type="button"
              className="btn line"
              onClick={() =>
                void download(
                  `/exports/students?schoolYearId=${year.id}`,
                  `studenti-${year.label.replace('/', '-')}.csv`,
                ).catch(toast.error)
              }
            >
              Esporta gli studenti
            </button>
          ) : null
        }
      />
      <div className="cols">
        <Block title="File da importare" className="wide">
          <div className="form" style={{ marginTop: 12 }}>
            <Segmented
              label="Che cosa importi"
              value={kind}
              onChange={(k) => {
                setKind(k);
                setPreview(null);
              }}
              options={IMPORT_KINDS.map((k) => [k, KIND_LABELS[k]] as const)}
            />
            <label className="field">
              File CSV o Excel
              <input
                type="file"
                accept=".csv,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                aria-describedby="import-hint"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    setCsv(await importText(file));
                  } catch {
                    toast.error(
                      new Error('Il file non si legge: salvalo come .xlsx o .csv e riprova.'),
                    );
                  }
                  setPreview(null);
                }}
              />
            </label>
            <label className="field">
              Oppure incolla qui il testo o le celle copiate dal foglio
              <textarea
                value={csv}
                onChange={(e) => {
                  setCsv(e.target.value);
                  setPreview(null);
                }}
                placeholder={EXAMPLES[kind]}
                style={{ minHeight: 160, fontFamily: 'ui-monospace, monospace', fontSize: 14 }}
              />
            </label>
            <p className="label" id="import-hint">
              Da Google Sheets: «File › Scarica › Microsoft Excel (.xlsx)», oppure seleziona le
              celle con l’intestazione, copia e incolla qui. Si legge il primo foglio.
            </p>
            {kind === 'students' ? (
              <DateField
                label="Iscritti alla classe dal"
                value={from}
                onChange={(d) => setFrom(d ?? '')}
              />
            ) : null}
            <div className="actions">
              <button
                type="button"
                className="btn"
                disabled={!csv.trim() || busy}
                onClick={() => void check()}
              >
                Anteprima
              </button>
              <button
                type="button"
                className="btn accent"
                disabled={!ready || busy}
                onClick={() => void run()}
              >
                Importa
              </button>
            </div>
          </div>
        </Block>
        <Block
          title="Anteprima"
          hint={preview ? `${preview.rows} righe` : 'Prima l’anteprima, poi l’importazione'}
        >
          {/* Always on the page, so that the outcome of «Anteprima» is read out (WCAG 4.1.3). */}
          <p role="status" className="sr-only">
            {preview ? previewSummary(preview, Boolean(ready)) : ''}
          </p>
          {!preview ? (
            <p className="empty">
              Carica o incolla il file e premi «Anteprima»: niente viene scritto finché non importi.
            </p>
          ) : (
            <div className="stack" style={{ marginTop: 12 }}>
              <div className="stats">
                <Stat
                  label="Righe valide"
                  value={preview.valid}
                  of={preview.rows}
                  tone={preview.valid ? 'green' : undefined}
                />
                <Stat
                  label="Con errori"
                  value={preview.errors.length}
                  tone={preview.errors.length ? 'red' : undefined}
                />
              </div>
              {preview.missingColumns.length > 0 ? (
                <p className="callout red" role="alert">
                  Mancano le colonne: {preview.missingColumns.join(', ')}. La prima riga deve avere
                  i nomi delle colonne.
                </p>
              ) : null}
              {preview.errors.length > 0 ? (
                <Scroll label="Righe con errori" style={{ maxHeight: 320, overflowY: 'auto' }}>
                  <ul className="plain stack tight">
                    {preview.errors.map((e) => (
                      <li key={e.line}>
                        <strong className="num">Riga {e.line}</strong>: {e.messages.join('; ')}
                      </li>
                    ))}
                  </ul>
                </Scroll>
              ) : null}
              {ready ? (
                <p className="label">
                  Tutto in ordine: premi «Importa». Chi è già presente si salta.
                </p>
              ) : preview.errors.length > 0 ? (
                <p className="label">
                  Correggi le righe nel file o qui accanto e premi di nuovo «Anteprima».
                </p>
              ) : null}
            </div>
          )}
        </Block>
      </div>
    </>
  );
}
