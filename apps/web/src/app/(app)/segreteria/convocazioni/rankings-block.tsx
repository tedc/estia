'use client';

import { FileArrowUpIcon } from '@phosphor-icons/react';
import {
  type HiringImportPreview,
  HiringImportPreviewSchema,
  HiringImportResultSchema,
  type HiringRanking,
} from '@registro/contracts';
import { useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Stat } from '@/components/ui';
import { formatInstant, plural } from '@/lib/format';
import { importText } from '@/lib/spreadsheet';

const EXAMPLE =
  'graduatoria;fascia;posizione;punteggio;cognome;nome;codice_fiscale;email\nA-12;1;1;48,5;Neri;Anna;NRENNA85M41H501Z;anna.neri@example.test';

/**
 * The graduatorie d'istituto of the school, and their import from a file with a preview: a
 * ranking in the file replaces the one the school had, the others stay.
 */
export function RankingsBlock({
  rankings,
  onImported,
}: {
  rankings: HiringRanking[];
  onImported: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<HiringImportPreview | null>(null);
  const [busy, setBusy] = useState(false);

  async function check() {
    setBusy(true);
    try {
      setPreview(
        await call('/hiring-rankings/preview', {
          method: 'POST',
          body: { csv },
          schema: HiringImportPreviewSchema,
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
      const r = await call('/hiring-rankings/import', {
        method: 'POST',
        body: { csv },
        schema: HiringImportResultSchema,
      });
      toast.ok(
        `Importate ${plural(r.rankings.length, 'graduatoria', 'graduatorie')}: ${plural(r.created, 'aspirante', 'aspiranti')}`,
      );
      setPreview(null);
      setCsv('');
      onImported();
    } catch (e) {
      toast.error(e);
    }
    setBusy(false);
  }

  const ready =
    preview && !preview.missingColumns.length && !preview.errors.length && preview.valid > 0;
  return (
    <Block
      title="Graduatorie d’istituto"
      hint={plural(rankings.length, 'graduatoria', 'graduatorie')}
    >
      {rankings.length === 0 ? (
        <p className="empty">
          Nessuna graduatoria: importa il file qui sotto (una riga per aspirante).
        </p>
      ) : (
        <table className="table" style={{ marginTop: 12 }}>
          <thead>
            <tr>
              <th scope="col">Graduatoria</th>
              <th scope="col">Aspiranti</th>
              <th scope="col">Importata</th>
            </tr>
          </thead>
          <tbody>
            {rankings.map((r) => (
              <tr key={r.ranking}>
                <th scope="row">{r.ranking}</th>
                <td className="num">{r.entries}</td>
                <td>{formatInstant(r.importedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="form" style={{ marginTop: 16 }}>
        <label className="field">
          File CSV o Excel
          <input
            type="file"
            accept=".csv,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-describedby="ranking-hint"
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
          Oppure incolla le righe
          <textarea
            value={csv}
            onChange={(e) => {
              setCsv(e.target.value);
              setPreview(null);
            }}
            placeholder={EXAMPLE}
            style={{ minHeight: 100, fontFamily: 'ui-monospace, monospace', fontSize: 13 }}
          />
        </label>
        <p className="label" id="ranking-hint">
          Colonne: graduatoria (A-12, ADSS, AA, CS…), fascia (1, 2, 3), posizione, cognome, nome,
          codice_fiscale, email; punteggio se c’è. Una graduatoria del file sostituisce quella che
          c’era.
        </p>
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
            <FileArrowUpIcon size={18} aria-hidden="true" /> Importa
          </button>
        </div>
        {preview ? (
          <div className="stack">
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
                Mancano le colonne: {preview.missingColumns.join(', ')}.
              </p>
            ) : null}
            {preview.errors.length > 0 ? (
              <ul className="plain stack tight" style={{ maxHeight: 240, overflowY: 'auto' }}>
                {preview.errors.map((e) => (
                  <li key={e.line}>
                    <strong className="num">Riga {e.line}</strong>: {e.messages.join('; ')}
                  </li>
                ))}
              </ul>
            ) : null}
            {preview.rankings.length > 0 ? (
              <ul className="plain stack tight">
                {preview.rankings.map((r) => (
                  <li key={r.ranking}>
                    <strong>{r.ranking}</strong>: {plural(r.entries, 'aspirante', 'aspiranti')}
                    {r.replaces ? `, sostituisce i ${r.replaces} di prima` : ', nuova'}
                  </li>
                ))}
              </ul>
            ) : null}
            {ready ? (
              <p className="label">Tutto in ordine: premi «Importa».</p>
            ) : (
              <p className="label">Correggi le righe nel file e premi di nuovo «Anteprima».</p>
            )}
          </div>
        ) : null}
      </div>
    </Block>
  );
}
