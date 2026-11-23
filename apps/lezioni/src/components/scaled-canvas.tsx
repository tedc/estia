'use client';

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { CANVAS } from '../canvas/canvas';

/** How much a canvas of 1280×720 shrinks or grows to fit a box, without stretching it. */
export function canvasScale(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return 0;
  return Math.min(width / CANVAS.width, height / CANVAS.height);
}

/**
 * The canvas fitted to the space it has, with one transform: the projection full screen and the
 * thumbnail of the Regia are the same 1280×720 canvas, so what the teacher sees small is the wall.
 * Two levels: the outer box has the real size of the scaled canvas (so it centres); the canvas stays
 * 1280×720 inside it. Hidden until measured, so the projector never flashes a slide at full size.
 */
export function ScaledCanvas({
  children,
  className = '',
  fixedScale,
}: {
  children: ReactNode;
  className?: string;
  /** A known scale (a thumbnail of a given width): no measuring. */
  fixedScale?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  const scale = fixedScale ?? measured;

  useLayoutEffect(() => {
    if (fixedScale !== undefined) return;
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setMeasured(canvasScale(width, height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fixedScale]);

  return (
    <div ref={box} className={`scaled-canvas ${className}`}>
      <div
        className="scaled-canvas-frame"
        style={{
          width: CANVAS.width * scale,
          height: CANVAS.height * scale,
          visibility: scale > 0 ? 'visible' : 'hidden',
        }}
      >
        <div
          className="scaled-canvas-stage"
          data-scale={scale}
          style={{
            width: CANVAS.width,
            height: CANVAS.height,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
