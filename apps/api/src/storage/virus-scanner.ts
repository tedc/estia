import { connect } from 'node:net';
import type { AppConfig } from '../config';

export type ScanResult = { clean: true } | { clean: false; signature: string };

/** Checks the bytes of an attachment before they are stored. */
export interface VirusScanner {
  scan(bytes: Buffer): Promise<ScanResult>;
}

/** The EICAR test file: what every antivirus reports, used to prove the chain works. */
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

/**
 * Development and tests: recognises only the EICAR test file. It protects from nothing real; in
 * production the scanner is ClamAV (`VIRUS_SCANNER=clamd`).
 */
export class TestSignatureScanner implements VirusScanner {
  async scan(bytes: Buffer): Promise<ScanResult> {
    return bytes.includes(EICAR)
      ? { clean: false, signature: 'Eicar-Test-Signature' }
      : { clean: true };
  }
}

/**
 * ClamAV through its daemon (clamd), with the INSTREAM command over TCP: the bytes in chunks,
 * each prefixed by its length, then a zero length; clamd answers `stream: OK` or
 * `stream: <signature> FOUND`. Anything else (daemon down, timeout) is an error, never «clean».
 */
export class ClamdScanner implements VirusScanner {
  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly timeoutMs = 15_000,
  ) {}

  scan(bytes: Buffer): Promise<ScanResult> {
    return new Promise((resolve, reject) => {
      const socket = connect(this.port, this.host);
      const chunks: Buffer[] = [];
      socket.setTimeout(this.timeoutMs, () => socket.destroy(new Error('clamd timeout')));
      socket.on('error', reject);
      socket.on('data', (data) => chunks.push(data));
      socket.on('end', () => {
        const reply = Buffer.concat(chunks).toString('utf8').replace(/\0/g, '').trim();
        if (reply.endsWith('OK')) resolve({ clean: true });
        else if (reply.endsWith('FOUND'))
          resolve({
            clean: false,
            signature: reply.replace(/^stream:\s*/, '').replace(/\s*FOUND$/, ''),
          });
        else reject(new Error(`clamd: ${reply}`));
      });
      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        for (let at = 0; at < bytes.length; at += 64 * 1024) {
          const chunk = bytes.subarray(at, at + 64 * 1024);
          const size = Buffer.alloc(4);
          size.writeUInt32BE(chunk.length);
          socket.write(size);
          socket.write(chunk);
        }
        socket.end(Buffer.alloc(4));
      });
    });
  }
}

export function createVirusScanner(config: AppConfig): VirusScanner | null {
  if (config.VIRUS_SCANNER === 'clamd')
    return new ClamdScanner(config.CLAMD_HOST as string, config.CLAMD_PORT);
  if (config.VIRUS_SCANNER === 'test-signature') return new TestSignatureScanner();
  return null;
}
