'use client';

import { NamedSchema, SchoolYearSchema, StudyGroupSchema } from '@registro/contracts';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { TEACHING_KIND_LABELS, todayIso } from '@/lib/format';

/** Classes of the year with their teaching posts; subjects, courses and campuses. */
export default function ClassesPage() {
  const { call, directory, reload: reloadDirectory, subjectName, personName } = useSession();
  const toast = useToast();
  const [dialog, setDialog] = useState<'class' | 'subject' | 'course' | 'campus' | null>(null);
  const [teachingFor, setTeachingFor] = useState<string | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [years, courses, campuses, groups] = await Promise.all([
      call('/school-years', { schema: z.array(SchoolYearSchema) }),
      call('/courses', { schema: z.array(NamedSchema) }),
      call('/campuses', { schema: z.array(NamedSchema) }),
      call('/study-groups', { schema: z.array(StudyGroupSchema) }),
    ]);
    return { years, courses, campuses, groups };
  }, [call]);

  async function post(path: string, body: unknown, done: string) {
    const ok = await toast.run(() => call(path, { method: 'POST', body }), done);
    if (ok) {
      setDialog(null);
      setTeachingFor(null);
      setPlacing(null);
      reloadDirectory();
      void reload();
    }
  }
  function named(e: FormEvent<HTMLFormElement>, path: string, extra: Record<string, string> = {}) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body: Record<string, string | boolean> = { name: String(f.get('name')).trim() };
    if (path === '/courses') body.vocational = f.get('vocational') === 'on';
    for (const k of ['ministryCode', ...Object.keys(extra)]) {
      const v = String(f.get(k) ?? '').trim();
      if (v) body[k] = v;
    }
    void post(path, body, 'Aggiunto');
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data || !directory) return <Loading />;
  const year = data.years.find((y) => y.startsOn <= today && today <= y.endsOn) ?? data.years[0];
  const teachers = directory.members.filter((m) => m.role === 'teacher');
  const classes = [...directory.classes].sort((a, b) => a.name.localeCompare(b.name, 'it'));

  return (
    <>
      <PageHead
        title="Classi e cattedre"
        subtitle={year ? `Anno ${year.label}` : 'Crea prima l’anno scolastico in «Anno e periodi».'}
        aside={
          <div className="actions">
            <Link className="btn line" href="/segreteria/gruppi">
              Gruppi
            </Link>
            <button type="button" className="btn line" onClick={() => setDialog('subject')}>
              Nuova materia
            </button>
            <button
              type="button"
              className="btn"
              disabled={!year}
              onClick={() => setDialog('class')}
            >
              Nuova classe
            </button>
          </div>
        }
      />
      {classes.length === 0 ? (
        <Empty title="Nessuna classe.">Crea le classi dell’anno con «Nuova classe».</Empty>
      ) : (
        <Block
          title="Classi"
          hint="Una cattedra è docente, classe e materia: serve per firmare e dare voti"
        >
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Classe</th>
                  <th scope="col">Cattedre</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => {
                  const posts = directory.teachings.filter((t) => t.classGroupId === c.id);
                  return (
                    <tr key={c.id}>
                      <th scope="row">
                        <Link href={`/classi/${c.id}`}>{c.name}</Link>
                        <div className="label">
                          {[
                            data.courses.find((x) => x.id === c.courseId)?.name,
                            data.campuses.find((x) => x.id === c.campusId)?.name,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </div>
                      </th>
                      <td>
                        {posts.length === 0 ? (
                          <span className="tag red">Nessuna cattedra</span>
                        ) : (
                          <div className="tags">
                            {posts.map((t) => (
                              <span key={t.id} className="tag">
                                {subjectName(t.subjectId)}: {personName(t.teacherId)}
                                {t.studyGroupId
                                  ? ` (${data.groups.find((g) => g.id === t.studyGroupId)?.name ?? 'gruppo'})`
                                  : ''}
                                {t.kind !== 'curricular'
                                  ? ` (${TEACHING_KIND_LABELS[t.kind]?.toLowerCase()})`
                                  : ''}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="r" style={{ whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn small line"
                          onClick={() => setTeachingFor(c.id)}
                        >
                          Assegna cattedra
                        </button>{' '}
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Indirizzo e plesso della ${c.name}`}
                          onClick={() => setPlacing(c.id)}
                        >
                          Indirizzo e plesso
                        </button>{' '}
                        <Link className="btn small ghost" href={`/classi/${c.id}/orario`}>
                          Orario
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
        </Block>
      )}
      <div className="cols">
        <Block title="Materie" hint={`${directory.subjects.length}`}>
          <div className="tags" style={{ marginTop: 12 }}>
            {directory.subjects.map((s) => (
              <span key={s.id} className="tag">
                {s.name}
              </span>
            ))}
          </div>
        </Block>
        <Block
          title="Indirizzi"
          action={
            <button type="button" className="btn small ghost" onClick={() => setDialog('course')}>
              Aggiungi
            </button>
          }
        >
          <div className="tags" style={{ marginTop: 12 }}>
            {data.courses.map((s) => (
              <span key={s.id} className="tag">
                {s.name}
              </span>
            ))}
            {data.courses.length === 0 ? <span className="label">Nessun indirizzo.</span> : null}
          </div>
        </Block>
        <Block
          title="Plessi"
          action={
            <button type="button" className="btn small ghost" onClick={() => setDialog('campus')}>
              Aggiungi
            </button>
          }
        >
          <div className="tags" style={{ marginTop: 12 }}>
            {data.campuses.map((s) => (
              <span key={s.id} className="tag">
                {s.name}
              </span>
            ))}
            {data.campuses.length === 0 ? <span className="label">Nessun plesso.</span> : null}
          </div>
        </Block>
      </div>

      {dialog === 'class' && year ? (
        <Dialog title={`Nuova classe, ${year.label}`} onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const opt = (k: string) => (String(f.get(k) ?? '') ? { [k]: String(f.get(k)) } : {});
              void post(
                '/classes',
                {
                  schoolYearId: year.id,
                  level: Number(f.get('level')),
                  section: String(f.get('section')).trim(),
                  ...opt('courseId'),
                  ...opt('campusId'),
                },
                'Classe creata',
              );
            }}
          >
            <div className="form-row">
              <label className="field">
                Anno di corso
                <select name="level">
                  {[1, 2, 3, 4, 5].map((l) => (
                    <option key={l} value={l}>
                      {l}ª
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Sezione
                <input name="section" required maxLength={10} placeholder="B" />
              </label>
            </div>
            <div className="form-row">
              <label className="field">
                Indirizzo
                <select name="courseId" defaultValue="">
                  <option value="">–</option>
                  {data.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Plesso
                <select name="campusId" defaultValue="">
                  <option value="">–</option>
                  {data.campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Crea la classe
            </button>
          </form>
        </Dialog>
      ) : null}
      {placing ? (
        <PlacementDialog
          cls={classes.find((c) => c.id === placing) ?? null}
          courses={data.courses}
          campuses={data.campuses}
          onClose={() => setPlacing(null)}
          onSave={(body) => void post(`/classes/${placing}/course`, body, 'Classe aggiornata')}
        />
      ) : null}
      {dialog === 'subject' || dialog === 'course' || dialog === 'campus' ? (
        <Dialog
          title={
            dialog === 'subject'
              ? 'Nuova materia'
              : dialog === 'course'
                ? 'Nuovo indirizzo'
                : 'Nuovo plesso'
          }
          onClose={() => setDialog(null)}
        >
          <form
            className="form"
            onSubmit={(e) =>
              named(
                e,
                dialog === 'subject' ? '/subjects' : dialog === 'course' ? '/courses' : '/campuses',
                dialog === 'subject'
                  ? { shortName: '' }
                  : dialog === 'campus'
                    ? { address: '' }
                    : {},
              )
            }
          >
            <label className="field">
              Nome
              <input name="name" required maxLength={200} />
            </label>
            <label className="field">
              Codice ministeriale (facoltativo)
              <input name="ministryCode" maxLength={20} />
            </label>
            {dialog === 'subject' ? (
              <label className="field">
                Abbreviazione
                <input name="shortName" maxLength={20} />
              </label>
            ) : null}
            {dialog === 'course' ? (
              <label className="check">
                <input type="checkbox" name="vocational" /> Indirizzo professionale: gli studenti
                hanno il PFI e un docente tutor
              </label>
            ) : null}
            {dialog === 'campus' ? (
              <label className="field">
                Indirizzo
                <input name="address" maxLength={300} />
              </label>
            ) : null}
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Aggiungi
            </button>
          </form>
        </Dialog>
      ) : null}
      {teachingFor && year ? (
        <Dialog
          title={`Assegna una cattedra in ${directory.classes.find((c) => c.id === teachingFor)?.name}`}
          onClose={() => setTeachingFor(null)}
        >
          {teachers.length === 0 || directory.subjects.length === 0 ? (
            <p>Servono almeno un docente (in «Personale e famiglie») e una materia.</p>
          ) : (
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const studyGroupId = String(f.get('studyGroupId') ?? '');
                void post(
                  '/teachings',
                  {
                    schoolYearId: year.id,
                    classGroupId: teachingFor,
                    ...(studyGroupId ? { studyGroupId } : {}),
                    teacherId: String(f.get('teacherId')),
                    subjectId: String(f.get('subjectId')),
                    kind: String(f.get('kind')),
                  },
                  'Cattedra assegnata',
                );
              }}
            >
              <label className="field">
                Docente
                <select name="teacherId">
                  {teachers.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.displayName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Materia
                <select name="subjectId">
                  {directory.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Gruppo (facoltativo: firma e voti solo per i suoi studenti)
                <select name="studyGroupId" defaultValue="">
                  <option value="">Tutta la classe</option>
                  {data.groups
                    .filter((g) => g.schoolYearId === year.id)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="field">
                Tipo
                <select name="kind">
                  {Object.entries(TEACHING_KIND_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
                Assegna
              </button>
            </form>
          )}
        </Dialog>
      ) : null}
    </>
  );
}

/** Course (indirizzo) and campus (plesso) of a class already created; «–» takes it away. */
function PlacementDialog({
  cls,
  courses,
  campuses,
  onClose,
  onSave,
}: {
  cls: { name: string; courseId: string | null; campusId: string | null } | null;
  courses: { id: string; name: string }[];
  campuses: { id: string; name: string }[];
  onClose: () => void;
  onSave: (body: { courseId: string | null; campusId: string | null }) => void;
}) {
  if (!cls) return null;
  return (
    <Dialog title={`Indirizzo e plesso della ${cls.name}`} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          onSave({
            courseId: String(f.get('courseId') ?? '') || null,
            campusId: String(f.get('campusId') ?? '') || null,
          });
        }}
      >
        <div className="form-row">
          <label className="field">
            Indirizzo
            <select name="courseId" defaultValue={cls.courseId ?? ''}>
              <option value="">–</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Plesso
            <select name="campusId" defaultValue={cls.campusId ?? ''}>
              <option value="">–</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="label">
          Un indirizzo professionale dà agli studenti della classe il progetto formativo (PFI).
        </p>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Salva
        </button>
      </form>
    </Dialog>
  );
}
