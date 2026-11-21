'use client';

import {
  ArrowClockwiseIcon,
  ArrowsLeftRightIcon,
  LockSimpleIcon,
  LockSimpleOpenIcon,
} from '@phosphor-icons/react';
import {
  SCHOOL_PROFILES,
  type TimetableDraft,
  type TimetableDraftList,
  TimetableDraftListSchema,
  TimetableDraftSchema,
  type TimetablePlanning,
  TimetablePlanningSchema,
  WISH_KINDS,
} from '@registro/contracts';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { TimetableGrid } from '@/components/timetable-grid';
import { useToast } from '@/components/toast';
import {
  Block,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  PageHead,
  Scroll,
  Segmented,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { formatDate, formatInstant, todayIso, WEEKDAYS, WISH_KIND_LABELS } from '@/lib/format';
import { ParallelSetsBlock } from './parallel-sets-block';

type Post = TimetablePlanning['posts'][number];
type Teacher = TimetablePlanning['teachers'][number];
type Settings = NonNullable<TimetablePlanning['settings']>;
type Profile = (typeof SCHOOL_PROFILES)[number];
type View = 'class' | 'teacher' | 'room';
type DraftPlacement = TimetableDraft['placements'][number];

const PROFILE_LABELS: Record<Profile, string> = {
  liceo: 'Liceo: materie distribuite nella settimana',
  tecnico: 'Tecnico: prima i laboratori a blocchi',
  professionale: 'Professionale: prima i laboratori a blocchi',
  artistico: 'Artistico: prima i laboratori a blocchi',
};
const KIND_LABELS: Record<Post['kind'], string> = {
  curricular: 'Curricolare',
  lab_codocent: 'Compresenza',
  religion: 'Religione',
  support: 'Sostegno',
};
const STATUS: Record<TimetableDraft['status'], [string, string]> = {
  queued: ['In coda', 'amber'],
  running: ['In corso', 'amber'],
  done: ['Pronta', 'green'],
  failed: ['Non riuscita', 'red'],
};
const ALL_DAYS = [1, 2, 3, 4, 5, 6];
const slotsOf = (s: Settings, day: number) =>
  s.days.includes(day)
    ? s.morningSlots + (s.afternoonDays.includes(day) ? s.afternoonSlots : 0)
    : 0;
const numberOf = (f: FormData, name: string) => {
  const v = String(f.get(name) ?? '').trim();
  return v === '' ? null : Number(v);
};

/**
 * The timetable generator (ORA-4): the office prepares the week, the hours of each teaching post
 * and the terms of the teachers; the presidenza asks for drafts, compares them, publishes one.
 */
export default function TimetableGeneratorPage() {
  const { call, can } = useSession();
  const { year, years, error: yearError, loading: yearLoading } = useCurrentYear();
  const [yearId, setYearId] = useState('');
  const [editPost, setEditPost] = useState<Post | null>(null);
  const [editTeacher, setEditTeacher] = useState<Teacher | null>(null);
  const [openDraft, setOpenDraft] = useState<string | null>(null);
  useEffect(() => {
    if (year && !yearId) setYearId(year.id);
  }, [year, yearId]);

  const { data, error, reload } = useLoad(
    async () =>
      yearId
        ? Promise.all([
            call(`/timetable-generator?schoolYearId=${yearId}`, {
              schema: TimetablePlanningSchema,
            }),
            call(`/timetable-generator/drafts?schoolYearId=${yearId}`, {
              schema: TimetableDraftListSchema,
            }),
          ])
        : null,
    [call, yearId],
  );
  // While the worker generates, look again every few seconds.
  const waiting = data?.[1].drafts.some((d) => d.status === 'queued' || d.status === 'running');
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void reload(), 3000);
    return () => clearInterval(timer);
  }, [waiting, reload]);

  if (!can.office && !can.presidenza)
    return (
      <Empty title="Il generatore dell’orario lo usano la segreteria e la presidenza.">
        Il tuo orario è in «Orario».
      </Empty>
    );
  if (yearError) return <ErrorNote error={yearError} />;
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (yearLoading) return <Loading />;
  if (!year)
    return (
      <Empty title="Nessun anno scolastico.">
        L’orario è di un anno scolastico: la segreteria lo crea da «Anno e periodi».
      </Empty>
    );
  if (!data) return <Loading />;
  const [planning, drafts] = data;
  const done = () => {
    setEditPost(null);
    setEditTeacher(null);
    void reload();
  };

  return (
    <>
      <PageHead
        crumbs={<Link href="/segreteria/orario">Orario e campanelle</Link>}
        title="Generatore dell’orario"
        subtitle="Prima i dati della scuola, poi le bozze: nessuna tocca l’orario in vigore finché non la pubblichi."
        aside={
          years.length > 1 ? (
            <SelectField
              label="Anno scolastico"
              hideLabel
              className="compact"
              value={yearId}
              onChange={setYearId}
              options={years.map((y) => [y.id, y.label] as const)}
            />
          ) : null
        }
      />
      <Readiness problems={planning.problems} />
      <WeekBlock planning={planning} onSaved={done} />
      <PostsBlock planning={planning} onEdit={setEditPost} />
      <ParallelSetsBlock planning={planning} onSaved={done} />
      {planning.settings ? (
        <TeachersBlock planning={planning} settings={planning.settings} onEdit={setEditTeacher} />
      ) : null}
      <DraftsBlock
        planning={planning}
        drafts={drafts}
        open={openDraft}
        onOpen={setOpenDraft}
        onChanged={() => void reload()}
      />
      {editPost ? (
        <LoadDialog
          post={editPost}
          rooms={planning.rooms}
          onClose={() => setEditPost(null)}
          onSaved={done}
        />
      ) : null}
      {editTeacher && planning.settings ? (
        <TermsDialog
          teacher={editTeacher}
          settings={planning.settings}
          yearId={planning.schoolYearId}
          onClose={() => setEditTeacher(null)}
          onSaved={done}
        />
      ) : null}
    </>
  );
}

