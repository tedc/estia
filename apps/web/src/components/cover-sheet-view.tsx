'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import type { CoverSheet, CoverSheetHour } from '@registro/contracts';
import { PrintPage, PrintSheet, printSheet } from '@/components/print-sheet';
import { Block, Empty } from '@/components/ui';
import { capitalize, clockOf, longDate } from '@/lib/format';
import { changeText, coverText, hourText, sheetSections } from './cover-sheet-text';

const TONE: Record<string, string> = { covered: 'green', anticipation: 'green' };

/**
 * The day's cover sheet of the collaboratori scolastici (SUB-9), one screen on the phone: the
 * hours going on, those to come, the classes that enter later or leave earlier, and the past
 * hours folded at the bottom. Only who covers what: never who is absent nor why. With `onMark`
 * the reader may say «classe vigilata da me» (if the school uses it); the sheet also prints, the
 * paper of always, with a box where who watches the class signs.
 */
export function CoverSheetView({
  sheet,
  onMark,
  onUnmark,
}: {
  sheet: CoverSheet;
  onMark?: (hour: CoverSheetHour) => void;
  onUnmark?: (hour: CoverSheetHour) => void;
}) {
  const { now, later, past } = sheetSections(sheet.hours);
  const day = capitalize(longDate(sheet.date));
  const row = (h: CoverSheetHour) => {
    const watching = h.status === 'uncovered';
    return (
      <li key={`${h.teachingId}-${h.slot}`} className="todo" style={{ flexWrap: 'wrap' }}>
        <div className="what" style={{ minWidth: 0, flex: '1 1 180px' }}>
          <strong style={{ fontSize: 18 }}>{h.className}</strong>
          <small>
            {hourText(h)}
            {h.room ? ` · ${h.room}` : ''}
          </small>
        </div>
        <span className={`tag ${TONE[h.status] ?? (h.supervision ? 'amber' : 'red')}`}>
          {coverText(h)}
        </span>
        {watching && sheet.canSupervise && h.when !== 'past' ? (
          h.supervision?.mine ? (
            onUnmark ? (
              <button
                type="button"
                className="btn small line"
                onClick={() => onUnmark(h)}
                aria-label={`Non vigilo più la ${h.className}, ${h.slot}ª ora`}
              >
                Non vigilo più
              </button>
            ) : null
          ) : !h.supervision && onMark ? (
            <button
              type="button"
              className="btn small accent"
              onClick={() => onMark(h)}
              aria-label={`Vigilo io la ${h.className}, ${h.slot}ª ora`}
            >
              Vigilo io
            </button>
          ) : null
        ) : null}
      </li>
    );
  };
  return (
    <>
      <p className="label" aria-live="polite" style={{ marginTop: 4 }}>
        Aggiornato alle {clockOf(sheet.generatedAt)}
      </p>
      <Block title="Adesso" hint={now.length ? `${now.length} ore` : undefined}>
        {now.length === 0 ? (
          <Empty title="Nessuna classe scoperta in quest’ora">
            Se la presidenza assegna o toglie una supplenza, la pagina si aggiorna da sola.
          </Empty>
        ) : (
          <ul className="plain todo-list">{now.map(row)}</ul>
        )}
      </Block>
      <Block title="Più tardi" hint={later.length ? `${later.length} ore` : undefined}>
        {later.length === 0 ? (
          <Empty title="Nessuna ora scoperta più tardi" />
        ) : (
          <ul className="plain todo-list">{later.map(row)}</ul>
        )}
      </Block>
      <Block title="Entrate e uscite delle classi">
        {sheet.classChanges.length === 0 ? (
          <Empty title="Oggi nessuna classe entra dopo o esce prima" />
        ) : (
          <ul className="plain todo-list">
            {sheet.classChanges.map((c) => (
              <li key={`${c.classGroupId}-${c.kind}`} className="todo">
                <span className={`tag ${c.kind === 'late_entry' ? 'accent' : 'amber'}`}>
                  {c.kind === 'late_entry' ? 'Entra dopo' : 'Esce prima'}
                </span>
                <div className="what">{changeText(c)}</div>
              </li>
            ))}
          </ul>
        )}
      </Block>
      {past.length > 0 ? (
        <details style={{ marginTop: 16 }}>
          <summary>Ore già passate ({past.length})</summary>
          <ul className="plain todo-list">{past.map(row)}</ul>
        </details>
      ) : null}
      <div className="actions" style={{ marginTop: 16 }}>
        <button type="button" className="btn line" onClick={() => printSheet()}>
          <PrinterIcon size={16} aria-hidden="true" /> Stampa il foglio
        </button>
      </div>
      <PrintSheet>
        <PrintPage
          school={sheet.school.name}
          title="Supplenze del giorno"
          date={sheet.date}
          subtitle={sheet.campus ? `Plesso ${sheet.campus.name}` : null}
          columns={['Ora', 'Classe', 'Aula', 'Chi copre']}
          signatureLabel="Vigilata da (firma)"
          rows={sheet.hours.map((h) => ({
            key: `${h.teachingId}-${h.slot}`,
            cells: [hourText(h), h.className, h.room ?? '', h.substituteName ?? ''],
            signed:
              h.status !== 'uncovered'
                ? 'non serve'
                : h.supervision
                  ? `${h.supervision.name}, segnato nel registro`
                  : null,
          }))}
          empty={`${day}: nessuna ora scoperta.`}
        >
          {sheet.classChanges.length ? (
            <>
              <h3>Entrate e uscite delle classi</h3>
              <ul>
                {sheet.classChanges.map((c) => (
                  <li key={`${c.classGroupId}-${c.kind}`}>{changeText(c)}</li>
                ))}
              </ul>
            </>
          ) : null}
        </PrintPage>
      </PrintSheet>
    </>
  );
}
