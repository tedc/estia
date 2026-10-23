'use client';

import {
  EnrollmentSchema,
  STUDY_GROUP_KINDS,
  StudyGroupMemberSchema,
  StudyGroupSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { byName, fullName, STUDY_GROUP_LABELS, todayIso } from '@/lib/format';

type Group = z.infer<typeof StudyGroupSchema>;

/**
 * Groups that cut across a class (religion, alternative activity, languages, articulations): the
 * office creates them, adds and takes out students; a teaching post of a group signs only for its
 * members.
 */
export default function StudyGroupsPage() {
  const { call, directory, subjectName, personName } = useSession();
  const toast = useToast();
  const { year, error: yearError } = useCurrentYear();
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState<Group | null>(null);
  const [viewing, setViewing] = useState<Group | null>(null);
  const { data, error, reload } = useLoad(
    () =>
      year
        ? call(`/study-groups?schoolYearId=${year.id}`, { schema: z.array(StudyGroupSchema) })
        : Promise.resolve([]),
    [call, year?.id],
  );

  if (error || yearError) return <ErrorNote error={error ?? yearError ?? ''} retry={reload} />;
  if (!data || !directory) return <Loading />;

  return (
    <>
      <PageHead
        crumbs={<Link href="/segreteria/classi">Classi e cattedre</Link>}
        title="Gruppi di classe"
        subtitle={
          year
            ? `Anno ${year.label}: religione, attività alternativa, lingue e articolazioni`
            : 'Crea prima l’anno scolastico in «Anno e periodi».'
        }
        aside={
          <button type="button" className="btn" disabled={!year} onClick={() => setCreating(true)}>
            Nuovo gruppo
          </button>
        }
      />
      {data.length === 0 ? (
        <Empty title="Nessun gruppo.">
          Crea un gruppo con «Nuovo gruppo», poi aggiungi gli studenti dalle loro classi. Le
          cattedre del gruppo si assegnano in «Classi e cattedre».
        </Empty>
      ) : (
        <Block title="Gruppi" hint={`${data.length}`}>
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Gruppo</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Cattedre</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.map((g) => {
                  const posts = directory.teachings.filter((t) => t.studyGroupId === g.id);
                  return (
                    <tr key={g.id}>
                      <th scope="row">{g.name}</th>
                      <td>{STUDY_GROUP_LABELS[g.kind] ?? g.kind}</td>
                      <td>
                        {posts.length === 0 ? (
                          <span className="label">Nessuna cattedra</span>
                        ) : (
                          <div className="tags">
                            {posts.map((t) => (
                              <span key={t.id} className="tag">
                                {subjectName(t.subjectId)}: {personName(t.teacherId)}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="r">
                        <div className="actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => setViewing(g)}
                          >
                            Componenti
                          </button>
                          <button
                            type="button"
                            className="btn small line"
                            onClick={() => setAdding(g)}
                          >
                            Aggiungi studenti
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
        </Block>
      )}

      {creating && year ? (
        <Dialog title={`Nuovo gruppo, ${year.label}`} onClose={() => setCreating(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const ok = await toast.run(
                () =>
                  call('/study-groups', {
                    method: 'POST',
                    body: {
                      schoolYearId: year.id,
                      kind: String(f.get('kind')),
                      name: String(f.get('name')).trim(),
                    },
                  }),
                'Gruppo creato',
              );
              if (ok) {
                setCreating(false);
                void reload();
              }
            }}
          >
            <label className="field">
              Nome
              <input name="name" required maxLength={200} placeholder="Religione 4ª A-B" />
            </label>
            <label className="field">
              Tipo
              <select name="kind">
                {STUDY_GROUP_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {STUDY_GROUP_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Crea il gruppo
            </button>
          </form>
        </Dialog>
      ) : null}
      {viewing ? <Members group={viewing} onClose={() => setViewing(null)} /> : null}
      {adding ? (
        <AddMembers
          group={adding}
          onClose={() => setAdding(null)}
          onDone={() => {
            setAdding(null);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

/** Who is in the group, from any class; the office takes a student out of it. */
function Members({ group, onClose }: { group: Group; onClose: () => void }) {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call(`/study-groups/${group.id}/members`, { schema: z.array(StudyGroupMemberSchema) }),
    [call, group.id],
  );
  return (
    <Dialog title={`Componenti di «${group.name}»`} onClose={onClose}>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data && !error ? <Loading /> : null}
      {data && data.length === 0 ? (
        <Empty title="Nessuno studente nel gruppo.">
          Chiudi e usa «Aggiungi studenti» per sceglierli dalle loro classi.
        </Empty>
      ) : null}
      {data && data.length > 0 ? (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Studente</th>
              <th scope="col">Classe</th>
              <th scope="col" className="r">
                Azioni
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((m) => (
              <tr key={m.enrollmentId}>
                <th scope="row">{fullName(m)}</th>
                <td>
                  {m.className}
                  {m.enrollmentEndsOn ? <span className="tag">non più iscritto</span> : null}
                </td>
                <td className="r">
                  <button
                    type="button"
                    className="btn small line"
                    aria-label={`Togli ${fullName(m)} dal gruppo`}
                    onClick={async () => {
                      const ok = await toast.run(
                        () =>
                          call(`/study-groups/${group.id}/members/remove`, {
                            method: 'POST',
                            body: { enrollmentIds: [m.enrollmentId] },
                          }),
                        'Studente tolto dal gruppo',
                      );
                      if (ok) void reload();
                    }}
                  >
                    Togli
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Dialog>
  );
}

function AddMembers({
  group,
  onClose,
  onDone,
}: {
  group: Group;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call, myClasses } = useSession();
  const toast = useToast();
  const [classId, setClassId] = useState(myClasses[0]?.id ?? '');
  const today = todayIso();
  const { data, error } = useLoad(
    () =>
      classId
        ? call(`/classes/${classId}/enrollments?date=${today}`, {
            schema: z.array(EnrollmentSchema),
          })
        : Promise.resolve([]),
    [call, classId, today],
  );
  const students = [...(data ?? [])].sort((a, b) => byName(a.student, b.student));
  return (
    <Dialog title={`Aggiungi studenti a «${group.name}»`} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const ids = new FormData(e.currentTarget).getAll('enrollmentId').map(String);
          if (ids.length === 0) {
            toast.error(new Error('Scegli almeno uno studente.'));
            return;
          }
          const ok = await toast.run(
            () =>
              call(`/study-groups/${group.id}/members`, {
                method: 'POST',
                body: { enrollmentIds: ids },
              }),
            `${ids.length === 1 ? 'Studente aggiunto' : `${ids.length} studenti aggiunti`}`,
          );
          if (ok) onDone();
        }}
      >
        <label className="field">
          Classe
          <select value={classId} onChange={(e) => setClassId(e.target.value)}>
            {myClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {error ? <ErrorNote error={error} /> : null}
        <fieldset className="stack tight" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">Studenti iscritti oggi</legend>
          {data && students.length === 0 ? (
            <p className="label">Nessuno studente iscritto in questa classe.</p>
          ) : null}
          {students.map((s) => (
            <label key={s.id} className="check">
              <input type="checkbox" name="enrollmentId" value={s.id} /> {fullName(s.student)}
            </label>
          ))}
        </fieldset>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Aggiungi al gruppo
        </button>
      </form>
    </Dialog>
  );
}
