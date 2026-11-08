/**
 * Uploaded files: the type is read from the content (magic bytes), never trusted from the name
 * or the browser; size and types are limited; the name shown is cleaned and never used as a path.
 */

/** The types a school may attach by default: documents and images. A parameter. */
export const DEFAULT_ALLOWED_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
] as const;

/** Office documents are ZIP containers: recognised by their extension inside a ZIP. */
const ZIP_TYPES_BY_EXTENSION: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
};

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((b, i) => bytes[offset + i] === b);
}

/** The content type the bytes really are, or `null` if not one we recognise. */
export function detectFileType(bytes: Uint8Array, filename: string): string | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8))
    return 'image/webp';
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    const extension = filename.toLowerCase().split('.').pop() ?? '';
    return ZIP_TYPES_BY_EXTENSION[extension] ?? null;
  }
  if (filename.toLowerCase().endsWith('.json') && isJsonDocument(bytes)) return 'application/json';
  return null;
}

/**
 * A `.json` file has no magic bytes: it is one when the whole content is UTF-8 text that parses
 * to an object or an array (the file of the test composer, PRV-1). Allowed only where an owner
 * asks for it (`ASSESSMENT_PAPER_TYPES`), never by default.
 */
function isJsonDocument(bytes: Uint8Array): boolean {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null;
  } catch {
    return false;
  }
}

/** A name safe to show and to send back in `Content-Disposition`: no path, no control chars. */
export function cleanFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  // biome-ignore lint/suspicious/noControlCharactersInRegex: removing control characters.
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '').trim();
  const limited = cleaned.length > 120 ? cleaned.slice(cleaned.length - 120) : cleaned;
  return limited === '' || limited === '.' || limited === '..' ? 'file' : limited;
}

export interface UploadDraft {
  bytes: Uint8Array;
  filename: string;
  maxBytes: number;
  allowedTypes?: readonly string[];
}

export type UploadCheck =
  | { ok: true; contentType: string; filename: string }
  | { ok: false; reason: 'empty' | 'too_large' | 'type_not_recognised' | 'type_not_allowed' };

export function checkUpload(draft: UploadDraft): UploadCheck {
  if (draft.bytes.length === 0) return { ok: false, reason: 'empty' };
  if (draft.bytes.length > draft.maxBytes) return { ok: false, reason: 'too_large' };
  const filename = cleanFilename(draft.filename);
  const contentType = detectFileType(draft.bytes, filename);
  if (contentType === null) return { ok: false, reason: 'type_not_recognised' };
  if (!(draft.allowedTypes ?? DEFAULT_ALLOWED_TYPES).includes(contentType))
    return { ok: false, reason: 'type_not_allowed' };
  return { ok: true, contentType, filename };
}
