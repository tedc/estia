'use client';

import { fileNameOf, serializeDocument, sessionClient } from '@registro/tool-kit';
import { type ToolDocumentState, ToolWorkspace } from '@registro/tool-kit/react';
import { useToast } from '@registro/ui/toast';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DrawerPanel,
  type PanelDescription,
  VersionConflictDialog,
} from '../components/drawer-panel';
import { PaperList, type WithdrawResult } from '../components/paper-list';
import {
  type DrawerGateway,
  type DrawerPaper,
  GivenPaperError,
  hasWork,
  markOf,
  type PaperDescription,
  SAVED_MARK_KEY,
  saveWork,
  sessionDrawer,
  titleOfWork,
} from '../drawer';
import { type RegisterAssessment, type RegisterGateway, sessionGateway } from '../register-gateway';
import { sessionApiUrl } from '../tool';
import { type AssessmentWork, assessmentFile } from '../work';
import { Composer } from './workspace';

/** The tool inside the register: the school, the register's routes and the teacher's drawer. */
export interface Inside {
  school: string;
  gateway: RegisterGateway;
  drawer: DrawerGateway;
}

export type Where =
  | { status: 'probing' }
  | { status: 'alone' }
  | { status: 'inside'; inside: Inside };

/**
 * Whether the tool runs inside the register: published with `NEXT_PUBLIC_REGISTER_SESSION_API_URL`
 * and a session answering. Without the address it is alone at once, as before (TOOL-49 point 6);
 * with it and no session, alone after the question.
 */
export function useInside(url: string | null = sessionApiUrl): Where {
  const [where, setWhere] = useState<Where>(url ? { status: 'probing' } : { status: 'alone' });
  useEffect(() => {
    if (!url) return;
    let live = true;
    sessionClient(url)
      .get('/me/school')
      .then((answer) => {
        if (!live) return;
        if (!answer.ok) return setWhere({ status: 'alone' });
        const client = sessionClient(url, answer.data.schoolId);
        setWhere({
          status: 'inside',
          inside: {
            school: answer.data.schoolName,
            gateway: sessionGateway(client),
            drawer: sessionDrawer(client),
          },
        });
      })
      .catch(() => live && setWhere({ status: 'alone' }));
    return () => {
      live = false;
    };
  }, [url]);
  return where;
}

const EMPTY_PANEL: PanelDescription = { folder: '', classGroupId: null, isTemplate: false };

const marks = new WeakMap<object, string>();
/** The fingerprint of a work, once per object: the work changes as a new object. */
function markOfWork(work: AssessmentWork): string {
  let mark = marks.get(work);
  if (mark === undefined) {
    mark = markOf(work);
    marks.set(work, mark);
  }
  return mark;
}

function readMark(): string | null {
  try {
    return window.localStorage.getItem(SAVED_MARK_KEY);
  } catch {
    return null;
  }
}

function writeMark(mark: string): void {
  try {
    window.localStorage.setItem(SAVED_MARK_KEY, mark);
  } catch {
    // Private browsing: the copy is then always said to be unsaved, the safe side.
  }
}

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Il registro non risponde.');
const LOSS = 'Le modifiche non salvate nel registro andranno perse. Continuo?';

/**
 * «Verifica» inside the register (TOOL-49): it opens on the teacher's tests in the drawer of the
 * register; «Salva» makes a version there; a version saved meanwhile is never written over; a
 * template makes new tests; the saved version is the paper of an assessment. The browser's copy
 * only protects what is not saved yet.
 */
