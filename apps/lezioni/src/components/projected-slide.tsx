'use client';

import type { PausePhase, ProjectedSlide, SlidePause } from '@registro/lesson-deck';
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import {
  CANVAS,
  DEFAULT_MINIMUMS,
  type FitResult,
  fitText,
  fontSize,
  TEXT_SIZES,
  type TextMinimums,
  type TextSizes,
} from '../canvas/canvas';
import { imageAlt, imageUrl } from '../canvas/images';
import { DEFAULT_THEME, type LessonTheme, themeVariables } from '../canvas/themes';

export interface ProjectedSlideProps {
  /** A slide already projected (`projectDeck(deck, 'wall')`): it has no notes to show. */
  slide: ProjectedSlide;
  theme?: LessonTheme;
  /** The teacher's A−/A+ (`PresenterState.scale`): 1 as written. */
  scale?: number;
  /** 0 the whole slide, 1 the main image, 2 and on the details (`PresenterState.zoom`). */
  zoom?: number;
  /**
   * The pause on the wall (`PresenterState.pause`): `question` shows the question and its options,
   * `answer` adds the answer. The answer is drawn only then: before, it is not in the page at all.
   */
  pause?: PausePhase;
  minimums?: TextMinimums;
  /** A click on an image asks for it (1 the main one, 2 and on a detail, 0 back to the slide). */
  onImage?: (which: number) => void;
  /** Told after every layout: whether the slide fits at the minimums. */
  onFit?: (fit: FitResult) => void;
}

/** The text of the slide: paragraphs at the blank lines, nothing else (the wall is not a page). */
function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** The card on the wall: its projected fields in a line, without the one that repeats the title. */
function cardLine(slide: ProjectedSlide): string {
  if (!slide.card) return '';
  const title = slide.title.trim().toLowerCase();
  return Object.values(slide.card.fields)
    .map((v) => v.trim())
    .filter((v) => v && v.toLowerCase() !== title)
    .join(' · ');
}

const canvasStyle = (theme: LessonTheme, scale: number): CSSProperties =>
  ({
    ...themeVariables(theme),
    width: CANVAS.width,
    height: CANVAS.height,
    '--scale': String(scale),
    '--fit': '1',
  }) as CSSProperties;

/**
 * What reaches the board, and nothing else: one canvas of 1280×720 canvas pixels, the same in the
 * projection, in the Regia's thumbnail and in the editor. With an image: the image on the left, its
 * details small underneath, the text on the right; without: the text takes the whole canvas, larger.
 * No credits under the pictures (the teacher, 20/09): they live in the credits page and the prints.
 */
