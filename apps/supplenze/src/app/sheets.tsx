'use client';

import type { DayCover } from '@registro/domain/src/cover-day';
import { classChangeText, deskRows, hourLabel, longDate, signatureRows } from '../day';
import type { SchoolData } from '../school';

/** Which sheet the next print shows: the day's list, the signatures, the desk. */
export type PrintKind = 'day' | 'signatures' | 'desk';

/** Prints one sheet: the page shows only it while the browser prints. */
export function printSheet(kind: PrintKind): void {
  document.body.dataset.print = kind;
  const done = () => {
    delete document.body.dataset.print;
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

/**
 * The signature sheet of the presidenza (foglio firme): every hour of the absences with who covers
 * it; the hours still uncovered blank, to write by hand. Without the column of the signature when
 * the school signs only in the register.
 */
export function SignatureSheet({
  school,
  cover,
  place,
  signatures,
}: {
  school: SchoolData;
  cover: DayCover;
  place: string;
  signatures: boolean;
}) {
  const rows = signatureRows(cover);
  return (
    <section className="print-sheet sheet-signatures" aria-label="Foglio firme">
      <h2>
        Supplenze · {longDate(cover.date)}
        {place ? ` · ${place}` : ''}
      </h2>
      {school.name ? <p className="sheet-school">{school.name}</p> : null}
      <table className="sheet-table">
        <thead>
          <tr>
            <th scope="col">Assente</th>
            <th scope="col">Classe</th>
            <th scope="col">Ora</th>
            <th scope="col">In sostituzione</th>
            {signatures ? <th scope="col">Firma</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.absent}|${r.className}|${r.slot}`}>
              <td>{r.absent}</td>
              <td>{r.className}</td>
              <td>{r.slot}ª</td>
              <td>
                {r.substitute}
                {r.note ? <small> ({r.note})</small> : null}
              </td>
              {signatures ? <td className="sheet-sign" /> : null}
            </tr>
          ))}
        </tbody>
      </table>
      <ClassChanges cover={cover} />
    </section>
  );
}

function ClassChanges({ cover }: { cover: DayCover }) {
  if (cover.classChanges.length === 0) return null;
  return (
    <>
      <h3>Entrate e uscite delle classi</h3>
      <ul>
        {cover.classChanges.map((c) => (
          <li key={`${c.classGroupId}|${c.kind}`}>
            {c.className}: {classChangeText(c)}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * The day's sheet for the collaboratori scolastici (SUB-9): hour, class, room, who arrives; the
 * classes to watch until someone arrives; entries and exits. Never who is absent nor why.
 */
export function DeskSheet({
  school,
  cover,
  place,
}: {
  school: SchoolData;
  cover: DayCover;
  place: string;
}) {
  const rows = deskRows(school, cover);
  return (
    <section className="print-sheet sheet-desk" aria-label="Foglio per i collaboratori scolastici">
      <h2>
        Supplenze di oggi · {longDate(cover.date)}
        {place ? ` · ${place}` : ''}
      </h2>
      <p className="sheet-school">
        Per i collaboratori scolastici: chi arriva in quale classe. Le classi senza nome sono da
        vigilare finché arriva qualcuno.
      </p>
      {rows.length === 0 ? (
        <p>Nessuna supplenza oggi.</p>
      ) : (
        <table className="sheet-table">
          <thead>
            <tr>
              <th scope="col">Ora</th>
              <th scope="col">Classe</th>
              <th scope="col">Aula</th>
              <th scope="col">Chi arriva</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.className}|${r.slot}`}>
                <td>{hourLabel(school, r.slot)}</td>
                <td>{r.className}</td>
                <td>{r.room ?? ''}</td>
                <td>{r.toWatch ? <strong>Da vigilare</strong> : r.arrives}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ClassChanges cover={cover} />
    </section>
  );
}
