'use client';

import { ArchiveIcon, PlusIcon, UsersThreeIcon } from '@phosphor-icons/react';
import type { TimetablePlanning } from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, Scroll } from '@/components/ui';
import { formatDate } from '@/lib/format';

type Post = TimetablePlanning['posts'][number];
type ParallelSet = TimetablePlanning['parallelSets'][number];

const postLabel = (p: Post) =>
  `${p.className}, ${p.subjectName}${p.studyGroupName ? ` (${p.studyGroupName})` : ''}, ${p.teacherName}`;

/**
 * Lessons at the same time (ORA-6): the school chooses which teaching posts the generator puts at
 * the same hours in their classes (religion and its alternative, languages of open classes, the
 * subjects of an articulation). Posts of the same study group and subject are together anyway.
 */
export function ParallelSetsBlock({
  planning,
  onSaved,
}: {
  planning: TimetablePlanning;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [editing, setEditing] = useState<ParallelSet | 'new' | null>(null);
  const posts = new Map(planning.posts.map((p) => [p.teachingId, p]));

  async function archive(set: ParallelSet) {
    const ok = await toast.run(
      () =>
        call(`/timetable-generator/parallel-sets/${set.id}/archive`, { method: 'POST', body: {} }),
      'Gruppo archiviato: le cattedre tornano alle loro ore',
    );
    if (ok) onSaved();
  }

  return (
    <Block
      title="Lezioni contemporanee"
      hint="Cattedre alla stessa ora in tutte le loro classi: religione e alternativa, lingue a classi aperte, articolazioni"
      action={
        <button type="button" className="btn small line" onClick={() => setEditing('new')}>
          <PlusIcon aria-hidden="true" /> Nuovo gruppo
        </button>
      }
    >
      {planning.parallelSets.length === 0 ? (
        <Empty title="Nessun gruppo di lezioni contemporanee.">
          Le cattedre dello stesso gruppo di studio e della stessa materia stanno già alla stessa
          ora. Per religione e attività alternativa, o per due lingue a classi aperte, crea un
          gruppo con «Nuovo gruppo».
        </Empty>
      ) : (
        <Scroll style={{ marginTop: 8 }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Gruppo</th>
                <th scope="col">Cattedre</th>
                <th scope="col">Ultima modifica</th>
                <th scope="col" className="r">
                  <span className="sr-only">Azioni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {planning.parallelSets.map((set) => (
                <tr key={set.id}>
                  <th scope="row">
                    <UsersThreeIcon aria-hidden="true" /> {set.name}
                  </th>
                  <td>
                    <ul className="plain">
                      {set.teachingIds.map((id) => {
                        const p = posts.get(id);
                        return <li key={id}>{p ? postLabel(p) : 'Cattedra non più presente'}</li>;
                      })}
                    </ul>
                  </td>
                  <td>
                    {set.updatedByName}, {formatDate(set.updatedAt.slice(0, 10))}
                  </td>
                  <td className="r">
                    <button
                      type="button"
                      className="btn small line"
                      onClick={() => setEditing(set)}
                    >
                      Modifica
                    </button>{' '}
                    <button
                      type="button"
                      className="btn small ghost"
                      onClick={() => void archive(set)}
                    >
                      <ArchiveIcon aria-hidden="true" /> Archivia
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
      {editing ? (
        <ParallelSetDialog
          planning={planning}
          set={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onSaved();
          }}
        />
      ) : null}
    </Block>
  );
}

function ParallelSetDialog({
  planning,
  set,
  onClose,
  onSaved,
}: {
  planning: TimetablePlanning;
  set: ParallelSet | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [chosen, setChosen] = useState<string[]>(set?.teachingIds ?? []);
  const [filter, setFilter] = useState('');
  // Co-teaching follows its curricular post, support follows the students: neither is offered.
  const inOtherSets = new Set(
    planning.parallelSets.filter((s) => s.id !== set?.id).flatMap((s) => s.teachingIds),
  );
  const offered = planning.posts.filter(
    (p) =>
      p.kind !== 'lab_codocent' &&
      p.kind !== 'support' &&
      !inOtherSets.has(p.teachingId) &&
      (chosen.includes(p.teachingId) ||
        postLabel(p).toLowerCase().includes(filter.trim().toLowerCase())),
  );

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '');
    const ok = await toast.run(
      () =>
        set
          ? call(`/timetable-generator/parallel-sets/${set.id}`, {
              method: 'POST',
              body: { name, teachingIds: chosen },
            })
          : call('/timetable-generator/parallel-sets', {
              method: 'POST',
              body: { schoolYearId: planning.schoolYearId, name, teachingIds: chosen },
            }),
      'Gruppo salvato',
    );
    if (ok) onSaved();
  }

  return (
    <Dialog title={set ? set.name : 'Nuovo gruppo di lezioni contemporanee'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <label className="field">
          Nome del gruppo
          <input
            name="name"
            defaultValue={set?.name ?? ''}
            maxLength={120}
            placeholder="Religione e alternativa, classi prime"
            required
          />
        </label>
        <label className="field">
          Cerca una cattedra
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Classe, materia o docente"
          />
        </label>
        <fieldset className="field">
          <legend>
            Cattedre alla stessa ora ({chosen.length} scelte, almeno 2; con le stesse ore a
            settimana)
          </legend>
          {offered.length === 0 ? (
            <p className="label">Nessuna cattedra corrisponde alla ricerca.</p>
          ) : (
            <div className="form" style={{ maxHeight: 320, overflowY: 'auto', gap: 4 }}>
              {offered.map((p) => (
                <Checkbox
                  key={p.teachingId}
                  checked={chosen.includes(p.teachingId)}
                  onChange={(on) =>
                    setChosen(
                      on ? [...chosen, p.teachingId] : chosen.filter((x) => x !== p.teachingId),
                    )
                  }
                >
                  {postLabel(p)}
                  {p.load ? `, ${p.load.weeklyHours} ore` : ''}
                </Checkbox>
              ))}
            </div>
          )}
        </fieldset>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Annulla
          </button>
          <button type="submit" className="btn accent" disabled={chosen.length < 2}>
            Salva
          </button>
        </div>
      </form>
    </Dialog>
  );
}
