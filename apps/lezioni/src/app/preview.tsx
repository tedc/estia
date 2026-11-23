'use client';

import { ToolFrame, toolHref, useTool } from '@registro/tool-kit/react';
import { Segmented } from '@registro/ui/blocks';
import { useMemo, useState } from 'react';
import { LESSON_THEMES, type LessonTheme, THEMES } from '../canvas/themes';
import { wallDeck } from '../canvas/wall';
import { SlideThumbnail } from '../components/slide-thumbnail';
import { demoDeck } from '../demo';

/**
 * The preview of the canvas (LEZ-8): the invented presentation as the wall draws it, slide by slide,
 * in the three themes. Every thumbnail is the wall itself scaled, so a slide that is «troppo lunga»
 * here is too long in class. The Regia (LEZ-9) and the editor (LEZ-11) use the same thumbnail.
 */
export function Preview() {
  const deck = useMemo(() => wallDeck(demoDeck()), []);
  const [theme, setTheme] = useState<LessonTheme>('lavagna');
  const tool = useTool();
  return (
    <ToolFrame current="tool">
      <h1 className="tool-title">Anteprima della tela</h1>
      <p className="muted">
        «{deck.title}», una lezione inventata: ogni miniatura è la tela del muro (1280×720)
        rimpicciolita.
      </p>
      <p className="preview-actions">
        <a className="btn accent" href={toolHref(tool, '/scrivi/')}>
          Scrivi una lezione
        </a>
        <a className="btn line" href={toolHref(tool, '/regia/')}>
          Apri la Regia con questa lezione
        </a>
        <a className="btn line" href={toolHref(tool, '/stampa/')}>
          Stampa dispensa, scaletta e foglio
        </a>
      </p>
      <Segmented
        label="Tema della proiezione"
        value={theme}
        options={LESSON_THEMES.map((t) => [t, THEMES[t].label] as const)}
        onChange={setTheme}
      />
      <ol className="preview-grid">
        {deck.slides.map((slide, k) => (
          <li key={slide.id}>
            <SlideThumbnail
              fluid
              slide={slide}
              theme={theme}
              label={`Slide ${k + 1}: ${slide.title}`}
            />
            {slide.pause && (
              <>
                <SlideThumbnail
                  fluid
                  slide={slide}
                  theme={theme}
                  pause="question"
                  label={`Slide ${k + 1}, la domanda`}
                />
                <SlideThumbnail
                  fluid
                  slide={slide}
                  theme={theme}
                  pause="answer"
                  label={`Slide ${k + 1}, la risposta svelata`}
                />
              </>
            )}
          </li>
        ))}
      </ol>
    </ToolFrame>
  );
}
