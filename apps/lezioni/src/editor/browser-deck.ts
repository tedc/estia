import type { LessonDeck } from '@registro/lesson-deck';
import { loadFromBrowser } from '@registro/tool-kit';
import { lessonFile } from './lesson-file';

/**
 * The lesson being written in «Scrivi», from this browser's copy; null when there is none or the
 * browser keeps nothing. The Regia (`?d=scrivi`) and the page «Stampa» open it the same way.
 */
export function editorDeck(): LessonDeck | null {
  try {
    const read = loadFromBrowser(window.localStorage, lessonFile);
    return read?.ok ? read.document.data : null;
  } catch {
    return null;
  }
}
