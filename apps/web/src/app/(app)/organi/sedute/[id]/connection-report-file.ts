export const MAX_CONNECTION_CSV_BYTES = 400_000;

/** Bound the read before allocating; UTF-16 is accepted only with an explicit byte-order mark. */
export async function readConnectionCsv(file: Pick<File, 'size' | 'arrayBuffer'>): Promise<string> {
  if (file.size > MAX_CONNECTION_CSV_BYTES)
    throw new Error('Il file supera 400 kB. Riducilo a non più di 100000 caratteri.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : 'utf-8';
  let csv: string;
  try {
    csv = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Codifica non valida: salva il CSV in UTF-8 oppure in UTF-16 con BOM.');
  }
  if (csv.includes('\0'))
    throw new Error('Il CSV contiene caratteri nulli: salvalo in UTF-8 o in UTF-16 con BOM.');
  if (!csv.length || csv.length > 100_000)
    throw new Error('Il CSV deve contenere da 1 a 100000 caratteri.');
  return csv;
}