export function ProjectedSlideView({
  slide,
  theme = DEFAULT_THEME,
  scale = 1,
  zoom = 0,
  pause = 'off',
  minimums = DEFAULT_MINIMUMS,
  onImage,
  onFit,
}: ProjectedSlideProps) {
  const asking = pause !== 'off' && slide.pause ? slide.pause : null;
  const main = slide.images[0];
  // During a pause the work stays small on the left, without its details: the question is about it.
  const details = asking ? [] : slide.images.slice(1);
  const zoomed = zoom >= 1 ? slide.images[zoom - 1] : undefined;
  const withImage = main !== undefined;
  const sizes = withImage ? TEXT_SIZES.withImage : TEXT_SIZES.textOnly;

  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<FitResult>({ fit: 1, overflow: false, scrolls: false });
  const report = useRef(onFit);
  report.current = onFit;

  // Lays the text out at a fit and measures it: the canvas is fixed, so the numbers are canvas pixels
  // whatever the transform around it. Again when the web fonts arrive.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the slide and the sizes are the layout.
  useLayoutEffect(() => {
    const b = box.current;
    const d = inner.current;
    if (!b || !d) return;
    const measure = () => {
      const result = fitText(
        (f) => {
          b.style.setProperty('--fit', String(f));
          return d.scrollHeight <= b.clientHeight + 1;
        },
        sizes,
        scale,
        minimums,
      );
      b.style.setProperty('--fit', String(result.fit));
      setFit((old) =>
        old.fit === result.fit && old.overflow === result.overflow && old.scrolls === result.scrolls
          ? old
          : result,
      );
      report.current?.(result);
    };
    measure();
    let live = true;
    document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
    };
  }, [slide, scale, minimums, withImage, zoomed, asking, pause]);

  if (zoomed) {
    const url = imageUrl(zoomed);
    const caption = zoomed.caption.trim();
    return (
      <div
        className="wall-canvas wall-zoom"
        data-theme={theme}
        data-zoom={zoom}
        style={canvasStyle(theme, scale)}
      >
        <Picture
          url={url}
          alt={imageAlt(zoomed, zoom - 1)}
          className="wall-zoom-image"
          onClick={onImage ? () => onImage(0) : undefined}
          action="Torna alla slide"
          style={{ maxHeight: caption ? CANVAS.height - 96 : CANVAS.height }}
        />
        {caption && (
          // The museum label under the zoomed picture, unless the slide defers it (then it is empty).
          <p className="wall-zoom-caption" style={{ fontSize: fontSize('extra', sizes, minimums) }}>
            {caption}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={`wall-canvas ${withImage ? 'wall-with-image' : 'wall-text-only'}${asking ? ' wall-pause' : ''}`}
      data-theme={theme}
      data-pause={asking ? pause : undefined}
      data-overflow={fit.overflow ? 'true' : undefined}
      data-scrolls={fit.scrolls ? 'true' : undefined}
      style={canvasStyle(theme, scale)}
    >
      {withImage && (
        <div className="wall-pictures">
          <Picture
            url={imageUrl(main)}
            alt={imageAlt(main, 0)}
            className="wall-main-image"
            onClick={onImage ? () => onImage(1) : undefined}
            action="Ingrandisci l’immagine"
            style={{ maxHeight: details.length > 0 ? '78%' : '100%' }}
          />
          {details.length > 0 && (
            <div className="wall-details">
              {details.map((d, k) => (
                <Picture
                  // biome-ignore lint/suspicious/noArrayIndexKey: the details are in order.
                  key={k}
                  url={imageUrl(d)}
                  alt={imageAlt(d, k + 1)}
                  className="wall-detail"
                  onClick={onImage ? () => onImage(k + 2) : undefined}
                  action="Ingrandisci il dettaglio"
                />
              ))}
            </div>
          )}
        </div>
      )}
      <div
        ref={box}
        className={`wall-text ${fit.scrolls ? 'wall-text-scrolls' : ''}`}
        // Enlarged, the text scrolls: reachable and scrollable from the keyboard too (WCAG 2.1.1).
        {...(fit.scrolls
          ? {
              tabIndex: 0,
              role: 'region',
              'aria-label': 'Testo della slide, scorre',
              'data-wall-scroll': '',
            }
          : {})}
      >
        <div ref={inner} className="wall-text-inner">
          {asking ? (
            <PauseText
              pause={asking}
              revealed={pause === 'answer'}
              sizes={sizes}
              minimums={minimums}
            />
          ) : (
            <SlideText slide={slide} sizes={sizes} minimums={minimums} />
          )}
        </div>
      </div>
    </div>
  );
}

function SlideText({
  slide,
  sizes,
  minimums,
}: {
  slide: ProjectedSlide;
  sizes: TextSizes;
  minimums: TextMinimums;
}) {
  const line = cardLine(slide);
  const extras: [string, string][] = (
    [
      ['Oggi', slide.today],
      ['Altre materie', slide.otherSubjects],
    ] as [string, string][]
  ).filter(([, text]) => text.trim());
  return (
    <>
      <h2 className="wall-title" style={{ fontSize: fontSize('title', sizes, minimums) }}>
        {slide.title}
      </h2>
      {line && (
        <p className="wall-card" style={{ fontSize: fontSize('extra', sizes, minimums) }}>
          {line}
        </p>
      )}
      {paragraphs(slide.text).map((p, k) => (
        <p
          // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs in order.
          key={k}
          className="wall-body"
          style={{ fontSize: fontSize('body', sizes, minimums) }}
        >
          {p}
        </p>
      ))}
      {slide.keyPoints.length > 0 && (
        <ul className="wall-points">
          {slide.keyPoints.map((p, k) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: key points in order.
              key={k}
              style={{ fontSize: fontSize('point', sizes, minimums) }}
            >
              <span className="wall-mark" aria-hidden="true" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      )}
      {extras.map(([label, text]) => (
        <p
          key={label}
          className="wall-extra"
          style={{ fontSize: fontSize('extra', sizes, minimums) }}
        >
          <span className="wall-label" style={{ fontSize: fontSize('label', sizes, minimums) }}>
            {label}
          </span>{' '}
          {text}
        </p>
      ))}
    </>
  );
}

const LETTERS = 'ABCDEFGH';

/**
 * The pause as the class sees it: «Domanda», the question, the options with their letter (on the
 * sheet one crosses the letter). Revealed, the right option says «giusta» in words and with a mark
 * (not only a colour), and the answer follows. Never below the minimum: the canvas shrinks the rest.
 */
function PauseText({
  pause,
  revealed,
  sizes,
  minimums,
}: {
  pause: SlidePause;
  revealed: boolean;
  sizes: TextSizes;
  minimums: TextMinimums;
}) {
  const closed = pause.kind === 'closed' && pause.options.length > 0;
  return (
    <>
      <p
        className="wall-label wall-pause-label"
        style={{ fontSize: fontSize('label', sizes, minimums) }}
      >
        Domanda
      </p>
      <h2 className="wall-title" style={{ fontSize: fontSize('title', sizes, minimums) }}>
        {pause.question}
      </h2>
      {closed && (
        <ol className="wall-options">
          {pause.options.map((option, k) => {
            const right = revealed && k === pause.correct;
            return (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: the options are in order (A, B, C).
                key={k}
                className={right ? 'wall-option wall-option-right' : 'wall-option'}
                style={{ fontSize: fontSize('point', sizes, minimums) }}
              >
                <span className="wall-letter">{LETTERS[k] ?? k + 1}</span>
                <span>{option}</span>
                {right && (
                  <strong className="wall-right">
                    <span aria-hidden="true">✓ </span>giusta
                  </strong>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {revealed && pause.answer.trim() && (
        <p className="wall-answer" style={{ fontSize: fontSize('body', sizes, minimums) }}>
          <span className="sr-only">Risposta: </span>
          {pause.answer}
        </p>
      )}
    </>
  );
}

/** An image of the wall; without an address (an attachment, until LEZ-12) its frame with the name. */
function Picture({
  url,
  alt,
  className,
  onClick,
  action,
  style,
}: {
  url: string | null;
  alt: string;
  className: string;
  onClick?: () => void;
  action: string;
  style?: CSSProperties;
}): ReactNode {
  const picture = url ? (
    // biome-ignore lint/performance/noImgElement: a static site, the image is the teacher's address.
    <img src={url} alt={alt} className={className} style={style} draggable={false} />
  ) : (
    <span role="img" aria-label={alt} className={`${className} wall-missing`} style={style}>
      {alt}
    </span>
  );
  if (!onClick) return picture;
  return (
    <button
      type="button"
      className="wall-image-button"
      onClick={onClick}
      title={action}
      aria-label={`${action}: ${alt}`}
    >
      {picture}
    </button>
  );
}
