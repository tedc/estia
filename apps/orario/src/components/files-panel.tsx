'use client';

import { DownloadSimpleIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import {
  importPostsSheet,
  importTeachersSheet,
  importTimetableRows,
  POSTS_SHEET_COLUMNS,
  postsSheetRows,
  TEACHERS_SHEET_COLUMNS,
  TIMETABLE_EXPORT_COLUMNS,
  type TimetableWorkbook,
  teachersSheetRows,
  timetableRows,
} from '@registro/domain/src/timetable-workbook';
import { fileNameOf } from '@registro/tool-kit';
import { Block } from '@registro/ui/blocks';
import { useToast } from '@registro/ui/toast';
import { useId, useState } from 'react';
import { downloadText, sheetRecords, sheetText } from '../lib/files';
import type { TimetableState, UpdateWork } from '../lib/timetable-state';

/** A file picker as a labelled button (CSV or Excel). */
function SheetPicker({
  label,
  hint,
  onFile,
}: {
  label: string;
  hint: string;
  onFile: (file: File) => void;
}) {
  const id = useId();
  return (
    <div className="picker">
      <label htmlFor={id} className="btn line">
        <UploadSimpleIcon size={16} aria-hidden="true" /> {label}
      </label>
      <input
        id={id}
        type="file"
        className="sr-only"
        accept=".csv,.txt,.xlsx,text/csv"
        aria-describedby={`${id}-hint`}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) onFile(file);
        }}
      />
      <small id={`${id}-hint`} className="muted">
        {hint}
      </small>
    </div>
  );
}

/**
 * Sheets in and out (ORA-7): the posts and the teachers from the files the registers export or a
 * spreadsheet; the timetable out as `classe;giorno;ora;materia;docente` (what the register and
 * other programs import) and back in. The whole work as a JSON file is on the side panel.
 */
export function FilesPanel({
  wb,
  update,
  state,
}: {
  wb: TimetableWorkbook;
  update: UpdateWork;
  state: TimetableState;
}) {
  const toast = useToast();
  const [messages, setMessages] = useState<string[]>([]);
  const day = () => new Date().toISOString().slice(0, 10);

  async function read(file: File, apply: (records: Record<string, string>[]) => string) {
    try {
      const records = await sheetRecords(file);
      toast.ok(apply(records));
    } catch (e) {
      toast.error(e);
    }
  }

  return (
    <div className="stack">
      <Block
        title="Importa"
        hint="CSV con «;» o Excel (.xlsx), la prima riga con i nomi delle colonne"
      >
        <div className="pickers">
          <SheetPicker
            label="Foglio delle cattedre"
            hint={`Colonne: ${POSTS_SHEET_COLUMNS.join(', ')} (le prime quattro servono). Sostituisce le cattedre.`}
            onFile={(file) =>
              void read(file, (records) => {
                const out = importPostsSheet(wb, records);
                update(() => out.workbook);
                setMessages(out.messages);
                return `${out.added} cattedre importate${out.messages.length ? `, ${out.messages.length} righe scartate` : ''}.`;
              })
            }
          />
          <SheetPicker
            label="Foglio dei docenti"
            hint={`Colonne: ${TEACHERS_SHEET_COLUMNS.join(', ')}. Giorni come «lun mer».`}
            onFile={(file) =>
              void read(file, (records) => {
                const out = importTeachersSheet(wb, records);
                update(() => out.workbook);
                setMessages(out.messages);
                return `${out.added} docenti aggiornati${out.messages.length ? `, ${out.messages.length} righe scartate` : ''}.`;
              })
            }
          />
          <SheetPicker
            label="Orario fatto altrove"
            hint={`Colonne: ${TIMETABLE_EXPORT_COLUMNS.join(', ')}: per controllarlo e ritoccarlo qui.`}
            onFile={(file) =>
              void read(file, (records) => {
                const out = importTimetableRows(wb, records);
                update((w) => ({
                  ...w,
                  timetable: {
                    seed: w.timetable?.seed ?? 1,
                    iterations: 0,
                    hours: out.hours,
                    locked: [],
                    generatedAt: new Date().toISOString(),
                    edited: true,
                  },
                }));
                setMessages(out.messages);
                return `${out.hours.length} ore lette${out.messages.length ? `, ${out.messages.length} righe scartate` : ''}.`;
              })
            }
          />
        </div>
        {messages.length > 0 ? (
          <div className="callout amber" role="status" style={{ marginTop: 12 }}>
            <div>
              <strong>Righe scartate</strong>
              <ul className="problems">
                {messages.slice(0, 30).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
              {messages.length > 30 ? <p>… e altre {messages.length - 30}.</p> : null}
            </div>
          </div>
        ) : null}
      </Block>
      <Block
        title="Esporta"
        hint="Per il registro, per un altro registro o per un foglio di calcolo"
      >
        {/* Names other than the pickers' above: a screen reader tells import and export apart. */}
        <div className="tool-actions">
          <button
            type="button"
            className="btn accent"
            disabled={!wb.timetable || state.stale}
            onClick={() =>
              downloadText(
                fileNameOf('orario', wb.title || 'orario').replace(/\.json$/, '.csv'),
                sheetText(
                  TIMETABLE_EXPORT_COLUMNS,
                  timetableRows(wb, state.prepared, state.placements),
                ),
              )
            }
          >
            <DownloadSimpleIcon size={16} aria-hidden="true" /> Orario
            (classe;giorno;ora;materia;docente)
          </button>
          <button
            type="button"
            className="btn line"
            onClick={() =>
              downloadText(
                `cattedre-${day()}.csv`,
                sheetText(POSTS_SHEET_COLUMNS, postsSheetRows(wb)),
              )
            }
          >
            <DownloadSimpleIcon size={16} aria-hidden="true" /> Esporta il foglio delle cattedre
          </button>
          <button
            type="button"
            className="btn line"
            onClick={() =>
              downloadText(
                `docenti-${day()}.csv`,
                sheetText(TEACHERS_SHEET_COLUMNS, teachersSheetRows(wb)),
              )
            }
          >
            <DownloadSimpleIcon size={16} aria-hidden="true" /> Esporta il foglio dei docenti
          </button>
        </div>
        <p className="muted">
          La segreteria del registro importa questo file riconoscendo il docente dall’email: scrivi
          le email nei dati dei docenti, senza email il file porta il nome. Una classe ha una riga
          per ora: le compresenze e le lezioni contemporanee nella stessa classe passano meglio con
          «Manda al registro», che conserva tutte le cattedre dell’ora.
        </p>
      </Block>
    </div>
  );
}
