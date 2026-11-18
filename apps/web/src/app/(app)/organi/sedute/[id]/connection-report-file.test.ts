import { describe, expect, it } from 'vitest';
import { MAX_CONNECTION_CSV_BYTES, readConnectionCsv } from './connection-report-file';

describe('connection report file', () => {
  it('reads UTF-8 with or without a BOM without changing the CSV', async () => {
    const csv = 'Email,Nome\r\nfinto@example.test,Niccolò\r\n';
    for (const prefix of ['', '\uFEFF']) {
      expect(await readConnectionCsv(new Blob([prefix + csv]))).toBe(csv);
    }
  });

  it('decodes both UTF-16 byte orders when a BOM declares them', async () => {
    const csv = 'Email,Nome\nfinto@example.test,Niccolò';
    for (const littleEndian of [true, false]) {
      const bytes = new Uint8Array((csv.length + 1) * 2);
      const view = new DataView(bytes.buffer);
      view.setUint16(0, 0xfeff, littleEndian);
      for (let i = 0; i < csv.length; i++)
        view.setUint16((i + 1) * 2, csv.charCodeAt(i), littleEndian);
      expect(await readConnectionCsv(new Blob([bytes]))).toBe(csv);
    }
  });

  it('refuses oversized files before reading them', async () => {
    let read = false;
    await expect(
      readConnectionCsv({
        size: MAX_CONNECTION_CSV_BYTES + 1,
        arrayBuffer: async () => {
          read = true;
          return new ArrayBuffer(0);
        },
      }),
    ).rejects.toThrow('400 kB');
    expect(read).toBe(false);
  });

  it('checks decoded character length too, including the exact limit', async () => {
    expect(await readConnectionCsv(new Blob(['a'.repeat(100_000)]))).toHaveLength(100_000);
    await expect(readConnectionCsv(new Blob(['a'.repeat(100_001)]))).rejects.toThrow('100000');
    await expect(readConnectionCsv(new Blob([]))).rejects.toThrow('100000');
  });

  it('refuses invalid UTF-8 and UTF-16 without a BOM instead of guessing', async () => {
    await expect(readConnectionCsv(new Blob([new Uint8Array([0xc3, 0x28])]))).rejects.toThrow(
      'Codifica non valida',
    );
    await expect(readConnectionCsv(new Blob([new Uint8Array([0x41, 0, 0x42, 0])]))).rejects.toThrow(
      'caratteri nulli',
    );
  });
});
