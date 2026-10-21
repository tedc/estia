import { createServer, type Server } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { error, type SchoolFixture, setUpSchool } from '../../test/school';
import { ClamdScanner } from '../storage/virus-scanner';

const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
const PDF = (extra = '') => Buffer.from(`%PDF-1.7\n${extra}\n1 0 obj << >> endobj\n%%EOF\n`);

/** An infected file is refused with a stable code before any byte is stored. */
describe.skipIf(!HAS_TEST_DATABASE)('antivirus on attachments', () => {
  let h: Harness;
  let s: SchoolFixture;
  let communication: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    communication = (
      await s.teacher.client.post('/communications', {
        title: 'Uscita al museo',
        body: 'In allegato il programma.',
        audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
      })
    ).json().id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses the EICAR test file and accepts a clean one', async () => {
    const query = `ownerKind=communication&ownerId=${communication}&filename=programma.pdf`;
    expect(error(await s.teacher.client.postBytes(`/attachments?${query}`, PDF(EICAR)))).toEqual([
      422,
      'file_infected',
    ]);
    expect((await s.teacher.client.postBytes(`/attachments?${query}`, PDF())).statusCode).toBe(201);
  });
});

describe('ClamAV driver', () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    // A tiny clamd: reads the INSTREAM chunks and answers like the daemon.
    server = createServer((socket) => {
      let data = Buffer.alloc(0);
      socket.on('data', (chunk) => {
        data = Buffer.concat([data, chunk]);
        if (data.subarray(-4).equals(Buffer.alloc(4))) {
          socket.end(
            data.includes(EICAR) ? 'stream: Eicar-Test-Signature FOUND\0' : 'stream: OK\0',
          );
        }
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as { port: number }).port;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('speaks INSTREAM and reads the verdict', async () => {
    const scanner = new ClamdScanner('127.0.0.1', port);
    expect(await scanner.scan(Buffer.from(EICAR))).toEqual({
      clean: false,
      signature: 'Eicar-Test-Signature',
    });
    expect(await scanner.scan(Buffer.from('ciao'))).toEqual({ clean: true });
  });

  it('never says clean when the daemon is not there', async () => {
    await expect(new ClamdScanner('127.0.0.1', 1).scan(Buffer.from('x'))).rejects.toThrow();
  });
});