export function InsideWorkspace({ inside }: { inside: Inside }) {
  const toast = useToast();
  const { drawer } = inside;
  const [screen, setScreen] = useState<'list' | 'work'>('list');
  const [papers, setPapers] = useState<DrawerPaper[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  /** The description as the drawer has it, and the sheet's title when it was read. */
  const [known, setKnown] = useState<{ d: PaperDescription; sheetTitle: string } | null>(null);
  const [panel, setPanel] = useState<PanelDescription>(EMPTY_PANEL);
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [mark, setMark] = useState<string | null>(null);
  const docRef = useRef<ToolDocumentState<AssessmentWork> | null>(null);
  const running = useRef(false);

  const load = useCallback(() => {
    setError(null);
    setPapers(null);
    drawer
      .papers()
      .then(setPapers)
      .catch((e: unknown) => setError(messageOf(e)));
  }, [drawer]);
  useEffect(load, [load]);
  useEffect(() => {
    setMark(readMark());
    drawer
      .classes()
      .then(setClasses)
      .catch(() => setClasses([]));
  }, [drawer]);

  const dirty = (doc: ToolDocumentState<AssessmentWork>) =>
    doc.ready && hasWork(doc.data) && markOfWork(doc.data) !== mark;

  function remember(work: AssessmentWork) {
    const m = markOf(work);
    setMark(m);
    writeMark(m);
  }

  function describeFrom(paper: DrawerPaper | null, sheetTitle: string) {
    setKnown(
      paper
        ? {
            d: {
              title: paper.title,
              folder: paper.folder ?? '',
              classGroupId: paper.classGroupId,
              isTemplate: paper.isTemplate,
            },
            sheetTitle,
          }
        : null,
    );
    setPanel(
      paper
        ? {
            folder: paper.folder ?? '',
            classGroupId: paper.classGroupId,
            isTemplate: paper.isTemplate,
          }
        : EMPTY_PANEL,
    );
    setSavedAt(null);
    setConflict(null);
  }

  async function openPaper(doc: ToolDocumentState<AssessmentWork>, paper: DrawerPaper) {
    try {
      const { text, version } = await drawer.open(paper.id);
      const result = doc.open(text, { target: 'register' });
      if (!result.ok) {
        toast.error(new Error(result.message));
        return;
      }
      const work = { ...result.document.data, drawer: { itemId: paper.id, basedOn: version } };
      doc.update(work);
      // A version of an older file opens migrated: saving it again writes the new format.
      if (!result.migrated) {
        doc.markSaved('register');
        remember(work);
      }
      describeFrom(paper, work.paper.header.title.trim());
      setScreen('work');
    } catch (e) {
      toast.error(e);
    }
  }

  /**
   * «Salva» (and ⌘S): a version of the drawer. A change made while the save was on its way stays
   * marked as not saved. Returns where the work now is, or null (conflict, failure).
   */
  async function save(
    doc: ToolDocumentState<AssessmentWork>,
    asNew = false,
  ): Promise<{ itemId: string; basedOn: number } | null> {
    if (running.current) return null;
    running.current = true;
    setBusy(true);
    const work = doc.data;
    const sheetTitle = work.paper.header.title.trim();
    // The title follows the sheet once the sheet's title changes; a copy keeps its own till then.
    const title =
      known && !asNew && sheetTitle === known.sheetTitle ? known.d.title : titleOfWork(work);
    const description: PaperDescription = { title, ...panel, folder: panel.folder.trim() };
    try {
      const outcome = await saveWork(
        drawer,
        asNew ? { ...work, drawer: null } : work,
        description,
        asNew ? null : (known?.d ?? null),
      );
      if (outcome.kind === 'conflict') {
        setConflict(outcome.message);
        return null;
      }
      const origin = { itemId: outcome.id, basedOn: outcome.version };
      const now = docRef.current?.data ?? work;
      const untouched = markOfWork(now) === markOfWork(work);
      doc.update((w) => ({ ...w, drawer: origin }));
      if (untouched) {
        doc.markSaved('register');
        remember({ ...work, drawer: origin });
      }
      setKnown({ d: description, sheetTitle });
      setSavedAt(new Date());
      setConflict(null);
      toast.ok(
        outcome.same
          ? 'Nessuna modifica da salvare: nel registro c’è già questa versione.'
          : outcome.created
            ? 'Salvata tra le tue prove del registro.'
            : `Salvata la versione ${outcome.version} nel registro.`,
      );
      return origin;
    } catch (e) {
      toast.error(e);
      return null;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  /** Point 5: the saved version, saved first if needed, as the paper of the assessment. */
  async function givePaper(assessment: RegisterAssessment): Promise<boolean> {
    const doc = docRef.current;
    if (!doc) return false;
    const origin = doc.data.drawer && !dirty(doc) ? doc.data.drawer : await save(doc);
    if (!origin) return false;
    try {
      await drawer.givePaper(origin.itemId, origin.basedOn, assessment.id);
      toast.ok(
        `La versione ${origin.basedOn} è la prova della verifica: studenti e famiglie non la vedono finché non la mostri alla classe.`,
      );
      return true;
    } catch (e) {
      toast.error(e);
      return false;
    }
  }

  // ⌘S or Ctrl+S saves in the register while a test is open (TOOL-27 point 2).
  useEffect(() => {
    if (screen !== 'work') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (docRef.current) void save(docRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function newPaper(doc: ToolDocumentState<AssessmentWork>) {
    if (dirty(doc) && !window.confirm(LOSS)) return;
    doc.reset();
    describeFrom(null, '');
    setScreen('work');
  }

  async function copyOf(doc: ToolDocumentState<AssessmentWork>, paper: DrawerPaper, title: string) {
    if (dirty(doc) && !window.confirm(LOSS)) return;
    try {
      const copy = await drawer.duplicate(paper.id, title);
      await openPaper(doc, {
        ...paper,
        id: copy.id,
        title,
        isTemplate: false,
        version: copy.version,
      });
      toast.ok(
        `«${title}»: una copia nuova, con un altro ordine delle opzioni. L’originale resta com’è.`,
      );
    } catch (e) {
      toast.error(e);
    }
  }

  async function withdraw(
    doc: ToolDocumentState<AssessmentWork>,
    paper: DrawerPaper,
    reason: string,
    ack: boolean,
  ): Promise<WithdrawResult> {
    try {
      await drawer.withdraw(paper.id, reason, ack);
    } catch (e) {
      if (e instanceof GivenPaperError) return 'given';
      throw e;
    }
    if (doc.data.drawer?.itemId === paper.id) doc.reset();
    toast.ok(`«${paper.title}» ritirata: non è cancellata, resta tra le ritirate.`);
    load();
    return 'done';
  }

  async function importFile(doc: ToolDocumentState<AssessmentWork>, file: File) {
    if (dirty(doc) && !window.confirm(LOSS)) return;
    const result = doc.open(await file.text(), { target: 'file' });
    if (!result.ok) {
      toast.error(new Error(result.message));
      return;
    }
    const origin = result.document.data.drawer;
    const paper = origin ? (papers?.find((p) => p.id === origin.itemId) ?? null) : null;
    // A file of a test not in this drawer (a colleague's, another school's) becomes a new one.
    // Not in the register yet: marked as changed, so leaving the page asks first.
    doc.update((w) => (origin && !paper ? { ...w, drawer: null } : w));
    describeFrom(paper, result.document.data.paper.header.title.trim());
    setScreen('work');
    toast.ok(
      paper
        ? `File aperto: con «Salva» diventa la versione nuova di «${paper.title}».`
        : 'File aperto: con «Salva» diventa una prova nuova del registro.',
    );
  }

  function resume(doc: ToolDocumentState<AssessmentWork>) {
    const origin = doc.data.drawer;
    const paper = origin ? (papers?.find((p) => p.id === origin.itemId) ?? null) : null;
    if (origin && !paper) doc.update((w) => ({ ...w, drawer: null }));
    describeFrom(paper, doc.data.paper.header.title.trim());
    setScreen('work');
  }

  function back() {
    setScreen('list');
    load();
  }

  return (
    <ToolWorkspace
      spec={assessmentFile}
      titleOf={(w) => w.paper.header.title || 'verifica'}
      footnote={`Dentro il registro di ${inside.school}: le prove restano nel registro, le vedi solo tu.`}
      side={
        screen === 'work'
          ? (doc) => (
              <DrawerPanel
                unsaved={dirty(doc)}
                version={doc.data.drawer?.basedOn ?? null}
                savedAt={savedAt}
                description={panel}
                classes={classes}
                busy={busy}
                onDescribe={setPanel}
                onSave={() => void save(doc)}
                onDownload={() => {
                  downloadText(
                    fileNameOf('verifica', doc.data.paper.header.title),
                    serializeDocument(doc.snapshot()),
                  );
                  toast.ok('File scaricato: è una copia, la prova resta nel registro.');
                }}
                onBack={back}
              />
            )
          : null
      }
    >
      {(doc) => {
        docRef.current = doc;
        if (screen === 'list')
          return (
            <PaperList
              papers={papers}
              error={error}
              retry={load}
              classes={classes}
              where={`Sono nel registro di ${inside.school}: le vedi solo tu, finché non ne dai una come prova di una verifica.`}
              notice={
                dirty(doc) ? (
                  <div className="callout pl-resume" role="status">
                    <p>
                      In questo browser c’è una prova con modifiche non salvate nel registro: «
                      {titleOfWork(doc.data)}».
                    </p>
                    <div className="tool-actions">
                      <button type="button" className="btn accent" onClick={() => resume(doc)}>
                        Riprendila
                      </button>
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() => {
                          if (window.confirm('Scarto le modifiche non salvate nel registro?'))
                            doc.reset();
                        }}
                      >
                        Scartala
                      </button>
                    </div>
                  </div>
                ) : null
              }
              onNew={() => newPaper(doc)}
              onFromTemplate={(t) => void copyOf(doc, t, `${t.title} (nuova)`)}
              onOpen={(p) => {
                if (doc.data.drawer?.itemId !== p.id && dirty(doc) && !window.confirm(LOSS)) return;
                if (doc.data.drawer?.itemId === p.id && dirty(doc)) resume(doc);
                else void openPaper(doc, p);
              }}
              onDuplicate={(p) => void copyOf(doc, p, `${p.title} (copia)`)}
              onWithdraw={(p, reason, ack) => withdraw(doc, p, reason, ack)}
              onImport={(file) => void importFile(doc, file)}
              loadWithdrawn={() => drawer.papers(true)}
            />
          );
        return (
          <>
            <Composer
              doc={doc}
              gateway={inside.gateway}
              inside={inside.school}
              givePaper={givePaper}
            />
            {conflict ? (
              <VersionConflictDialog
                message={conflict}
                busy={busy}
                onSaveAsNew={() => void save(doc, true)}
                onReopen={() => {
                  const origin = doc.data.drawer;
                  const paper = origin ? papers?.find((p) => p.id === origin.itemId) : null;
                  setConflict(null);
                  if (origin)
                    void openPaper(
                      doc,
                      paper ?? {
                        id: origin.itemId,
                        title: known?.d.title ?? titleOfWork(doc.data),
                        folder: panel.folder || null,
                        classGroupId: panel.classGroupId,
                        isTemplate: panel.isTemplate,
                        version: origin.basedOn,
                        exercises: 0,
                        updatedAt: '',
                      },
                    );
                }}
                onClose={() => setConflict(null)}
              />
            ) : null}
          </>
        );
      }}
    </ToolWorkspace>
  );
}
