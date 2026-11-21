'use client';

import {
  CampusSchema,
  type ClassGroup,
  NamedSchema,
  SchoolYearSchema,
  StudyGroupSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { Checkbox, SelectField, useFieldErrors } from '@/components/fields';
import { useSession } from '@/components/session';
import { type RunOptions, useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ApiRequestError } from '@/lib/api';
import {
  SCHOOL_LEVEL_LABELS,
  schoolLevelLabel,
  TEACHING_KIND_LABELS,
  todayIso,
} from '@/lib/format';

const LEVEL_ORDER = Object.keys(SCHOOL_LEVEL_LABELS);
const LEVEL_OPTIONS = Object.entries(SCHOOL_LEVEL_LABELS) as [string, string][];
const YEAR_OPTIONS = [1, 2, 3, 4, 5].map((l) => [String(l), `${l}ª`] as const);
/** Levels in the order of the vocabulary; a level the webapp does not know goes last. */
const byLevel = (a: string, b: string) =>
  (LEVEL_ORDER.indexOf(a) + 1 || 99) - (LEVEL_ORDER.indexOf(b) + 1 || 99);

/** Classes of the year with their teaching posts; subjects, courses and campuses. */
export default function ClassesPage() {
  const { call, directory, reload: reloadDirectory, subjectName, personName } = useSession();
  const toast = useToast();
  const [dialog, setDialog] = useState<'class' | 'subject' | 'course' | 'campus' | null>(null);
  const [teachingFor, setTeachingFor] = useState<string | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  const [leveling, setLeveling] = useState<string | null>(null);
  const [campusLevelOf, setCampusLevelOf] = useState<string | null>(null);
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [years, courses, campuses, groups] = await Promise.all([
      call('/school-years', { schema: z.array(SchoolYearSchema) }),
      call('/courses', { schema: z.array(NamedSchema) }),
      call('/campuses', { schema: z.array(CampusSchema) }),
      call('/study-groups', { schema: z.array(StudyGroupSchema) }),
    ]);
    return { years, courses, campuses, groups };
  }, [call]);

  async function post(path: string, body: unknown, done: string, options?: RunOptions) {
    const ok = await toast.run(() => call(path, { method: 'POST', body }), done, options);
    if (ok) {
      setDialog(null);
      setTeachingFor(null);
      setPlacing(null);
      setLeveling(null);
      setCampusLevelOf(null);
      reloadDirectory();
      void reload();
    }
  }
  function named(e: FormEvent<HTMLFormElement>, path: string, extra: Record<string, string> = {}) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body: Record<string, string | boolean> = { name: String(f.get('name')).trim() };
    if (path === '/courses') body.vocational = f.get('vocational') === 'on';
    if (path === '/campuses' && f.get('schoolLevel'))
      body.schoolLevel = String(f.get('schoolLevel'));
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
  // The school levels the school uses, in its classes and plessi: with more than one (istituto
  // comprensivo) the office chooses the level of each class and sees the classes by level.
  const levels = [
    ...new Set([
      ...classes.map((c) => c.schoolLevel),
      ...data.campuses.flatMap((c) => (c.schoolLevel ? [c.schoolLevel] : [])),
    ]),
  ].sort(byLevel);
  const multiLevel = levels.length > 1;
  const groups = multiLevel
    ? levels
        .map((l) => ({ level: l, classes: classes.filter((c) => c.schoolLevel === l) }))
        .filter((g) => g.classes.length > 0)
    : [{ level: null, classes }];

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
        groups.map((g) => (
          <Block
            key={g.level ?? 'all'}
            title={g.level ? `Classi, ${schoolLevelLabel(g.level)}` : 'Classi'}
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
                  {g.classes.map((c) => {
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
                          {multiLevel ? (
                            <>
                              <button
                                type="button"
                                className="btn small ghost"
                                aria-label={`Ordine e anno di corso della ${c.name}`}
                                onClick={() => setLeveling(c.id)}
                              >
                                Ordine
                              </button>{' '}
                            </>
                          ) : null}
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
        ))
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
              <button
                key={s.id}
                type="button"
                className="tag"
                aria-label={`Ordine del plesso ${s.name}`}
                onClick={() => setCampusLevelOf(s.id)}
              >
                {s.name}
                {s.schoolLevel ? `, ${schoolLevelLabel(s.schoolLevel)}` : ''}
              </button>
            ))}
            {data.campuses.length === 0 ? <span className="label">Nessun plesso.</span> : null}
          </div>
        </Block>
      </div>

      {dialog === 'class' && year ? (
        <NewClassDialog
          yearLabel={year.label}
          levels={multiLevel ? levels : null}
          onlyLevel={multiLevel ? null : (levels[0] ?? null)}
          courses={data.courses}
          campuses={data.campuses}
          onClose={() => setDialog(null)}
          onSave={(body, options) =>
            void post('/classes', { schoolYearId: year.id, ...body }, 'Classe creata', options)
          }
        />
      ) : null}
      {leveling ? (
        <LevelDialog
          cls={classes.find((c) => c.id === leveling) ?? null}
          onClose={() => setLeveling(null)}
          onSave={(body) =>
            void post(`/classes/${leveling}/school-level`, body, 'Classe aggiornata')
          }
        />
      ) : null}
      {campusLevelOf ? (
        <CampusLevelDialog
          campus={data.campuses.find((c) => c.id === campusLevelOf) ?? null}
          onClose={() => setCampusLevelOf(null)}
          onSave={(body) =>
            void post(`/campuses/${campusLevelOf}/school-level`, body, 'Plesso aggiornato')
          }
        />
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
              <Checkbox name="vocational">
                Indirizzo professionale: gli studenti hanno il PFI e un docente tutor
              </Checkbox>
            ) : null}
            {dialog === 'campus' ? (
              <>
                <label className="field">
                  Indirizzo
                  <input name="address" maxLength={300} />
                </label>
                <SelectField
                  label="Ordine di scuola del plesso (facoltativo)"
                  hint="Il valore iniziale delle classi nuove del plesso"
                  name="schoolLevel"
                  defaultValue=""
                  options={[['', '–'], ...LEVEL_OPTIONS]}
                />
              </>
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
              <SelectField
                label="Docente"
                name="teacherId"
                options={teachers.map((t) => [t.userId, t.displayName] as const)}
              />
              <SelectField
                label="Materia"
                name="subjectId"
                options={directory.subjects.map((s) => [s.id, s.name] as const)}
              />
              <SelectField
                label="Gruppo (facoltativo: firma e voti solo per i suoi studenti)"
                name="studyGroupId"
                defaultValue=""
                options={[
                  ['', 'Tutta la classe'],
                  ...data.groups
                    .filter((g) => g.schoolYearId === year.id)
                    .map((g) => [g.id, g.name] as const),
                ]}
              />
              <SelectField
                label="Tipo"
                name="kind"
                options={Object.entries(TEACHING_KIND_LABELS)}
              />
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
          <SelectField
            label="Indirizzo"
            name="courseId"
            defaultValue={cls.courseId ?? ''}
            options={[['', '–'], ...courses.map((c) => [c.id, c.name] as const)]}
          />
          <SelectField
            label="Plesso"
            name="campusId"
            defaultValue={cls.campusId ?? ''}
            options={[['', '–'], ...campuses.map((c) => [c.id, c.name] as const)]}
          />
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

/** The API refused a class because one with the same name is already in the year. */
const isTaken = (error: unknown) =>
  error instanceof ApiRequestError && error.code === 'already_exists';

type ClassBody = {
  schoolLevel?: string;
  level: number | null;
  section: string;
  courseId?: string;
  campusId?: string;
};

/**
 * A new class of the year. With one school level only, nothing to choose: the API takes the
 * school's. With more, the level, from the plesso when it says one; the infanzia has no year.
 */
function NewClassDialog({
  yearLabel,
  levels,
  onlyLevel,
  courses,
  campuses,
  onClose,
  onSave,
}: {
  yearLabel: string;
  levels: string[] | null;
  /** The only school level of the school, when it has one: an infanzia alone has no year. */
  onlyLevel: string | null;
  courses: { id: string; name: string }[];
  campuses: { id: string; name: string; schoolLevel: string | null }[];
  onClose: () => void;
  onSave: (body: ClassBody, options: RunOptions) => void;
}) {
  const [schoolLevel, setSchoolLevel] = useState(levels?.[0] ?? '');
  const noYear = (levels ? schoolLevel : onlyLevel) === 'infanzia';
  const fields = useFieldErrors();
  return (
    <Dialog title={`Nuova classe, ${yearLabel}`} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          const opt = (k: string) => (String(f.get(k) ?? '') ? { [k]: String(f.get(k)) } : {});
          const level = noYear ? null : Number(f.get('level'));
          const section = String(f.get('section')).trim();
          const name = `${level ? `${level}ª ` : ''}${section}`;
          const taken = `Esiste già una classe ${name} in questo anno: scegli un’altra sezione.`;
          fields.clear();
          onSave(
            {
              ...(levels ? { schoolLevel } : {}),
              level,
              section,
              ...opt('courseId'),
              ...opt('campusId'),
            },
            {
              // A class with the same name in the year: the section is what to change.
              explain: (error) => (isTaken(error) ? taken : undefined),
              onError: (error) =>
                fields.fail(error, form, {
                  byCode: { already_exists: 'section' },
                  message: () => (isTaken(error) ? taken : undefined),
                }),
            },
          );
        }}
      >
        {levels ? (
          <SelectField
            label="Ordine di scuola"
            name="schoolLevel"
            value={schoolLevel}
            onChange={setSchoolLevel}
            options={[
              ...levels.map((l) => [l, schoolLevelLabel(l)] as const),
              ...LEVEL_OPTIONS.filter(([l]) => !levels.includes(l)),
            ]}
          />
        ) : null}
        <div className="form-row">
          {noYear ? null : (
            <SelectField label="Anno di corso" name="level" options={YEAR_OPTIONS} />
          )}
          <label className="field">
            Sezione
            <input
              name="section"
              required
              maxLength={10}
              placeholder="B"
              {...fields.control('section')}
            />
            {fields.message('section')}
          </label>
        </div>
        <div className="form-row">
          <SelectField
            label="Indirizzo"
            name="courseId"
            defaultValue=""
            options={[['', '–'], ...courses.map((c) => [c.id, c.name] as const)]}
          />
          <SelectField
            label="Plesso"
            name="campusId"
            defaultValue=""
            onChange={(id) => {
              const own = campuses.find((c) => c.id === id)?.schoolLevel;
              if (levels && own) setSchoolLevel(own);
            }}
            options={[['', '–'], ...campuses.map((c) => [c.id, c.name] as const)]}
          />
        </div>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Crea la classe
        </button>
      </form>
    </Dialog>
  );
}

