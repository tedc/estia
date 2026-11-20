'use client';

import { BooksIcon, FilePlusIcon } from '@phosphor-icons/react';
import type { TimetableWorkbook } from '@registro/domain/src/timetable-workbook';
import { type ToolDocumentState, ToolWorkspace, type useRegister } from '@registro/tool-kit/react';
import { Dialog } from '@registro/ui/blocks';
import { useToast } from '@registro/ui/toast';
import { useCallback, useMemo, useState } from 'react';
import { DataEditor } from '../components/data-editor';
import { FilesPanel } from '../components/files-panel';
import { Generator } from '../components/generator';
import { RegisterWork } from '../components/register-work';
import { TimetableView } from '../components/timetable-view';
import { type PeopleNames, withoutRegisterNames, withRegisterNames } from '../lib/register-names';
import { type UpdateWork, useTimetableState } from '../lib/timetable-state';
import { sampleWorkbook } from '../sample';
import { timetableFile } from '../tool';

const TABS = [
  ['data', 'Dati e vincoli'],
  ['generate', 'Genera'],
  ['timetable', 'Orario'],
  ['files', 'Fogli e file'],
  ['register', 'Registro'],
] as const;
type Tab = (typeof TABS)[number][0];

/** The work of «Orario»: data, generator, the timetable to adjust and print, files, register. */
export function Workspace() {
  return (
    <ToolWorkspace spec={timetableFile} titleOf={(w) => w.title || 'orario'}>
      {(doc, register) => <Work doc={doc} register={register} />}
    </ToolWorkspace>
  );
}

function Work({
  doc,
  register,
}: {
  doc: ToolDocumentState<TimetableWorkbook>;
  register: ReturnType<typeof useRegister>;
}) {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('data');
  const [replace, setReplace] = useState<'sample' | 'empty' | null>(null);
  // The names of the register's teachers live only here, in the page (register-names.ts).
  const [people, setPeople] = useState<PeopleNames | null>(null);
  const wb = useMemo(() => withRegisterNames(doc.data, people), [doc.data, people]);
  const { update: setDoc } = doc;
  const update: UpdateWork = useCallback(
    (change) => setDoc((w) => withoutRegisterNames(change(withRegisterNames(w, people)))),
    [setDoc, people],
  );
  const state = useTimetableState(wb);
  const empty = wb.posts.length === 0 && wb.classes.length === 0 && wb.teachers.length === 0;

  function replaceWith(kind: 'sample' | 'empty') {
    if (kind === 'sample') doc.update(sampleWorkbook());
    else doc.reset();
    setPeople(null);
    setReplace(null);
    setTab('data');
    toast.ok(kind === 'sample' ? 'Esempio caricato: dati inventati.' : 'Nuovo lavoro vuoto.');
  }

  return (
    <>
      <h1 className="tool-title">{wb.title || 'Nuovo orario'}</h1>
      <div className="work-head no-print">
        <label className="field grow">
          Titolo del lavoro
          <input
            className="input"
            value={wb.title}
            maxLength={120}
            placeholder="Per esempio: Orario 2026/27, sede centrale"
            onChange={(e) => {
              const title = e.currentTarget.value;
              doc.update((w) => ({ ...w, title }));
            }}
          />
        </label>
        <div className="tool-actions">
          <button
            type="button"
            className="btn line"
            onClick={() => (empty ? replaceWith('sample') : setReplace('sample'))}
          >
            <BooksIcon size={16} aria-hidden="true" /> Carica un esempio
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={empty}
            onClick={() => setReplace('empty')}
          >
            <FilePlusIcon size={16} aria-hidden="true" /> Nuovo lavoro
          </button>
        </div>
      </div>
      <nav className="work-tabs no-print" aria-label="Parti del lavoro">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-current={tab === key ? 'page' : undefined}
            onClick={() => setTab(key)}
          >
            {label}
            {key === 'timetable' && state.evaluation && !state.evaluation.ok ? (
              <span className="badge">
                <span aria-hidden="true">!</span>
                <span className="sr-only">, con regole violate</span>
              </span>
            ) : null}
          </button>
        ))}
      </nav>
      <div className="work-panel">
        {tab === 'data' ? <DataEditor wb={wb} update={update} /> : null}
        {tab === 'generate' ? (
          <Generator wb={wb} update={update} state={state} onDone={() => setTab('timetable')} />
        ) : null}
        {tab === 'timetable' ? <TimetableView wb={wb} update={update} state={state} /> : null}
        {tab === 'files' ? <FilesPanel wb={wb} update={update} state={state} /> : null}
        {tab === 'register' ? (
          <RegisterWork
            wb={wb}
            update={update}
            state={state}
            register={register}
            onPeople={setPeople}
          />
        ) : null}
      </div>
      {replace ? (
        <Dialog
          title={replace === 'sample' ? 'Caricare l’esempio?' : 'Cominciare un lavoro nuovo?'}
          onClose={() => setReplace(null)}
        >
          <p>
            Il lavoro aperto viene sostituito. Se non l’hai salvato su file, salvalo prima dal
            pannello a lato.
          </p>
          <div className="form-row" style={{ marginTop: 12 }}>
            <button type="button" className="btn accent" onClick={() => replaceWith(replace)}>
              {replace === 'sample' ? 'Carica l’esempio' : 'Comincia da capo'}
            </button>
            <button type="button" className="btn line" onClick={() => setReplace(null)}>
              Annulla
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
