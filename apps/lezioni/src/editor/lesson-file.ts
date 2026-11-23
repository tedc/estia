import { emptyDeck, type FileResult, fromFile, type LessonDeck } from '@registro/lesson-deck';
import { type DocumentSpec, FILE_FORMAT } from '@registro/tool-kit';

/**
 * The work of «Lezioni» in the browser, in a file and in Drive: the presentation itself (file v1 of
 * docs/formats/lezioni.md) inside the envelope of the tools (`estia-tool`, tool `lessons`). The envelope
 * has its own version; the presentation inside has its `format`, which `fromFile` migrates.
 */
export const lessonFile: DocumentSpec<LessonDeck> = {
  tool: 'lessons',
  version: 1,
  empty: () => emptyDeck('generic'),
  parse: (data) => {
    const read = fromFile(data);
    return read.ok ? read.deck : null;
  },
};

/**
 * Reads a lesson from a file's text, either way it was written: saved by the tool (the envelope) or
 * written by an agent, by arthistory or by hand (the presentation alone). Never throws.
 */
export function readLessonText(text: string): FileResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Il file non è un JSON valido.' };
  }
  if (data && typeof data === 'object' && (data as { format?: unknown }).format === FILE_FORMAT) {
    const envelope = data as { tool?: unknown; data?: unknown };
    if (envelope.tool !== lessonFile.tool)
      return { ok: false, error: 'Il file è di un altro strumento: aprilo con quello.' };
    return fromFile(envelope.data);
  }
  return fromFile(data);
}
