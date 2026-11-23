import type { Client } from '@registro/client';
import { TOOL_SCOPES } from '@registro/contracts';
import {
  buildVersion,
  STARTING_LINEAR,
  STARTING_SCALE,
  sampleCorrections,
  samplePaper,
} from '@registro/test-paper';
import { readDocument, serializeDocument, wrapDocument } from '@registro/tool-kit';
import { ConnectedPage, HelpPage, PrivacyPage, ToolProvider } from '@registro/tool-kit/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { useInside } from './app/inside';
import { DrawerPanel, VersionConflictDialog } from './components/drawer-panel';
import { PaperList } from './components/paper-list';
import { Formula, RichText } from './components/rich-text';
import { Sheet } from './components/sheet';
import {
  assessmentLabel,
  clientGateway,
  type RegisterGateway,
  sendOneByOne,
  sessionGateway,
} from './register-gateway';
import { scoreAll } from './scoring';
import { assessmentFile, insideRegisterApi, tool } from './tool';
import { emptyWork } from './work';

const render = (page: React.ReactNode) =>
  renderToStaticMarkup(<ToolProvider tool={tool}>{page}</ToolProvider>);

describe('Verifica', () => {
  it('asks the register only for the scopes of the assessment', () => {
    expect(tool.kind).toBe('assessment');
    expect(tool.scopes).toEqual(TOOL_SCOPES.assessment);
  });

  it('works alone when the deployment sets nothing', () => {
    expect(tool.config).toEqual({ register: null, googleClientId: null, basePath: '' });
    expect(insideRegisterApi(undefined)).toBeNull();
    expect(insideRegisterApi('https://api.scuola.example.it/')).toBe(
      'https://api.scuola.example.it',
    );
    expect(() => insideRegisterApi('http://api.scuola.example.it')).toThrow(/https/);
  });

  it('has its help and privacy pages, in the frame of the tools', () => {
    const help = render(<HelpPage />);
    expect(help).toContain('<h1 class="tool-title">Aiuto: Verifica</h1>');
    expect(help).toContain('aria-current="page"');
    expect(help).toContain('href="#main"');
    const privacy = render(<PrivacyPage />);
    expect(privacy).toContain('Privacy: Verifica');
    expect(privacy).toContain('restano nella pagina: mai nei file.');
    expect(privacy).not.toContain('drive.file');
    expect(render(<ConnectedPage />)).toContain('Collegamento al registro');
  });
});

