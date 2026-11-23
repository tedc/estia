/**
 * The canvas of the wall (plan docs/plans/2026-11-21-lezioni.md §7, LEZ-8): every slide is drawn for
 * one fixed 16:9 canvas and scaled with a transform, so the thumbnail in the Regia and the editor is the
 * wall, not an approximation. Pure: the measuring is passed in, so the rule is tried without a browser.
 */

export const CANVAS = { width: 1280, height: 720 } as const;

/** The smallest text on the canvas, in canvas pixels: below it the back of the room cannot read. */
export interface TextMinimums {
  body: number;
  title: number;
}

/** The starting values (LEZ-8). A school or a teacher may choose others: they are passed in. */
export const DEFAULT_MINIMUMS: TextMinimums = { body: 22, title: 34 };

/** The sizes a slide is written for, in canvas pixels, before any fitting. */
export interface TextSizes {
  title: number;
  body: number;
  point: number;
  /** Card fields, «Oggi», «Altre materie». */
  extra: number;
  /** The small label before «Oggi» and «Altre materie». */
  label: number;
}

/** With an image the text has a column; without, it takes the whole canvas and grows. */
export const TEXT_SIZES: Record<'withImage' | 'textOnly', TextSizes> = {
  withImage: { title: 44, body: 26, point: 28, extra: 24, label: 22 },
  textOnly: { title: 60, body: 34, point: 38, extra: 28, label: 22 },
};

export type SizeRole = keyof TextSizes;

const isTitle = (role: SizeRole) => role === 'title';

/** The minimum of a role: the title has its own, every other text the body's. */
export function minimumOf(role: SizeRole, minimums: TextMinimums = DEFAULT_MINIMUMS): number {
  return isTitle(role) ? minimums.title : minimums.body;
}

/**
 * The size of a text, never below its minimum: `fit` is the shrinking the canvas applies (1 as written),
 * `scale` the teacher's A−/A+. Written as CSS `max()`, so the browser keeps the rule even while measuring.
 */
export function fontSize(
  role: SizeRole,
  sizes: TextSizes,
  minimums: TextMinimums = DEFAULT_MINIMUMS,
): string {
  return `max(${minimumOf(role, minimums)}px, calc(${sizes[role]}px * var(--fit, 1) * var(--scale, 1)))`;
}

/** The same size as a number, for a given fit and scale. */
export function fontPixels(
  role: SizeRole,
  sizes: TextSizes,
  fit: number,
  scale: number,
  minimums: TextMinimums = DEFAULT_MINIMUMS,
): number {
  return Math.max(minimumOf(role, minimums), sizes[role] * fit * scale);
}

/**
 * Below this fit every text is at its minimum: shrinking further changes nothing. A text reaches its
 * minimum at `minimum / size`; all of them have reached it at the smallest of those.
 */
export function fitFloor(
  sizes: TextSizes,
  scale = 1,
  minimums: TextMinimums = DEFAULT_MINIMUMS,
): number {
  const roles = Object.keys(sizes) as SizeRole[];
  return Math.min(1, ...roles.map((r) => minimumOf(r, minimums) / (sizes[r] * scale)));
}

export interface FitResult {
  /** The shrinking applied, between the floor and 1. */
  fit: number;
  /** The slide does not fit even with every text at its minimum: «troppo lunga». */
  overflow: boolean;
  /** The teacher made the text larger than written: the slide scrolls instead of shrinking. */
  scrolls: boolean;
}

export const FIT_STEP = 0.04;

/**
 * Shrinks the text as much as needed for the slide to fit, and never below the minimums: when even
 * then it does not fit, the slide is «troppo lunga» (cut on the wall exactly as in the thumbnail, so
 * the teacher sees it while preparing, not in class). With the text enlarged by the teacher (`scale`
 * above 1) nothing shrinks: it would fight the command just given; the slide scrolls.
 * `fits(fit)` lays the slide out at that fit and says whether it fits; it is called a bounded number
 * of times, from 1 down.
 */
export function fitText(
  fits: (fit: number) => boolean,
  sizes: TextSizes,
  scale = 1,
  minimums: TextMinimums = DEFAULT_MINIMUMS,
): FitResult {
  if (scale > 1) {
    return { fit: 1, overflow: false, scrolls: !fits(1) };
  }
  const floor = fitFloor(sizes, scale, minimums);
  let fit = 1;
  while (fit > floor) {
    if (fits(fit)) return { fit, overflow: false, scrolls: false };
    fit = Math.max(floor, Math.round((fit - FIT_STEP) * 1000) / 1000);
  }
  return { fit: floor, overflow: !fits(floor), scrolls: false };
}
