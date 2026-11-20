'use client';

import {
  ArrowDownIcon,
  ArrowUpIcon,
  DownloadSimpleIcon,
  FlaskIcon,
  UploadSimpleIcon,
} from '@phosphor-icons/react';
import { toCsv } from '@registro/domain/src/csv';
import { COVER_CRITERIA, type CoverCriterion } from '@registro/domain/src/vocabulary';
import { Checkbox } from '@registro/ui/fields';
import { useToast } from '@registro/ui/toast';
import { useId, useState } from 'react';
import { todayInItaly } from '../day';
import { CRITERION_LABELS } from '../labels';
import { sampleSchoolFile, sampleTimetableCsv } from '../sample';
import { type SchoolData, schoolFileOf, timetableCsvOf } from '../school';
import type { SubstitutionsWork } from '../tool';
import { type Applied, applySchoolFile, applyTimetable, fileDaysOf, loadSample } from '../work';
import { download, readPicked } from './files';

type Update = (change: (work: SubstitutionsWork) => SubstitutionsWork) => void;

/** A button that opens the file picker, accessible by keyboard like any button. */
function PickFile({
  label,
  accept,
  onText,
  primary,
}: {
  label: string;
  accept: string;
  onText: (text: string) => void;
  primary?: boolean;
}) {
  const id = useId();
  return (
    <>
      <input
        id={id}
        type="file"
        accept={accept}
        className="sr-only"
        aria-label={label}
        onChange={async (e) => {
          const text = await readPicked(e.currentTarget);
          if (text !== null) onText(text);
        }}
      />
      <button
        type="button"
        className={`btn ${primary ? 'accent' : 'line'}`}
        onClick={() => document.getElementById(id)?.click()}
      >
        <UploadSimpleIcon size={16} aria-hidden="true" /> {label}
      </button>
    </>
  );
}

