/**
 * The work of a tool as a file anyone can keep: JSON with the tool and the version of its
 * format, so a file saved today opens tomorrow (the tool migrates it) and a file of another tool
 * is recognised and refused. The same envelope goes to the browser, to a file and to Drive.
 */

export const FILE_FORMAT = 'estia-tool';

export interface ToolDocument<T> {
  format: typeof FILE_FORMAT;
  /** Which tool wrote it: `timetable`, `substitutions`, `assessment`. */
  tool: string;
  /** The version of the tool's format: grows when the shape of `data` changes. */
  version: number;
  /** ISO time of the save. */
  savedAt: string;
  data: T;
}

/** What one tool says about its files. */
export interface DocumentSpec<T> {
  tool: string;
  version: number;
  /** A new, empty work. */
  empty: () => T;
  /** The data of the current version, or null if it is not (a damaged or hand-edited file). */
  parse: (data: unknown) => T | null;
  /** From an older version to the next one; called once for each step. */
  migrate?: (data: unknown, fromVersion: number) => unknown;
}

export type ReadFailure =
  | 'not_json'
  | 'not_a_tool_file'
  | 'other_tool'
  | 'newer_version'
  | 'invalid';

export const READ_MESSAGES: Record<ReadFailure, string> = {
  not_json: 'Il file non è un file salvato da uno strumento (JSON).',
  not_a_tool_file: 'Il file non è un file salvato da uno strumento.',
  other_tool: 'Il file è di un altro strumento: aprilo con quello.',
  newer_version: 'Il file è di una versione più nuova dello strumento: aggiorna la pagina.',
  invalid: 'Il file è danneggiato o è stato modificato a mano: non si può aprire.',
};

export type ReadResult<T> =
  | { ok: true; document: ToolDocument<T>; migrated: boolean }
  | { ok: false; reason: ReadFailure; message: string };

export function wrapDocument<T>(spec: DocumentSpec<T>, data: T, now = new Date()): ToolDocument<T> {
  return {
    format: FILE_FORMAT,
    tool: spec.tool,
    version: spec.version,
    savedAt: now.toISOString(),
    data,
  };
}

export function serializeDocument<T>(document: ToolDocument<T>): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}

/** Reads a file or a saved copy; never throws, says why it cannot open. */
export function readDocument<T>(spec: DocumentSpec<T>, text: string): ReadResult<T> {
  const fail = (reason: ReadFailure): ReadResult<T> => ({
    ok: false,
    reason,
    message: READ_MESSAGES[reason],
  });
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('not_json');
  }
  if (!raw || typeof raw !== 'object') return fail('not_a_tool_file');
  const env = raw as Partial<ToolDocument<unknown>>;
  if (env.format !== FILE_FORMAT || typeof env.tool !== 'string' || !Number.isInteger(env.version))
    return fail('not_a_tool_file');
  if (env.tool !== spec.tool) return fail('other_tool');
  let version = env.version as number;
  if (version > spec.version) return fail('newer_version');
  if (version < 1) return fail('invalid');
  let data = env.data;
  const migrated = version < spec.version;
  while (version < spec.version) {
    if (!spec.migrate) return fail('invalid');
    data = spec.migrate(data, version);
    version += 1;
  }
  const parsed = spec.parse(data);
  if (parsed === null) return fail('invalid');
  return {
    ok: true,
    migrated,
    document: {
      format: FILE_FORMAT,
      tool: spec.tool,
      version: spec.version,
      savedAt: typeof env.savedAt === 'string' ? env.savedAt : new Date(0).toISOString(),
      data: parsed,
    },
  };
}

/** The name of a file to download: the tool, the title of the work, the day. */
export function fileNameOf(tool: string, title: string, now = new Date()): string {
  const slug =
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || tool;
  return `${slug}-${now.toISOString().slice(0, 10)}.json`;
}

/** The browser's copy (localStorage): the work is still there when the page is opened again. */
export function browserKey(tool: string): string {
  return `estia.${tool}.document`;
}

export type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function saveToBrowser<T>(storage: BrowserStorage, document: ToolDocument<T>): boolean {
  try {
    storage.setItem(browserKey(document.tool), serializeDocument(document));
    return true;
  } catch {
    // Full or forbidden (private browsing): the file and Drive still work.
    return false;
  }
}

export function loadFromBrowser<T>(
  storage: BrowserStorage,
  spec: DocumentSpec<T>,
): ReadResult<T> | null {
  const text = storage.getItem(browserKey(spec.tool));
  return text === null ? null : readDocument(spec, text);
}

export function forgetBrowserCopy(storage: BrowserStorage, tool: string): void {
  storage.removeItem(browserKey(tool));
}