/** The school level and year of course of a class already created (istituto comprensivo). */
function LevelDialog({
  cls,
  onClose,
  onSave,
}: {
  cls: ClassGroup | null;
  onClose: () => void;
  onSave: (body: { schoolLevel: string; level: number | null }) => void;
}) {
  const [schoolLevel, setSchoolLevel] = useState(cls?.schoolLevel ?? '');
  if (!cls) return null;
  const noYear = schoolLevel === 'infanzia';
  return (
    <Dialog title={`Ordine e anno di corso della ${cls.name}`} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          onSave({ schoolLevel, level: noYear ? null : Number(f.get('level')) });
        }}
      >
        <div className="form-row">
          <SelectField
            label="Ordine di scuola"
            name="schoolLevel"
            value={schoolLevel}
            onChange={setSchoolLevel}
            options={LEVEL_OPTIONS}
          />
          {noYear ? null : (
            <SelectField
              label="Anno di corso"
              name="level"
              defaultValue={String(cls.level ?? 1)}
              options={YEAR_OPTIONS}
            />
          )}
        </div>
        <p className="label">
          Una sezione dell’infanzia non ha anno di corso; la secondaria di primo grado va dalla 1ª
          alla 3ª.
        </p>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Salva
        </button>
      </form>
    </Dialog>
  );
}

/** The school level of a plesso: the starting value of its new classes, never of the others. */
function CampusLevelDialog({
  campus,
  onClose,
  onSave,
}: {
  campus: { name: string; schoolLevel: string | null } | null;
  onClose: () => void;
  onSave: (body: { schoolLevel: string | null }) => void;
}) {
  if (!campus) return null;
  return (
    <Dialog title={`Ordine del plesso ${campus.name}`} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          onSave({ schoolLevel: String(f.get('schoolLevel') ?? '') || null });
        }}
      >
        <SelectField
          label="Ordine di scuola"
          hint="Il valore iniziale delle classi nuove del plesso; «–» se ne ha più di uno"
          name="schoolLevel"
          defaultValue={campus.schoolLevel ?? ''}
          options={[['', '–'], ...LEVEL_OPTIONS]}
        />
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Salva
        </button>
      </form>
    </Dialog>
  );
}