/** The messages of an import that failed, all together, by line. */
function Problems({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null;
  return (
    <div className="callout red problems" role="alert">
      <strong>Il file non si può importare:</strong>
      <ul>
        {messages.slice(0, 12).map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      {messages.length > 12 ? <p>… e altri {messages.length - 12} errori.</p> : null}
    </div>
  );
}

function useImports(work: SubstitutionsWork, update: Update) {
  const toast = useToast();
  const [problems, setProblems] = useState<string[]>([]);
  const apply = (run: (work: SubstitutionsWork) => Applied) => {
    const result = run(work);
    if (result.ok) {
      update(() => result.work);
      setProblems([]);
      toast.ok(result.summary);
    } else setProblems(result.messages);
  };
  return { problems, apply };
}

/** The first screen: nothing yet. Try the invented school, or bring the school's files. */
export function Start({ work, update }: { work: SubstitutionsWork; update: Update }) {
  const { problems, apply } = useImports(work, update);
  return (
    <section className="start" aria-labelledby="start-title">
      <h2 id="start-title">Comincia</h2>
      <p>
        Supplenze lavora da solo, in questo browser: servono l’orario settimanale (un CSV come lo
        scrive il programma dell’orario) e i dati della scuola (un file JSON). Per provarlo c’è una
        scuola inventata.
      </p>
      <div className="tool-actions">
        <button
          type="button"
          className="btn accent"
          onClick={() => update(() => loadSample(todayInItaly()))}
        >
          <FlaskIcon size={16} aria-hidden="true" /> Carica i dati di esempio
        </button>
        <PickFile
          label="Importa l’orario (CSV)"
          accept=".csv,text/csv,text/plain"
          onText={(text) => apply((w) => applyTimetable(w, text))}
        />
        <PickFile
          label="Importa i dati della scuola (JSON)"
          accept=".json,application/json"
          onText={(text) => apply((w) => applySchoolFile(w, text))}
        />
      </div>
      <Problems messages={problems} />
      <p className="small">
        Vuoi vedere come sono fatti i file? Scarica gli{' '}
        <button
          type="button"
          className="link"
          onClick={() => download('orario-di-esempio.csv', sampleTimetableCsv(), 'text/csv')}
        >
          orari di esempio (CSV)
        </button>{' '}
        e i{' '}
        <button
          type="button"
          className="link"
          onClick={() =>
            download(
              'scuola-di-esempio.json',
              `${JSON.stringify(sampleSchoolFile(todayInItaly()), null, 2)}\n`,
              'application/json',
            )
          }
        >
          dati della scuola di esempio (JSON)
        </button>
        .
      </p>
    </section>
  );
}

function move<T>(list: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...list];
  const other = index + by;
  if (other < 0 || other >= next.length) return next;
  [next[index], next[other]] = [next[other] as T, next[index] as T];
  return next;
}

/**
 * The school's data and choices: the imports, the order of the criteria (each can be left out),
 * the order of the types of hours at disposal, moving classes, the signature column. Nothing here
 * is fixed by the tool: the starting values are the register's suggestion.
 */
export function SchoolPanel({ work, update }: { work: SubstitutionsWork; update: Update }) {
  const { problems, apply } = useImports(work, update);
  const school = work.school;
  const setSchool = (change: (s: SchoolData) => SchoolData) =>
    update((w) => ({ ...w, school: change(w.school) }));
  const unused = COVER_CRITERIA.filter((c) => !school.criteria.includes(c));
  const setCriteria = (criteria: CoverCriterion[]) => setSchool((s) => ({ ...s, criteria }));
  return (
    <details className="school-panel">
      <summary>
        <span className="school-title">Dati e criteri della scuola</span>
        <small>
          {school.name ? `${school.name} · ` : ''}
          {school.classes.length} classi · {school.teachers.length} docenti ·{' '}
          {school.availability.length} ore a disposizione
        </small>
      </summary>
      <div className="school-body">
        <label className="field">
          Titolo del lavoro
          <input
            value={work.title}
            maxLength={120}
            placeholder="Per esempio: Supplenze di novembre, sede centrale"
            onChange={(e) => {
              const title = e.currentTarget.value;
              update((w) => ({ ...w, title }));
            }}
          />
        </label>
        <div className="tool-actions">
          <PickFile
            label="Importa l’orario (CSV)"
            accept=".csv,text/csv,text/plain"
            onText={(text) => apply((w) => applyTimetable(w, text))}
          />
          <PickFile
            label="Importa i dati della scuola (JSON)"
            accept=".json,application/json"
            onText={(text) => apply((w) => applySchoolFile(w, text))}
          />
          <button
            type="button"
            className="btn line"
            onClick={() => download('orario.csv', toCsv(timetableCsvOf(school)), 'text/csv')}
          >
            <DownloadSimpleIcon size={16} aria-hidden="true" /> Esporta l’orario (CSV)
          </button>
          <button
            type="button"
            className="btn line"
            onClick={() =>
              download(
                'dati-della-scuola.json',
                `${JSON.stringify(schoolFileOf(school, fileDaysOf(work)), null, 2)}\n`,
                'application/json',
              )
            }
          >
            <DownloadSimpleIcon size={16} aria-hidden="true" /> Esporta i dati della scuola (JSON)
          </button>
        </div>
        <Problems messages={problems} />

        <fieldset className="criteria">
          <legend>Ordine dei criteri per proporre i docenti</legend>
          <p className="small">
            Il primo criterio che distingue due docenti decide. Un criterio tolto non conta.
          </p>
          <ol>
            {school.criteria.map((c, i) => (
              <li key={c}>
                <span>
                  <strong>{CRITERION_LABELS[c]?.label ?? c}</strong>
                  <small>{CRITERION_LABELS[c]?.hint}</small>
                </span>
                <span className="criteria-actions">
                  <button
                    type="button"
                    className="btn ghost small icon"
                    aria-label={`Sposta su: ${CRITERION_LABELS[c]?.label ?? c}`}
                    disabled={i === 0}
                    onClick={() => setCriteria(move(school.criteria, i, -1))}
                  >
                    <ArrowUpIcon size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn ghost small icon"
                    aria-label={`Sposta giù: ${CRITERION_LABELS[c]?.label ?? c}`}
                    disabled={i === school.criteria.length - 1}
                    onClick={() => setCriteria(move(school.criteria, i, 1))}
                  >
                    <ArrowDownIcon size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => setCriteria(school.criteria.filter((x) => x !== c))}
                  >
                    Togli
                  </button>
                </span>
              </li>
            ))}
          </ol>
          {unused.length > 0 ? (
            <p className="small">
              Non usati:{' '}
              {unused.map((c, i) => (
                <span key={c}>
                  {i > 0 ? ' · ' : ''}
                  <button
                    type="button"
                    className="link"
                    onClick={() => setCriteria([...school.criteria, c])}
                  >
                    aggiungi «{CRITERION_LABELS[c]?.label ?? c}»
                  </button>
                </span>
              ))}
            </p>
          ) : null}
        </fieldset>

        {school.availabilityTypes.length > 0 ? (
          <fieldset className="criteria">
            <legend>Ordine dei tipi di ore a disposizione</legend>
            <ol>
              {school.availabilityTypes.map((t, i) => (
                <li key={t.id}>
                  <strong>{t.name}</strong>
                  <span className="criteria-actions">
                    <button
                      type="button"
                      className="btn ghost small icon"
                      aria-label={`Sposta su: ${t.name}`}
                      disabled={i === 0}
                      onClick={() =>
                        setSchool((s) => ({
                          ...s,
                          availabilityTypes: move(s.availabilityTypes, i, -1),
                        }))
                      }
                    >
                      <ArrowUpIcon size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn ghost small icon"
                      aria-label={`Sposta giù: ${t.name}`}
                      disabled={i === school.availabilityTypes.length - 1}
                      onClick={() =>
                        setSchool((s) => ({
                          ...s,
                          availabilityTypes: move(s.availabilityTypes, i, 1),
                        }))
                      }
                    >
                      <ArrowDownIcon size={14} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ))}
            </ol>
          </fieldset>
        ) : null}

        <fieldset className="criteria">
          <legend>Senza supplente</legend>
          <Checkbox
            checked={school.options.anticipations}
            onChange={(on) =>
              setSchool((s) => ({ ...s, options: { ...s.options, anticipations: on } }))
            }
          >
            Proporre l’anticipo (chi ha l’ultima ora della classe la fa adesso)
          </Checkbox>
          <Checkbox
            checked={school.options.lateEntries}
            onChange={(on) =>
              setSchool((s) => ({ ...s, options: { ...s.options, lateEntries: on } }))
            }
          >
            Proporre l’entrata posticipata alla prima ora
          </Checkbox>
          <Checkbox
            checked={school.options.earlyExits}
            onChange={(on) =>
              setSchool((s) => ({ ...s, options: { ...s.options, earlyExits: on } }))
            }
          >
            Proporre l’uscita anticipata all’ultima ora
          </Checkbox>
          <Checkbox
            checked={school.sheetSignatures}
            onChange={(on) => setSchool((s) => ({ ...s, sheetSignatures: on }))}
          >
            Colonna «Firma» sul foglio firme (chi firma su carta)
          </Checkbox>
        </fieldset>
      </div>
    </details>
  );
}
