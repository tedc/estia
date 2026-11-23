'use client';

import type { PausePhase, ProjectedSlide } from '@registro/lesson-deck';
import { useLayoutEffect, useRef, useState } from 'react';
import { CANVAS, type FitResult, type TextMinimums } from '../canvas/canvas';
import type { LessonTheme } from '../canvas/themes';
import { ProjectedSlideView } from './projected-slide';
import { ScaledCanvas } from './scaled-canvas';

/**
 * The slide small, as it is on the wall: the same canvas scaled (for the Regia, LEZ-9, and the
 * editor, LEZ-11). When the slide does not fit even at the minimum size it says «Troppo lunga» in
 * words, not only with a colour, under the canvas (the canvas itself stays the wall).
 */
export function SlideThumbnail({
  slide,
  theme,
  scale = 1,
  zoom = 0,
  pause = 'off',
  width = 320,
  minimums,
  label,
  onImage,
  fluid = false,
}: {
  slide: ProjectedSlide;
  theme?: LessonTheme;
  scale?: number;
  zoom?: number;
  pause?: PausePhase;
  /** The width of the thumbnail in screen pixels; the height follows 16:9. */
  width?: number;
  minimums?: TextMinimums;
  /** What the thumbnail is («Sul muro adesso», «Slide 3»): its accessible name. */
  label: string;
  onImage?: (which: number) => void;
  /**
   * `width` is the most it takes: narrower when its column is (320 px, the text zoomed to 400%), so it
   * never makes the page scroll sideways (WCAG 1.4.10). The canvas stays the wall, only smaller.
   */
  fluid?: boolean;
}) {
  const [fit, setFit] = useState<FitResult | null>(null);
  const figure = useRef<HTMLElement>(null);
  const [room, setRoom] = useState(width);
  useLayoutEffect(() => {
    const el = figure.current;
    if (!fluid || !el) return;
    const measure = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      // Less the border of the canvas (1 px a side).
      if (w > 2) setRoom(Math.min(width, w - 2));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fluid, width]);
  const shown = fluid ? room : width;
  return (
    <figure
      ref={figure}
      className="thumbnail"
      style={fluid ? { width: '100%', maxWidth: width } : { width }}
      data-overflow={fit?.overflow ? 'true' : undefined}
    >
      <ScaledCanvas fixedScale={shown / CANVAS.width} className="thumbnail-canvas">
        <ProjectedSlideView
          slide={slide}
          theme={theme}
          scale={scale}
          zoom={zoom}
          pause={pause}
          minimums={minimums}
          onImage={onImage}
          onFit={setFit}
        />
      </ScaledCanvas>
      <figcaption className="thumbnail-caption">
        <span>{label}</span>
        {fit?.overflow && (
          <strong className="thumbnail-overflow">
            Troppo lunga: anche al carattere minimo non entra. Accorcia il testo o dividi la slide.
          </strong>
        )}
      </figcaption>
    </figure>
  );
}
