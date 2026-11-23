'use client';

import type { DeckCheck } from '@registro/lesson-deck';
import { SEVERITY_WORDS, type ToFix } from '../../editor/to-fix';

/**
 * «Da sistemare» (LEZ-11): every check of `checkDeck`, each one a button that brings the focus to its
 * field. What stops publishing comes first and says «Serve per pubblicare», the rest «Consiglio»: in
 * words, not only with a colour. The count is a polite status, so a change is read out without
 * interrupting. Nothing here stops saving or teaching.
 */
export function ToFixPanel({ fix, onGo }: { fix: ToFix; onGo: (check: DeckCheck) => void }) {
  return (
    <div className="scrivi-stack">
      <p role="status" className="scrivi-fix-summary">
        {fix.summary}
      </p>
      {fix.items.length ? (
        <ul className="scrivi-fix">
          {fix.items.map((check, k) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: the same code may repeat on a slide.
              key={`${check.code}-${check.slideId}-${check.field}-${k}`}
              data-severity={check.severity}
            >
              <span className="scrivi-fix-kind">{SEVERITY_WORDS[check.severity]}</span>
              <button type="button" className="btn ghost small" onClick={() => onGo(check)}>
                {check.message}
                <span className="sr-only"> (vai al campo)</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="muted">
        Sono consigli: la lezione si salva e si proietta lo stesso. Per pubblicarla agli studenti
        servono solo licenza e base legale di ogni immagine.
      </p>
    </div>
  );
}
