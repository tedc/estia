'use client';

import {
  IMPORT_KINDS,
  type ImportPreview,
  ImportPreviewSchema,
  ImportResultSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, PageHead, Segmented, Stat } from '@/components/ui';
import { useCurrentYear } from '@/components/use-year';
import { todayIso } from '@/lib/format';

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

/**
 * Imports from a CSV exported by another register or a spreadsheet: first a preview with the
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
        subtitle="Da un file CSV (separato da punto e virgola o virgola), con l’anteprima prima di importare"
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
              File CSV
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setCsv(await file.text());
                  setPreview(null);
                }}
              />
            </label>
            <label className="field">
              Oppure incolla qui il testo
              <textarea
                value={csv}
                onChange={(e) => {
                  setCsv(e.target.value);
                  setPreview(null);
                }}
                placeholder={EXAMPLES[kind]}
                style={{ minHeight: 160, fontFamily: 'ui-monospace, monospace', fontSize: 13 }}
              />
            </label>
            {kind === 'students' ? (
              <label className="field" style={{ maxWidth: 260 }}>
                Iscritti alla classe dal
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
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
                <p className="callout red">
                  Mancano le colonne: {preview.missingColumns.join(', ')}. La prima riga deve avere
                  i nomi delle colonne.
                </p>
              ) : null}
              {preview.errors.length > 0 ? (
                <ul className="plain stack tight" style={{ maxHeight: 320, overflowY: 'auto' }}>
                  {preview.errors.map((e) => (
                    <li key={e.line}>
                      <strong className="num">Riga {e.line}</strong>: {e.messages.join('; ')}
                    </li>
                  ))}
                </ul>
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