function Readiness({ problems }: { problems: string[] }) {
  if (problems.length === 0)
    return (
      <p className="callout green" role="status">
        I dati sono completi: la presidenza può generare una bozza.
      </p>
    );
  return (
    <div className="callout" role="status">
      <strong>Prima di generare</strong>
      <ul>
        {problems.slice(0, 12).map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {problems.length > 12 ? <p className="label">E altri {problems.length - 12}.</p> : null}
    </div>
  );
}

function WeekBlock({ planning, onSaved }: { planning: TimetablePlanning; onSaved: () => void }) {
  const { call } = useSession();
  const toast = useToast();
  const s = planning.settings;
  const [days, setDays] = useState<number[]>(s?.days ?? [1, 2, 3, 4, 5]);
  const [afternoons, setAfternoons] = useState<number[]>(s?.afternoonDays ?? []);
  const toggle = (list: number[], day: number, on: boolean) =>
    on ? [...list, day].sort((a, b) => a - b) : list.filter((d) => d !== day);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const afternoonDays = afternoons.filter((d) => days.includes(d));
    const ok = await toast.run(
      () =>
        call('/timetable-generator/settings', {
          method: 'POST',
          body: {
            schoolYearId: planning.schoolYearId,
            days,
            morningSlots: Number(f.get('morningSlots')),
            afternoonDays,
            afternoonSlots: afternoonDays.length > 0 ? Number(f.get('afternoonSlots') || 0) : 0,
            profile: f.get('profile'),
            acceptsWishes: f.get('acceptsWishes') === 'on',
            wishesDeadline: String(f.get('wishesDeadline') ?? '') || null,
            wishKinds: f.getAll('wishKinds').map(String),
            wishesMinFreeDays: Number(f.get('wishesMinFreeDays') || 1),
            ...(s?.weights ? { weights: s.weights } : {}),
          },
        }),
      'Settimana salvata',
    );
    if (ok) onSaved();
  }

  return (
    <Block
      title="Settimana"
      hint={
        s
          ? `Salvata da ${s.updatedByName} il ${formatDate(s.updatedAt.slice(0, 10))}`
          : 'Da impostare'
      }
    >
      <form className="form" onSubmit={save} style={{ marginTop: 8 }}>
        <fieldset className="field">
          <legend>Giorni di scuola</legend>
          <div className="form-row">
            {ALL_DAYS.map((d) => (
              <Checkbox
                key={d}
                checked={days.includes(d)}
                onChange={(on) => setDays(toggle(days, d, on))}
              >
                {WEEKDAYS[d]}
              </Checkbox>
            ))}
          </div>
        </fieldset>
        <div className="form-row">
          <label className="field">
            Ore del mattino
            <input
              name="morningSlots"
              type="number"
              min={1}
              max={8}
              defaultValue={s?.morningSlots ?? 6}
              required
            />
          </label>
          <label className="field">
            Ore del pomeriggio
            <input
              name="afternoonSlots"
              type="number"
              min={0}
              max={6}
              defaultValue={s?.afternoonSlots ?? 2}
            />
          </label>
          <SelectField
            label="Tipo di scuola"
            name="profile"
            defaultValue={s?.profile ?? 'liceo'}
            options={SCHOOL_PROFILES.map((p) => [p, PROFILE_LABELS[p]] as const)}
          />
        </div>
        <fieldset className="field">
          <legend>Giorni con il pomeriggio (nessuno per una scuola solo di mattina)</legend>
          <div className="form-row">
            {days.map((d) => (
              <Checkbox
                key={d}
                checked={afternoons.includes(d)}
                onChange={(on) => setAfternoons(toggle(afternoons, d, on))}
              >
                {WEEKDAYS[d]}
              </Checkbox>
            ))}
          </div>
        </fieldset>
        <Checkbox name="acceptsWishes" defaultChecked={s?.acceptsWishes ?? false}>
          La scuola accoglie i desiderata dei docenti (giorno libero, ingresso, uscita)
        </Checkbox>
        <fieldset className="field">
          <legend>Desiderata che la scuola accoglie (i docenti li scrivono da «Desiderata»)</legend>
          <div className="form-row">
            {WISH_KINDS.map((k) => (
              <Checkbox
                key={k}
                name="wishKinds"
                value={k}
                defaultChecked={s ? s.wishKinds.includes(k) : true}
              >
                {WISH_KIND_LABELS[k]}
              </Checkbox>
            ))}
          </div>
        </fieldset>
        <div className="form-row">
          <DateField
            label="Ultimo giorno per scriverli (vuoto = nessuna scadenza)"
            name="wishesDeadline"
            defaultValue={s?.wishesDeadline ?? undefined}
          />
          <label className="field">
            Il giorno libero si sceglie fra almeno (giorni)
            <input
              name="wishesMinFreeDays"
              type="number"
              min={1}
              max={6}
              defaultValue={s?.wishesMinFreeDays ?? 1}
            />
          </label>
        </div>
        <div>
          <button type="submit" className="btn accent">
            Salva la settimana
          </button>
        </div>
      </form>
    </Block>
  );
}

