'use client';

import { ErrorNote as BaseErrorNote, PageState as BasePageState } from '@registro/ui/blocks';
import type { ComponentProps } from 'react';
import { isFinalErrorMessage } from '@/lib/api';
import { initials } from '@/lib/format';

// The accessible blocks shared with the tools live in packages/ui (src/blocks.tsx); the register
// adds its own below: initials of a person, grades with the pass mark the API applies.
export {
  Block,
  ConfirmDialog,
  Dialog,
  Empty,
  Icon,
  Loading,
  Meter,
  PageHead,
  Scroll,
  Segmented,
  Stat,
  Stepper,
  TitleFromHeading,
} from '@registro/ui/blocks';

/**
 * The shared `ErrorNote`, knowing which messages of the API came from a 403 or a 404: those get
 * no «Riprova» even where the page passes only the message (A11Y-2).
 */
export function ErrorNote(props: ComponentProps<typeof BaseErrorNote>) {
  const final = isFinalErrorMessage(props.error);
  return <BaseErrorNote {...props} status={props.status ?? (final ? 403 : null)} />;
}

/** The shared `PageState`, with the same rule on «Riprova». */
export function PageState(props: ComponentProps<typeof BasePageState>) {
  const final = props.error ? isFinalErrorMessage(props.error) : false;
  return <BasePageState {...props} status={props.status ?? (final ? 403 : null)} />;
}

export function Avatar({ givenName, familyName }: { givenName: string; familyName: string }) {
  return (
    <span className="avatar" aria-hidden="true">
      {initials(givenName, familyName)}
    </span>
  );
}

/** A grade as the teacher wrote it, red when below the pass mark the API applies (6). */
export function GradeChip({
  written,
  value,
  cancelled,
  title,
  detail,
}: {
  written: string;
  value: number;
  cancelled?: boolean;
  /** Only in addition: a tooltip for the mouse. What matters goes in `detail`. */
  title?: string;
  /**
   * The grade said in full, as text read by screen readers in place of the bare grade (A11Y-11):
   * «sette meno, orale del 16/11/2026: commento» (`gradeDetail` in lib/format.ts).
   */
  detail?: string;
}) {
  return (
    <span className={`grade${cancelled ? ' void' : value < 6 ? ' low' : ''}`} title={title}>
      {detail ? (
        <>
          <span aria-hidden="true">{written}</span>
          <span className="sr-only">{detail}</span>
        </>
      ) : (
        <>
          {written}
          {cancelled ? <span className="sr-only">, annullato</span> : null}
        </>
      )}
    </span>
  );
}

/** Grades on a 1-10 line with the pass mark: shape of the trend at a glance. */
export function Dots({ values, width = 140 }: { values: number[]; width?: number }) {
  return (
    <span className="dots" aria-hidden="true" style={{ width }}>
      <span className="six" />
      {values.map((v, i) => (
        <i
          // biome-ignore lint/suspicious/noArrayIndexKey: positions are the identity here.
          key={i}
          className={v < 6 ? 'low' : undefined}
          style={{ left: `${((v - 1) / 9) * 100}%` }}
        />
      ))}
    </span>
  );
}