describe('the file of the work', () => {
  it('saves and opens a whole test, with its corrections and no names', () => {
    const work = { ...emptyWork(7), paper: samplePaper(), corrections: sampleCorrections() };
    const text = serializeDocument(wrapDocument(assessmentFile, work));
    const read = readDocument(assessmentFile, text);
    expect(read).toMatchObject({ ok: true, migrated: false, document: { version: 3 } });
    if (read.ok) expect(read.document.data).toEqual(work);
    expect(text).not.toMatch(/givenName|familyName|studentId/);
  });

  it('opens a file of the first version, with its title', () => {
    const old = JSON.stringify({
      format: 'estia-tool',
      tool: 'assessment',
      version: 1,
      savedAt: '2026-11-19T10:00:00.000Z',
      data: { title: 'Verifica sul Rinascimento' },
    });
    const read = readDocument(assessmentFile, old);
    expect(read).toMatchObject({ ok: true, migrated: true });
    if (read.ok) expect(read.document.data.paper.header.title).toBe('Verifica sul Rinascimento');
  });

  it('opens a file of the second version, with no drawer item', () => {
    const work = { ...emptyWork(7), paper: samplePaper() };
    const { drawer: _drawer, ...second } = work;
    const old = JSON.stringify({
      format: 'estia-tool',
      tool: 'assessment',
      version: 2,
      savedAt: '2026-11-20T10:00:00.000Z',
      data: second,
    });
    const read = readDocument(assessmentFile, old);
    expect(read).toMatchObject({ ok: true, migrated: true });
    if (read.ok) expect(read.document.data).toEqual({ ...work, drawer: null });
  });

  it('keeps the drawer item and the version the work came from (TOOL-48)', () => {
    const drawer = { itemId: 'dwi_0123456789abcdefghjk', basedOn: 2 };
    const work = { ...emptyWork(7), paper: samplePaper(), drawer };
    const read = readDocument(
      assessmentFile,
      serializeDocument(wrapDocument(assessmentFile, work)),
    );
    expect(read).toMatchObject({ ok: true, document: { data: { drawer } } });
    const wrong = { ...work, drawer: { itemId: 'stu_0123456789abcdefghjk', basedOn: 2 } };
    const text = serializeDocument(wrapDocument(assessmentFile, wrong));
    expect(readDocument(assessmentFile, text)).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('refuses a damaged test', () => {
    const work = { ...emptyWork(), paper: { ...samplePaper(), sections: 'x' } };
    const text = serializeDocument(wrapDocument(assessmentFile, work as never));
    expect(readDocument(assessmentFile, text)).toMatchObject({ ok: false, reason: 'invalid' });
  });
});

describe('the sheet', () => {
  const draw = (row: 'A' | 'B', simplified: boolean, showKey: boolean) =>
    renderToStaticMarkup(
      <Sheet
        version={buildVersion(samplePaper(), { row, simplified })}
        showKey={showKey}
        editable={false}
        grid={STARTING_LINEAR}
        scale={STARTING_SCALE}
      />,
    );

  it('prints the header, every exercise and the points', () => {
    const html = draw('A', false, false);
    expect(html).toContain('Verifica di scienze: il moto e le forze');
    expect(html).toContain('Nome e cognome');
    expect(html).toContain('(4 punti)');
    expect(html).toContain('<math');
    expect(html).not.toContain('>Fila A');
    expect(html).not.toContain('Dai punti al voto');
  });

  it('marks row B and the key, with the table from points to grade', () => {
    expect(draw('B', false, false)).toContain('Fila B');
    const key = draw('A', false, true);
    expect(key).toContain('soluzioni per il docente');
    expect(key).toContain('Dai punti al voto (totale 22)');
    expect(key).toContain('metri al secondo / m/s');
  });

  it('shows the hints and leaves out exercises in the simplified version', () => {
    const html = draw('A', true, false);
    expect(html).toContain('Aiuto: Dividi lo spazio per il tempo.');
    expect(html).not.toContain('piano inclinato');
  });

  it('draws formulas as MathML with a text alternative, and broken ones as they are', () => {
    const html = renderToStaticMarkup(<RichText text={'Calcola $\\frac{1}{2}$ e **bene**'} />);
    expect(html).toContain('<mfrac>');
    expect(html).toContain('aria-label="(1)/(2)"');
    expect(html).toContain('<strong>bene</strong>');
    expect(renderToStaticMarkup(<Formula source={'\\frac{1'} />)).toContain('formula-broken');
  });
});

describe('correction and the register', () => {
  it('proposes a grade for every paper', () => {
    const work = { ...emptyWork(), paper: samplePaper(), corrections: sampleCorrections() };
    const scored = scoreAll(work, STARTING_SCALE);
    expect(scored.map((s) => [s.points, s.written, s.complete])).toEqual([
      [20, '9', true],
      [10, '5½', true],
      [11, '6', false],
    ]);
  });

  it('labels the assessments of the agenda in Italian', () => {
    expect(
      assessmentLabel({
        className: '2ª B',
        subjectName: 'Scienze',
        date: '2026-11-20',
        kind: 'written',
      }),
    ).toBe('2ª B · Scienze · 20/11/2026 · scritta');
  });

  /** A fake client that answers by path and keeps what it was sent. */
  function fakeClient(answers: Record<string, unknown>) {
    const sent: { method: string; path: string; init: unknown }[] = [];
    const call = (method: string) => async (path: string, init?: unknown) => {
      sent.push({ method, path, init });
      return path in answers
        ? { ok: true, status: 200, data: answers[path] }
        : { ok: false, status: 403, error: { code: 'forbidden', message: 'Non puoi.' } };
    };
    return { client: { get: call('get'), post: call('post') } as unknown as Client, sent };
  }

  it('sends proposals from outside, only grade and points as chosen', async () => {
    const { client, sent } = fakeClient({
      '/client/assessments': [
        {
          id: 'ass_1',
          classGroupId: 'cls_1',
          className: '2ª B',
          studyGroupId: null,
          subjectId: 'sub_1',
          subjectName: 'Scienze',
          date: '2026-11-20',
          kind: 'written',
          description: '',
        },
      ],
      '/client/assessments/{id}/students': [{ id: 'stu_1', givenName: 'Ada', familyName: 'Rossi' }],
      '/client/assessments/{id}/grade-proposals': { ids: ['gpr_1'] },
    });
    const gateway = clientGateway(client);
    const [a] = await gateway.assessments('2026-10-01', '2026-12-31');
    expect(a?.label).toBe('2ª B · Scienze · 20/11/2026 · scritta');
    if (!a) return;
    expect(await gateway.students(a)).toEqual([{ id: 'stu_1', name: 'Rossi Ada' }]);
    expect(await gateway.send(a, [{ studentId: 'stu_1', written: '7½' }])).toBe(1);
    expect(sent.at(-1)).toMatchObject({
      method: 'post',
      init: { path: { id: 'ass_1' }, body: { proposals: [{ studentId: 'stu_1', written: '7½' }] } },
    });
    await expect(gateway.grading()).rejects.toThrow('Non puoi.');
  });

  it('writes grades with the session from inside the register', async () => {
    const { client, sent } = fakeClient({
      '/me/agenda': {
        from: '2026-10-01',
        to: '2026-12-31',
        assessments: [
          {
            id: 'ass_1',
            classGroupId: 'cls_1',
            subjectId: 'sub_1',
            teacherId: 'usr_1',
            date: '2026-11-20',
            kind: 'oral',
            description: 'Il moto',
            studyGroupId: null,
            cancellation: null,
          },
        ],
        homework: [],
        assignments: [],
      },
      '/classes': [{ id: 'cls_1', name: '2ª B' }],
      '/subjects': [{ id: 'sub_1', name: 'Scienze' }],
      '/school/grade-scale-settings': { plusValue: 0.3, minusValue: 0.3 },
      '/classes/{id}/enrollments': [
        { student: { id: 'stu_2', givenName: 'Bruno', familyName: 'Verdi' } },
        { student: { id: 'stu_1', givenName: 'Ada', familyName: 'Bianchi' } },
      ],
      '/grades': { id: 'grd_1' },
      '/attachments': { id: 'att_1' },
    });
    const gateway = sessionGateway(client);
    expect(await gateway.grading()).toEqual({
      scale: { min: 1, max: 10, plusValue: 0.3, minusValue: 0.3 },
      keepPoints: false,
    });
    const [a] = await gateway.assessments('2026-10-01', '2026-12-31');
    expect(a?.label).toBe('2ª B · Scienze · 20/11/2026 · orale · Il moto');
    if (!a) return;
    expect((await gateway.students(a)).map((s) => s.name)).toEqual(['Bianchi Ada', 'Verdi Bruno']);
    await gateway.send(a, [{ studentId: 'stu_1', written: '6+' }]);
    expect(sent.at(-1)).toMatchObject({
      path: '/grades',
      init: {
        body: {
          studentId: 'stu_1',
          subjectId: 'sub_1',
          date: '2026-11-20',
          kind: 'oral',
          written: '6+',
        },
      },
    });
    await gateway.attachPaper?.(a, 'verifica.json', '{}');
    expect(sent.at(-1)).toMatchObject({
      path: '/attachments',
      init: { query: { ownerKind: 'assessment', ownerId: 'ass_1', filename: 'verifica.json' } },
    });
  });

  it('remembers each grade written inside the register, so a retry never writes it twice', async () => {
    const calls: string[] = [];
    const gateway = {
      mode: 'session',
      send: async (_a: unknown, grades: { studentId: string }[]) => {
        const id = grades[0]?.studentId ?? '';
        if (id === 'stu_2') throw new Error('Il registro non risponde.');
        calls.push(id);
        return 1;
      },
    } as unknown as RegisterGateway;
    const written: string[] = [];
    const assessment = {
      id: 'ass_1',
      classGroupId: 'cls_1',
      subjectId: 'sub_1',
      date: '2026-11-20',
      kind: 'written',
      label: '',
    };
    const items = ['stu_1', 'stu_2', 'stu_3'].map((studentId, i) => ({
      key: `p${i + 1}`,
      grade: { studentId, written: '7' },
    }));
    await expect(sendOneByOne(gateway, assessment, items, (k) => written.push(k))).rejects.toThrow(
      'non risponde',
    );
    expect(calls).toEqual(['stu_1']);
    expect(written).toEqual(['p1']);
  });
});

describe('inside the register (TOOL-49)', () => {
  const papers = [
    {
      id: 'dwi_00000000000000000001',
      title: 'Verifica sulle frazioni',
      folder: 'Seconde/Frazioni',
      classGroupId: 'cls_1',
      isTemplate: false,
      version: 3,
      exercises: 1,
      updatedAt: '2026-11-22T09:00:00.000Z',
    },
    {
      id: 'dwi_00000000000000000002',
      title: 'Modello di verifica scritta',
      folder: null,
      classGroupId: null,
      isTemplate: true,
      version: 1,
      exercises: 6,
      updatedAt: '2026-11-21T09:00:00.000Z',
    },
  ];
  const list = (shown: typeof papers | null) =>
    render(
      <PaperList
        papers={shown}
        error={null}
        retry={() => undefined}
        classes={[{ id: 'cls_1', name: '2ª B' }]}
        where="Nel registro."
        onNew={() => undefined}
        onFromTemplate={() => undefined}
        onOpen={() => undefined}
        onDuplicate={() => undefined}
        onWithdraw={async () => 'done'}
        onImport={() => undefined}
      />,
    );

  it('lists the tests with folder, class, exercises and the gestures of each', () => {
    const html = list(papers);
    expect(html).toContain('Le tue prove');
    expect(html).toContain('2 di 2');
    expect(html).toContain('Seconde › Frazioni · 2ª B · 1 esercizio');
    expect(html).toContain('Modello · 6 esercizi');
    expect(html).toContain('Nuova prova da un modello');
    expect(html).toContain('aria-label="Apri «Verifica sulle frazioni»"');
    expect(html).toContain('aria-label="Duplica «Verifica sulle frazioni»"');
    expect(html).toContain('aria-label="Ritira «Verifica sulle frazioni»"');
    // No Drive and no «Salva su file» among the ways to keep a test inside the register.
    expect(html).not.toContain('Drive');
    expect(html).not.toContain('Salva su file');
    expect(list([])).toContain('Ancora nessuna prova nel registro.');
    // The withdrawn ones are found again on request (TOOL-48: never deleted).
    const withWithdrawn = render(
      <PaperList
        papers={papers}
        error={null}
        retry={() => undefined}
        classes={[]}
        where="Nel registro."
        onNew={() => undefined}
        onFromTemplate={() => undefined}
        onOpen={() => undefined}
        onDuplicate={() => undefined}
        onWithdraw={async () => 'done'}
        onImport={() => undefined}
        loadWithdrawn={async () => []}
      />,
    );
    expect(withWithdrawn).toContain('Prove ritirate');
    expect(withWithdrawn).toContain('aria-expanded="false"');
    expect(html).not.toContain('Prove ritirate');
    expect(list(null)).toContain('Apro le tue prove');
  });

  it('saves in the register and only exports a file, and says a version saved meanwhile', () => {
    const html = render(
      <DrawerPanel
        unsaved
        version={2}
        savedAt={null}
        description={{ folder: 'Seconde', classGroupId: null, isTemplate: true }}
        classes={[{ id: 'cls_1', name: '2ª B' }]}
        busy={false}
        onDescribe={() => undefined}
        onSave={() => undefined}
        onDownload={() => undefined}
        onBack={() => undefined}
      />,
    );
    expect(html).toContain('Versione 2 nel registro.');
    expect(html).toContain('Modifiche non salvate nel registro');
    expect(html).toContain('aria-keyshortcuts="Meta+S Control+S"');
    expect(html).toContain('Scarica');
    expect(html).not.toContain('Drive');
    expect(html).not.toContain('Salva su file');
    const conflict = render(
      <VersionConflictDialog
        message="Nel frattempo è stata salvata la versione 3."
        busy={false}
        onReopen={() => undefined}
        onSaveAsNew={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(conflict).toContain('role="dialog"');
    expect(conflict).toContain('non è stata sovrascritta');
    // The safe choice first: Invio pressed by habit keeps the work of this page.
    expect(conflict.indexOf('Salva come prova nuova')).toBeLessThan(
      conflict.indexOf('Riapri l’ultima versione'),
    );
  });

  it('stays alone, as before, when the deployment names no register session', () => {
    function Probe() {
      return <span>{useInside(null).status}</span>;
    }
    expect(render(<Probe />)).toContain('alone');
    function Asking() {
      return <span>{useInside('https://api.scuola.example.it').status}</span>;
    }
    expect(render(<Asking />)).toContain('probing');
  });
});