function PostsBlock({
  planning,
  onEdit,
}: {
  planning: TimetablePlanning;
  onEdit: (post: Post) => void;
}) {
  const rooms = new Map(planning.rooms.map((r) => [r.id, r.name]));
  const week = planning.settings
    ? ALL_DAYS.reduce((n, d) => n + slotsOf(planning.settings as Settings, d), 0)
    : null;
  return (
    <Block
      title="Cattedre"
      hint={
        planning.classHours.length > 0
          ? planning.classHours
              .map((c) => `${c.className} ${c.hours}${week ? `/${week}` : ''} ore`)
              .join(', ')
          : undefined
      }
    >
      {planning.posts.length === 0 ? (
        <Empty title="Nessuna cattedra in quest’anno.">
          Le cattedre si assegnano da «Classi»: docente, materia e classe.
        </Empty>
      ) : (
        <Scroll style={{ marginTop: 8 }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Classe</th>
                <th scope="col">Materia</th>
                <th scope="col">Docente</th>
                <th scope="col">Tipo</th>
                <th scope="col" className="r">
                  Ore a settimana
                </th>
                <th scope="col">Blocco e aule</th>
                <th scope="col" className="r">
                  <span className="sr-only">Azioni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {planning.posts.map((p) => (
                <tr key={p.teachingId}>
                  <th scope="row">{p.className}</th>
                  <td>
                    {p.subjectName}
                    {p.studyGroupName ? <span className="label"> ({p.studyGroupName})</span> : null}
                  </td>
                  <td>{p.teacherName}</td>
                  <td>{KIND_LABELS[p.kind]}</td>
                  <td className="r num">
                    {p.load ? p.load.weeklyHours : <span className="tag amber">Da indicare</span>}
                  </td>
                  <td>
                    {p.load
                      ? [
                          p.load.blockSize && p.load.blockSize > 1
                            ? `blocchi da ${p.load.blockSize}`
                            : null,
                          p.load.maxPerDay ? `max ${p.load.maxPerDay} al giorno` : null,
                          ...p.load.roomIds.map((r) => rooms.get(r) ?? 'Aula'),
                        ]
                          .filter(Boolean)
                          .join(', ') || '–'
                      : '–'}
                  </td>
                  <td className="r">
                    <button type="button" className="btn small line" onClick={() => onEdit(p)}>
                      Modifica
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
    </Block>
  );
}

function LoadDialog({
  post,
  rooms,
  onClose,
  onSaved,
}: {
  post: Post;
  rooms: TimetablePlanning['rooms'];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [roomIds, setRoomIds] = useState<string[]>(post.load?.roomIds ?? []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const block = String(f.get('blockSize') ?? '');
    const ok = await toast.run(
      () =>
        call(`/timetable-generator/loads/${post.teachingId}`, {
          method: 'POST',
          body: {
            weeklyHours: Number(f.get('weeklyHours')),
            blockSize: block === '' || block === '1' ? null : Number(block),
            maxPerDay: numberOf(f, 'maxPerDay'),
            roomIds,
          },
        }),
      'Ore salvate',
    );
    if (ok) onSaved();
  }
  return (
    <Dialog title={`${post.className}, ${post.subjectName}`} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <p className="label">
          {post.teacherName}, {KIND_LABELS[post.kind].toLowerCase()}
          {post.kind === 'lab_codocent'
            ? ': le ore in compresenza, comprese in quelle della cattedra curricolare.'
            : '.'}
        </p>
        <div className="form-row">
          <label className="field">
            Ore a settimana
            <input
              name="weeklyHours"
              type="number"
              min={1}
              max={40}
              defaultValue={post.load?.weeklyHours ?? ''}
              required
            />
          </label>
          <SelectField
            label="Ore di fila"
            name="blockSize"
            defaultValue={String(post.load?.blockSize ?? 1)}
            options={[
              ['1', 'Ore singole'],
              ['2', 'Blocchi da 2'],
              ['3', 'Blocchi da 3'],
            ]}
          />
          <label className="field">
            Massimo al giorno
            <input
              name="maxPerDay"
              type="number"
              min={1}
              max={8}
              defaultValue={post.load?.maxPerDay ?? ''}
            />
          </label>
        </div>
        {rooms.length > 0 ? (
          <fieldset className="field">
            <legend>Aule ammesse (laboratori, palestra); nessuna = l’aula della classe</legend>
            <div className="form-row">
              {rooms.map((r) => (
                <Checkbox
                  key={r.id}
                  checked={roomIds.includes(r.id)}
                  onChange={(on) =>
                    setRoomIds(on ? [...roomIds, r.id] : roomIds.filter((x) => x !== r.id))
                  }
                >
                  {r.name}
                </Checkbox>
              ))}
            </div>
          </fieldset>
        ) : null}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Annulla
          </button>
          <button type="submit" className="btn accent">
            Salva
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function wishesOf(t: Teacher): string {
  const w = t.terms;
  if (!w) return '–';
  return (
    [
      w.freeDayAmong.length > 0
        ? `giorno libero: ${w.freeDayAmong.map((d) => WEEKDAYS[d]).join(' o ')}`
        : null,
      w.startFrom ? `dalla ${w.startFrom}ª ora` : null,
      w.endBy ? `entro la ${w.endBy}ª ora` : null,
    ]
      .filter(Boolean)
      .join(', ') || '–'
  );
}

function TeachersBlock({
  planning,
  settings,
  onEdit,
}: {
  planning: TimetablePlanning;
  settings: Settings;
  onEdit: (t: Teacher) => void;
}) {
  return (
    <Block
      title="Docenti"
      hint={
        settings.acceptsWishes
          ? 'I desiderata contano, dopo le regole rigide'
          : 'La scuola non accoglie i desiderata: contano solo le ore in cui il docente non c’è'
      }
    >
      <Scroll style={{ marginTop: 8 }}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Docente</th>
              <th scope="col" className="r">
                Ore in cui non c’è
              </th>
              <th scope="col" className="r">
                Massimo al giorno
              </th>
              <th scope="col">Desiderata</th>
              <th scope="col" className="r">
                <span className="sr-only">Azioni</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {planning.teachers.map((t) => (
              <tr key={t.teacherId}>
                <th scope="row">{t.name}</th>
                <td className="r num">{t.terms?.unavailable.length || '–'}</td>
                <td className="r num">{t.terms?.maxPerDay ?? '–'}</td>
                <td>{wishesOf(t)}</td>
                <td className="r">
                  <button type="button" className="btn small line" onClick={() => onEdit(t)}>
                    Modifica
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
    </Block>
  );
}

function TermsDialog({
  teacher,
  settings,
  yearId,
  onClose,
  onSaved,
}: {
  teacher: Teacher;
  settings: Settings;
  yearId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const key = (d: number, s: number) => `${d}.${s}`;
  const [away, setAway] = useState(
    new Set((teacher.terms?.unavailable ?? []).map((u) => key(u.day, u.slot))),
  );
  const [free, setFree] = useState<number[]>(teacher.terms?.freeDayAmong ?? []);
  const longest = Math.max(...settings.days.map((d) => slotsOf(settings, d)));
  const slotOptions = [
    ['', 'Nessuna preferenza'] as const,
    ...Array.from({ length: longest }, (_, i) => [String(i + 1), `${i + 1}ª ora`] as const),
  ];
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await toast.run(
      () =>
        call(`/timetable-generator/teachers/${teacher.teacherId}`, {
          method: 'POST',
          body: {
            schoolYearId: yearId,
            unavailable: [...away].map((k) => {
              const [day, slot] = k.split('.').map(Number);
              return { day, slot };
            }),
            maxPerDay: numberOf(f, 'maxPerDay'),
            freeDayAmong: free,
            startFrom: numberOf(f, 'startFrom'),
            endBy: numberOf(f, 'endBy'),
          },
        }),
      'Salvato',
    );
    if (ok) onSaved();
  }
  return (
    <Dialog title={teacher.name} onClose={onClose} wide>
      <form className="form" onSubmit={save}>
        <fieldset className="field">
          <legend>
            Ore in cui non c’è (altra scuola, part time): il generatore non le usa mai
          </legend>
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Ora</th>
                  {settings.days.map((d) => (
                    <th key={d} scope="col">
                      {WEEKDAYS[d]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: longest }, (_, i) => i + 1).map((slot) => (
                  <tr key={slot}>
                    <th scope="row" className="num">
                      {slot}ª
                    </th>
                    {settings.days.map((d) => (
                      <td key={d}>
                        {slot <= slotsOf(settings, d) ? (
                          <Checkbox
                            checked={away.has(key(d, slot))}
                            onChange={(on) => {
                              const next = new Set(away);
                              if (on) next.add(key(d, slot));
                              else next.delete(key(d, slot));
                              setAway(next);
                            }}
                          >
                            <span className="sr-only">
                              {WEEKDAYS[d]}, {slot}ª ora
                            </span>
                          </Checkbox>
                        ) : null}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        </fieldset>
        <label className="field">
          Massimo di ore al giorno
          <input
            name="maxPerDay"
            type="number"
            min={1}
            max={8}
            defaultValue={teacher.terms?.maxPerDay ?? ''}
          />
        </label>
        <fieldset className="field">
          <legend>Desiderata: un giorno libero fra questi</legend>
          <div className="form-row">
            {settings.days.map((d) => (
              <Checkbox
                key={d}
                checked={free.includes(d)}
                onChange={(on) => setFree(on ? [...free, d] : free.filter((x) => x !== d))}
              >
                {WEEKDAYS[d]}
              </Checkbox>
            ))}
          </div>
        </fieldset>
        <div className="form-row">
          <SelectField
            label="Ingresso non prima della"
            name="startFrom"
            defaultValue={String(teacher.terms?.startFrom ?? '')}
            options={slotOptions}
          />
          <SelectField
            label="Uscita entro la"
            name="endBy"
            defaultValue={String(teacher.terms?.endBy ?? '')}
            options={slotOptions}
          />
        </div>
        {!settings.acceptsWishes ? (
          <p className="label">
            La scuola oggi non accoglie i desiderata: si salvano, ma il generatore non li usa.
          </p>
        ) : null}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Annulla
          </button>
          <button type="submit" className="btn accent">
            Salva
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DraftsBlock({
  planning,
  drafts,
  open,
  onOpen,
  onChanged,
}: {
  planning: TimetablePlanning;
  drafts: TimetableDraftList;
  open: string | null;
  onOpen: (id: string | null) => void;
  onChanged: () => void;
}) {
  const { call, can } = useSession();
  const toast = useToast();
  const [long, setLong] = useState(false);
  async function generate() {
    const ok = await toast.run(
      () =>
        call('/timetable-generator/drafts', {
          method: 'POST',
          body: { schoolYearId: planning.schoolYearId, iterations: long ? 1_500_000 : 300_000 },
        }),
      'Bozza in preparazione',
    );
    if (ok) onChanged();
  }
  return (
    <Block
      title="Bozze"
      action={
        can.presidenza ? (
          <div className="actions">
            <Checkbox checked={long} onChange={setLong}>
              Ricerca più lunga
            </Checkbox>
            <button
              type="button"
              className="btn accent"
              disabled={planning.problems.length > 0}
              onClick={() => void generate()}
            >
              Genera una bozza
            </button>
          </div>
        ) : undefined
      }
    >
      {drafts.drafts.length === 0 ? (
        <Empty title="Nessuna bozza.">
          {can.presidenza
            ? 'Quando i dati sono completi, «Genera una bozza»: ci vogliono pochi secondi.'
            : 'Le bozze le chiede la presidenza, quando i dati sono completi.'}
        </Empty>
      ) : (
        <Scroll style={{ marginTop: 8 }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Chiesta</th>
                <th scope="col">Stato</th>
                <th scope="col" className="r">
                  Ore buche dei docenti
                </th>
                <th scope="col" className="r">
                  Blocchi spezzati
                </th>
                <th scope="col" className="r">
                  Desiderata accolti
                </th>
                <th scope="col" className="r">
                  <span className="sr-only">Azioni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {drafts.drafts.map((d) => {
                const [label, tone] = STATUS[d.status];
                return (
                  <tr key={d.id}>
                    <th scope="row">
                      {formatDate(d.createdAt.slice(0, 10))}, {d.requestedByName}
                    </th>
                    <td>
                      <span className={`tag ${tone}`}>{label}</span>{' '}
                      {d.ok === false ? <span className="tag red">Regole violate</span> : null}
                      {d.publishedFrom ? (
                        <span className="tag accent">
                          In vigore dal {formatDate(d.publishedFrom)}
                        </span>
                      ) : null}
                      {d.basedOnId ? <span className="tag ink">Rigenerata</span> : null}
                      {d.editedAt ? <span className="tag ink">Ritoccata a mano</span> : null}
                    </td>
                    <td className="r num">{d.costs?.teacherGaps ?? '–'}</td>
                    <td className="r num">{d.costs?.blocksBroken ?? '–'}</td>
                    <td className="r num">
                      {d.wishes && d.wishes.total > 0
                        ? `${d.wishes.met} su ${d.wishes.total}${d.wishes.considered ? '' : ' (non considerati)'}`
                        : '–'}
                    </td>
                    <td className="r">
                      {d.status === 'done' ? (
                        <button
                          type="button"
                          className="btn small line"
                          aria-pressed={open === d.id}
                          onClick={() => onOpen(open === d.id ? null : d.id)}
                        >
                          {open === d.id ? 'Chiudi' : 'Apri'}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Scroll>
      )}
      {open ? (
        <DraftView
          id={open}
          days={planning.settings?.days ?? [1, 2, 3, 4, 5]}
          slots={
            planning.settings
              ? Math.max(...ALL_DAYS.map((d) => slotsOf(planning.settings as Settings, d)))
              : undefined
          }
          onChanged={onChanged}
          onOpen={onOpen}
        />
      ) : null}
    </Block>
  );
}

function DraftView({
  id,
  days,
  slots,
  onChanged,
  onOpen,
}: {
  id: string;
  days: number[];
  slots: number | undefined;
  onChanged: () => void;
  onOpen: (id: string | null) => void;
}) {
  const { call, can } = useSession();
  const toast = useToast();
  const [view, setView] = useState<View>('class');
  const [who, setWho] = useState('');
  const [publishing, setPublishing] = useState(false);
  // The hour picked to be swapped: the next one picked in the same class takes its lesson.
  const [moving, setMoving] = useState<DraftPlacement | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/timetable-generator/drafts/${id}`, { schema: TimetableDraftSchema }),
    [call, id],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;

  const choices = new Map<string, string>();
  for (const p of data.placements) {
    if (view === 'class') choices.set(p.classGroupId, p.className);
    if (view === 'teacher') for (const t of p.teachers) choices.set(t.id, t.name);
    if (view === 'room' && p.roomId) choices.set(p.roomId, p.roomName ?? 'Aula');
  }
  const options = [...choices].sort((a, b) => a[1].localeCompare(b[1], 'it'));
  const current = choices.has(who) ? who : (options[0]?.[0] ?? '');
  const shown = data.placements.filter((p) =>
    view === 'class'
      ? p.classGroupId === current
      : view === 'teacher'
        ? p.teachers.some((t) => t.id === current)
        : p.roomId === current,
  );

  const draft = data;
  // Changes by hand: only the presidenza, only in the class view; a published draft keeps its hours.
  const editable = can.presidenza && view === 'class';
  const swappable = editable && !draft.publishedFrom;
  const hourName = (p: DraftPlacement) => `${WEEKDAYS[p.day]} ${p.slot}ª ora, ${p.subjectName}`;

  async function swapWith(target: DraftPlacement) {
    if (!moving || moving.classGroupId !== target.classGroupId) return;
    const ok = await toast.run(
      () =>
        call(`/timetable-generator/drafts/${id}/swap`, {
          method: 'POST',
          body: {
            classGroupId: moving.classGroupId,
            from: { day: moving.day, slot: moving.slot },
            to: { day: target.day, slot: target.slot },
          },
        }),
      'Ore scambiate',
    );
    setMoving(null);
    if (ok) {
      void reload();
      onChanged();
    }
  }

  async function toggleLock(p: DraftPlacement) {
    const same = (h: { classGroupId: string; day: number; slot: number }) =>
      h.classGroupId === p.classGroupId && h.day === p.day && h.slot === p.slot;
    const hours = p.locked
      ? draft.locked.filter((h) => !same(h))
      : [...draft.locked, { classGroupId: p.classGroupId, day: p.day, slot: p.slot }];
    const ok = await toast.run(
      () => call(`/timetable-generator/drafts/${id}/locks`, { method: 'POST', body: { hours } }),
      p.locked ? 'Ora sbloccata' : 'Ora bloccata',
    );
    if (ok) void reload();
  }

  async function regenerate() {
    const ok = await toast.run(
      () =>
        call(`/timetable-generator/drafts/${id}/regenerate`, {
          method: 'POST',
          body: {},
        }),
      'Nuova bozza in preparazione',
    );
    if (ok) {
      onOpen(null);
      onChanged();
    }
  }

  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validFrom = new FormData(e.currentTarget).get('validFrom');
    const ok = await toast.run(
      () =>
        call(`/timetable-generator/drafts/${id}/publish`, { method: 'POST', body: { validFrom } }),
      'Orario pubblicato',
    );
    if (ok) {
      setPublishing(false);
      onChanged();
    }
  }

  return (
    <div style={{ marginTop: 16 }}>
      {data.violations.length > 0 ? (
        <div className="callout" role="status">
          <strong>Regole rigide violate: questa bozza non si può pubblicare</strong>
          <ul>
            {data.violations.slice(0, 10).map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="form-row">
        <Segmented
          label="Vedi la bozza per"
          value={view}
          onChange={(v) => {
            setView(v);
            setWho('');
            setMoving(null);
          }}
          options={[
            ['class', 'Classe'],
            ['teacher', 'Docente'],
            ['room', 'Aula'],
          ]}
        />
        {options.length > 0 ? (
          <SelectField
            label={view === 'class' ? 'Classe' : view === 'teacher' ? 'Docente' : 'Aula'}
            hideLabel
            className="compact"
            value={current}
            onChange={(v) => {
              setWho(v);
              setMoving(null);
            }}
            options={options.map(([k, v]) => [k, v] as const)}
          />
        ) : null}
        {can.presidenza ? (
          <button type="button" className="btn line" onClick={() => void regenerate()}>
            <ArrowClockwiseIcon aria-hidden="true" />
            {data.locked.length > 0
              ? `Rigenera tenendo ${data.locked.length === 1 ? 'l’ora bloccata' : `le ${data.locked.length} ore bloccate`}`
              : 'Rigenera'}
          </button>
        ) : null}
        {can.presidenza && data.ok && !data.publishedFrom ? (
          <button type="button" className="btn accent" onClick={() => setPublishing(true)}>
            Pubblica
          </button>
        ) : null}
      </div>
      {data.editedAt ? (
        <p className="label">Ritoccata a mano, l’ultima volta il {formatInstant(data.editedAt)}.</p>
      ) : null}
      {editable ? (
        <p className="label">
          {swappable
            ? '«Sposta» su un’ora e poi «Scambia» su un’altra della stessa classe: le due lezioni si scambiano, se nessuna regola rigida si rompe. Le ore bloccate restano ferme anche quando rigeneri.'
            : 'La bozza è in vigore: blocca le ore da tenere e rigenera per cambiarla.'}
        </p>
      ) : null}
      {moving ? (
        <div className="callout" role="status">
          <strong>Sposti {hourName(moving)}</strong>: scegli l’ora con cui scambiarla.{' '}
          <button type="button" className="btn small ghost" onClick={() => setMoving(null)}>
            Annulla
          </button>
        </div>
      ) : null}
      {options.length === 0 ? (
        <p className="empty">Nessuna lezione in un’aula speciale in questa bozza.</p>
      ) : (
        <TimetableGrid
          caption={`Bozza dell’orario: ${choices.get(current) ?? ''}`}
          bells={[]}
          days={Math.max(...days)}
          {...(slots ? { slots } : {})}
          items={shown.map((p, i) => ({
            key: `${p.day}.${p.slot}.${i}`,
            weekday: p.day,
            slot: p.slot,
            content: (
              <>
                <strong>{view === 'class' ? p.subjectName : p.className}</strong>
                <br />
                <span className="label">
                  {view === 'teacher' ? p.subjectName : p.teachers.map((t) => t.name).join(', ')}
                  {p.roomName && view !== 'room' ? `, ${p.roomName}` : ''}
                </span>
                {p.locked ? (
                  <>
                    <br />
                    <span className="tag ink">
                      <LockSimpleIcon aria-hidden="true" /> Bloccata
                    </span>
                  </>
                ) : null}
                {editable ? (
                  <HourActions
                    placement={p}
                    name={hourName(p)}
                    swappable={swappable}
                    moving={moving}
                    onMove={setMoving}
                    onSwap={(target) => void swapWith(target)}
                    onLock={(target) => void toggleLock(target)}
                  />
                ) : null}
              </>
            ),
          }))}
        />
      )}
      {data.wishOutcomes.length > 0 ? <WishOutcomes draft={data} /> : null}
      {publishing ? (
        <Dialog title="Pubblica l’orario" onClose={() => setPublishing(false)}>
          <form className="form" onSubmit={publish}>
            <p>
              Da quella data l’orario delle classi della bozza è questo: le ore di prima finiscono
              il giorno prima e restano nella storia.
            </p>
            <DateField label="In vigore dal" name="validFrom" defaultValue={todayIso()} required />
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setPublishing(false)}>
                Annulla
              </button>
              <button type="submit" className="btn accent">
                Pubblica
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}

/** The teachers' wishes in a draft (ORA-5): how many it meets and, for each, why not. */
function WishOutcomes({ draft }: { draft: TimetableDraft }) {
  const w = draft.wishes;
  return (
    <section style={{ marginTop: 16 }} aria-labelledby="draft-wishes">
      <h3 id="draft-wishes" className="label">
        Desiderata dei docenti
        {w ? `: ${w.met} accolti su ${w.total}, di ${w.teachers} docenti` : ''}
        {w && !w.considered ? ' (la bozza è stata generata senza i desiderata)' : ''}
      </h3>
      <Scroll>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Docente</th>
              <th scope="col">Desiderata</th>
              <th scope="col">Esito</th>
            </tr>
          </thead>
          <tbody>
            {draft.wishOutcomes.flatMap((t) =>
              t.outcomes.map((o, i) => (
                <tr key={`${t.teacherId}.${o.kind}`}>
                  {i === 0 ? (
                    <th scope="row" rowSpan={t.outcomes.length}>
                      {t.teacherName}
                    </th>
                  ) : null}
                  <td>{o.label}</td>
                  <td>
                    {o.met ? (
                      <span className="tag green">Accolto</span>
                    ) : (
                      <>
                        <span className="tag amber">Non accolto</span> {o.reason}
                      </>
                    )}
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </Scroll>
    </section>
  );
}

/** The buttons of an hour of a draft: pick it to swap, swap with the picked one, lock it. */
function HourActions({
  placement: p,
  name,
  swappable,
  moving,
  onMove,
  onSwap,
  onLock,
}: {
  placement: DraftPlacement;
  name: string;
  swappable: boolean;
  moving: DraftPlacement | null;
  onMove: (p: DraftPlacement | null) => void;
  onSwap: (p: DraftPlacement) => void;
  onLock: (p: DraftPlacement) => void;
}) {
  // The hour picked to move: only an hour of the same class can take its place.
  const sameClass = moving?.classGroupId === p.classGroupId;
  const picked = sameClass && moving?.day === p.day && moving.slot === p.slot;
  return (
    <span className="actions" style={{ marginTop: 4 }}>
      {swappable && !p.locked && (!moving || sameClass) ? (
        moving ? (
          picked ? (
            <button type="button" className="btn small ghost" onClick={() => onMove(null)}>
              Annulla<span className="sr-only"> lo spostamento di {name}</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn small line"
              aria-label={`Scambia con ${name}`}
              onClick={() => onSwap(p)}
            >
              <ArrowsLeftRightIcon aria-hidden="true" /> Scambia
            </button>
          )
        ) : (
          <button
            type="button"
            className="btn small line"
            aria-label={`Sposta ${name}`}
            onClick={() => onMove(p)}
          >
            <ArrowsLeftRightIcon aria-hidden="true" /> Sposta
          </button>
        )
      ) : null}
      {!moving ? (
        <button
          type="button"
          className="btn small ghost"
          // One name, the state in `aria-pressed`: pressed means locked (WCAG 4.1.2).
          aria-pressed={p.locked}
          aria-label={`Blocca ${name}`}
          onClick={() => onLock(p)}
        >
          {p.locked ? (
            <LockSimpleIcon aria-hidden="true" />
          ) : (
            <LockSimpleOpenIcon aria-hidden="true" />
          )}
          Blocca
        </button>
      ) : null}
    </span>
  );
}
