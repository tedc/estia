'use client';

import { CheckCircleIcon, NotePencilIcon } from '@phosphor-icons/react';
import type { SubstitutionProgress } from '@registro/contracts';

const WHERE: Record<string, string> = { register: 'nel registro', paper: 'sul foglio' };

/**
 * Where a substitution stands (SUB-7): notified, seen (in the register or on paper), the hour
 * signed. With paper in the school's choice, the office marks «firmato sul foglio» here, and
 * takes the mark back with a reason. Words as well as colours: never information in colour only.
 */
export function SignatureStatus({
  progress,
  paperSigned,
  paperUsed,
  where,
  onMark,
  onUnmark,
}: {
  progress: SubstitutionProgress;
  paperSigned: boolean;
  /** The school takes the paper sheet for the notice or the signature. */
  paperUsed: boolean;
  /** «2ª ora in 4ª B», for the names of the buttons. */
  where: string;
  onMark: () => void;
  onUnmark: () => void;
}) {
  return (
    <>
      <span className="tag">Avvisato</span>
      {progress.seen ? (
        <span className="tag">Vista {WHERE[progress.seen] ?? ''}</span>
      ) : (
        <span className="tag amber">Non ancora vista</span>
      )}
      {progress.signed ? (
        <span className="tag green">
          <CheckCircleIcon size={14} weight="fill" aria-hidden="true" /> Firmata{' '}
          {WHERE[progress.signed] ?? ''}
        </span>
      ) : null}
      {paperSigned ? (
        <button
          type="button"
          className="btn small ghost"
          aria-label={`Togli il segno «firmato sul foglio» della ${where}`}
          onClick={onUnmark}
        >
          Togli il segno
        </button>
      ) : paperUsed ? (
        <button
          type="button"
          className="btn small line"
          aria-label={`Segna firmato sul foglio la ${where}`}
          onClick={onMark}
        >
          <NotePencilIcon size={14} aria-hidden="true" /> Firmato sul foglio
        </button>
      ) : null}
    </>
  );
}
