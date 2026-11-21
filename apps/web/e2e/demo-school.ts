// A school full of invented data for trying the web app and for the end-to-end tests.
// Everything goes through the public API, like any other client; only the guardian's SPID
// session is written directly (there is no identity provider in development), exactly as the
// API tests do. Refuses any non-local database or API.
//
// Usage (API on :3101): pnpm --filter @registro/web demo:school
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3101';
export const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:3100';
const PASSWORD = 'password-di-sviluppo';
const ROOT = join(__dirname, '..', '..', '..');

export interface DemoSchool {
  schoolId: string;
  password: string;
  teacherEmail: string;
  secretaryEmail: string;
  principalEmail: string;
  /** A collaboratrice scolastica, for the day's cover sheet (SUB-9). */
  assistantEmail: string;
  guardianName: string;
  /** Value of the `better-auth.session_token` cookie of the guardian (SPID). */
  guardianCookie: string;
  /** Same, for the student Luca Martini (SPID). */
  studentCookie: string;
  classId: string;
  className: string;
  /** A second class of the class teacher (5ª A), with no students: for the class switcher. */
  otherClassId: string;
  otherClassName: string;
  childName: string;
}

type Json = Record<string, unknown>;

function isLocal(url: string): boolean {
  const host = new URL(url).hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

/** A signed-in person acting in one school. */
export async function signIn(email: string, schoolId: string) {
  const response = await fetch(`${API_URL}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: WEB_URL },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!response.ok) throw new Error(`sign-in ${email}: ${response.status}`);
  const cookie = response.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  return client(cookie, schoolId);
}

function client(cookie: string, schoolId: string) {
  const call = async <T = Json>(method: 'GET' | 'POST', path: string, body?: unknown) => {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        cookie,
        origin: WEB_URL,
        'x-school-id': schoolId,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return (text ? JSON.parse(text) : null) as T;
  };
  return {
    get: <T = Json>(path: string) => call<T>('GET', path),
    post: <T = Json>(path: string, body: unknown = {}) => call<T>('POST', path, body),
  };
}

function romeToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() || 7;

/** The school days before `iso`, most recent first. */
function schoolDaysBefore(iso: string, count: number): string[] {
  const days: string[] = [];
  let d = iso;
  while (days.length < count) {
    d = addDays(d, -1);
    if (weekday(d) <= 5) days.push(d);
  }
  return days;
}

function nextSchoolDay(iso: string, skip = 1): string {
  let d = iso;
  let left = skip;
  while (left > 0) {
    d = addDays(d, 1);
    if (weekday(d) <= 5) left -= 1;
  }
  return d;
}

/** Writes a session as SPID would create it; the cookie is signed like Better Auth signs it. */
async function spidSession(userId: string): Promise<string> {
  const url = process.env.AUTH_DATABASE_URL;
  const secret = process.env.AUTH_SECRET;
  if (!url || !secret) throw new Error('AUTH_DATABASE_URL and AUTH_SECRET must be set (.env).');
  if (!isLocal(url)) throw new Error('Refusing a non-local database.');
  const token = randomBytes(24).toString('hex');
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query(
      `insert into auth_sessions (id, user_id, token, expires_at, sign_in_method)
       values ($1, $2, $3, now() + interval '7 days', 'spid')`,
      [`e2e_${randomBytes(10).toString('hex')}`, userId, token],
    );
  } finally {
    await db.end();
  }
  const signature = createHmac('sha256', secret).update(token).digest('base64');
  return encodeURIComponent(`${token}.${signature}`);
}

/**
 * The password an invented member of the personnel chose from their invitation (nobody else
 * chooses it, SEC-2): there is no mailbox here, so it is written directly, with the same hash as
 * the seeded teacher (the development password), with the mark the link leaves.
 */
async function choosePassword(userId: string, seededEmail: string): Promise<void> {
  const url = process.env.AUTH_DATABASE_URL;
  if (!url || !isLocal(url)) throw new Error('AUTH_DATABASE_URL must be set and local.');
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query(
      `insert into auth_accounts (id, user_id, account_id, provider_id, password)
       select $1, $2, $2, 'credential', a.password from auth_accounts a
       join users u on u.id = a.user_id
       where u.email = $3 and a.provider_id = 'credential'`,
      [`acc_e2e${randomBytes(8).toString('hex')}`, userId, seededEmail],
    );
    // As the link would: who chose the password from their email may set up the first
    // authenticator app with it for three days (SEC-4, ENROLLMENT_LINK_PREFIX in the API).
    await db.query(
      `insert into auth_verifications (id, identifier, value, expires_at)
       values ($1, $2, $3, now() + interval '3 days')`,
      [`vrf_e2e${randomBytes(8).toString('hex')}`, `second-factor-enrollment-${userId}`, userId],
    );
  } finally {
    await db.end();
  }
}

async function linkStudentAccount(studentId: string, userId: string): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url || !isLocal(url)) throw new Error('MIGRATION_DATABASE_URL must be set and local.');
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query('update students set user_id = $1 where id = $2', [userId, studentId]);
  } finally {
    await db.end();
  }
}

/**
 * The students made by `seed:dev` have no codice fiscale, and no endpoint adds one yet (SEG-4):
 * invented ones are written directly, so that pagoPA notices can be addressed to them.
 */
async function giveTaxCodes(codes: [string, string][]): Promise<void> {
  await ownerQueries(
    codes.map(([studentId, taxCode]) => [
      'update students set tax_code = $1 where id = $2 and tax_code is null',
      [taxCode, studentId],
    ]),
  );
}

/** Writes what no endpoint changes yet, as the schema owner of the local database. */
async function ownerQueries(queries: [string, unknown[]][]): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url || !isLocal(url)) throw new Error('MIGRATION_DATABASE_URL must be set and local.');
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    for (const [sql, params] of queries) await db.query(sql, params);
  } finally {
    await db.end();
  }
}

export async function createDemoSchool(): Promise<DemoSchool> {
  if (!isLocal(API_URL)) throw new Error('Refusing a non-local API.');
  const output = execFileSync('pnpm', ['--filter', '@registro/api', 'seed:dev'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const schoolId = /Scuola: (\S+)/.exec(output)?.[1];
  const teacherEmail = /Docente: (\S+)/.exec(output)?.[1];
  const secretaryEmail = /Segreteria: (\S+)/.exec(output)?.[1];
  if (!schoolId || !teacherEmail || !secretaryEmail)
    throw new Error(`Unexpected seed output:\n${output}`);
  const tag = schoolId.slice(-6);
  const email = (who: string) => `${who}+${tag}@example.test`;

  const office = await signIn(secretaryEmail, schoolId);
  const [year] = await office.get<{ id: string; startsOn: string }[]>('/school-years');
  if (!year) throw new Error('No school year');
  const [cls] = await office.get<{ id: string; name: string }[]>('/classes');
  if (!cls) throw new Error('No class');
  await office.post(`/school-years/${year.id}/periods`, {
    kind: 'term',
    ordinal: 1,
    name: 'Trimestre',
    startsOn: '2026-09-14',
    endsOn: '2026-12-22',
  });
  await office.post(`/school-years/${year.id}/periods`, {
    kind: 'pentamester',
    ordinal: 2,
    name: 'Pentamestre',
    startsOn: '2027-01-07',
    endsOn: '2027-06-10',
  });

  const subjectId = async (name: string) =>
    (await office.post<{ id: string }>('/subjects', { name })).id;
  const [art] = await office.get<{ id: string }[]>('/subjects');
  if (!art) throw new Error('No subject');
  const english = await subjectId('Inglese');
  const maths = await subjectId('Matematica');
  const italian = await subjectId('Italiano');

  const member = async (who: string, displayName: string, role: string, password = true) => {
    const { userId } = await office.post<{ userId: string }>('/members', {
      email: email(who),
      displayName,
      role,
    });
    if (password) await choosePassword(userId, teacherEmail);
    return userId;
  };
  const ferri = await member('ferri', 'Prof.ssa Laura Ferri', 'teacher');
  const galli = await member('galli', 'Prof. Paolo Galli', 'teacher');
  await member('custode', 'Sig.ra Anna Custode', 'school_assistant');
  const guardianName = 'Maria Verdi';
  const guardian = await member('genitore', guardianName, 'guardian', false);
  const members = await office.get<{ userId: string; email: string; role: string }[]>('/members');
  const teacher = members.find((m) => m.email === teacherEmail)?.userId;
  if (!teacher) throw new Error('No teacher');
  // The seeded teacher also coordinates the class.
  await office.post('/members', {
    email: teacherEmail,
    displayName: 'Prof. Rossi',
    role: 'class_coordinator',
  });

  // Invented codici fiscali: pagoPA needs one to address a payment notice.
  for (const [givenName, familyName, taxCode] of [
    ['Alessio', 'Bruni', 'BRNLSS10C12D612A'],
    ['Martina', 'Conti', 'CNTMTN10C52D612B'],
    ['Luca', 'Martini', 'MRTLCU10C12D612C'],
    ['Elisa', 'Russo', 'RSSLSE10C52D612D'],
  ]) {
    const { id } = await office.post<{ id: string }>('/students', {
      givenName,
      familyName,
      birthDate: '2010-03-12',
      taxCode,
    });
    await office.post('/enrollments', {
      studentId: id,
      classGroupId: cls.id,
      startsOn: '2026-09-15',
    });
  }
  const roster = await office.get<
    { id: string; studentId: string; student: { givenName: string; familyName: string } }[]
  >(`/classes/${cls.id}/enrollments`);
  const sid = (familyName: string) => {
    const found = roster.find((e) => e.student.familyName === familyName);
    if (!found) throw new Error(`No student ${familyName}`);
    return found.studentId;
  };
  // A vocational class (istituto professionale), so its students have a PFI and a tutor.
  const course = await office.post<{ id: string }>('/courses', {
    name: 'Enogastronomia e ospitalità alberghiera',
    vocational: true,
  });
  await office.post(`/classes/${cls.id}/course`, { courseId: course.id, campusId: null });
  await giveTaxCodes([
    [sid('Verdi'), 'VRDGLI10C52D612E'],
    [sid('Gialli'), 'GLLSRA10C52D612F'],
    [sid('Neri'), 'NREMRC10C12D612G'],
  ]);
  await office.post('/guardianships', {
    studentId: sid('Verdi'),
    userId: guardian,
    relationship: 'mother',
  });

  const teaching = async (teacherId: string, subject: string) =>
    (
      await office.post<{ id: string }>('/teachings', {
        schoolYearId: year.id,
        teacherId,
        classGroupId: cls.id,
        subjectId: subject,
      })
    ).id;
  const teachings = await office.get<{ id: string; subjectId: string }[]>(
    `/teachings?classGroupId=${cls.id}`,
  );
  const artPost = teachings.find((t) => t.subjectId === art.id)?.id;
  if (!artPost) throw new Error('No teaching');
  const italianPost = await teaching(teacher, italian);
  const englishPost = await teaching(ferri, english);
  const mathsPost = await teaching(galli, maths);
  // The class teacher also teaches art in a second class, so he can move between the two.
  const { id: otherId } = await office.post<{ id: string }>('/classes', {
    schoolYearId: year.id,
    level: 5,
    section: 'A',
  });
  const other = (await office.get<{ id: string; name: string }[]>('/classes')).find(
    (c) => c.id === otherId,
  );
  if (!other) throw new Error('No second class');
  await office.post('/teachings', {
    schoolYearId: year.id,
    teacherId: teacher,
    classGroupId: other.id,
    subjectId: art.id,
  });

  const bells = ['08:10', '09:10', '10:10', '11:10', '12:10', '13:10', '14:10'];
  for (let slot = 1; slot <= 6; slot++)
    await office.post('/slot-times', {
      slot,
      startsAt: bells[slot - 1],
      endsAt: bells[slot],
      validFrom: year.startsOn,
    });
  const week = [artPost, artPost, englishPost, mathsPost, italianPost, mathsPost];
  for (let day = 1; day <= 5; day++)
    for (let slot = 1; slot <= 6; slot++)
      await office.post('/timetable-entries', {
        teachingId: day % 2 === 0 && slot === 2 ? englishPost : week[slot - 1],
        weekday: day,
        slot,
        validFrom: year.startsOn,
      });

  // Catholic religion is taught to a group, in a 7th hour: who chose the alternative activity
  // (Russo) is not in it, and Galli signs for the group only.
  const religion = await subjectId('Religione cattolica');
  const group = await office.post<{ id: string }>('/study-groups', {
    schoolYearId: year.id,
    kind: 'religion',
    name: 'Religione cattolica 4ª B',
  });
  await office.post(`/study-groups/${group.id}/members`, {
    enrollmentIds: roster.filter((e) => e.student.familyName !== 'Russo').map((e) => e.id),
  });
  const religionPost = (
    await office.post<{ id: string }>('/teachings', {
      schoolYearId: year.id,
      teacherId: galli,
      classGroupId: cls.id,
      studyGroupId: group.id,
      subjectId: religion,
      kind: 'religion',
    })
  ).id;
  await office.post('/slot-times', {
    slot: 7,
    startsAt: '14:10',
    endsAt: '15:10',
    validFrom: year.startsOn,
  });
  for (let day = 1; day <= 5; day++)
    await office.post('/timetable-entries', {
      teachingId: religionPost,
      weekday: day,
      slot: 7,
      validFrom: year.startsOn,
    });

  await office.post('/religion-choices', {
    studentId: sid('Russo'),
    schoolYearId: year.id,
    choice: 'alternative_activity',
  });
  await office.post('/exemptions', {
    studentId: sid('Conti'),
    kind: 'physical_education_practice',
    startsOn: '2026-09-15',
    endsOn: '2027-06-10',
  });
  await office.post(`/students/${sid('Verdi')}/health-notes`, {
    kind: 'life_saving_medication',
    text: 'Farmaco salvavita in segreteria, armadietto 2.',
  });

  const today = romeToday();
  const presidenza = await signIn(email('preside'), schoolId);
  // Today Ferri is away: the class teacher covers the English hour (3rd).
  await presidenza.post('/substitutions', {
    teachingId: englishPost,
    date: today,
    slot: 3,
    substituteId: teacher,
  });
  await presidenza.post('/standing-permissions', {
    studentId: sid('Bruni'),
    kind: 'early_exit',
    weekdays: [weekday(today)],
    clockTime: '12:10',
    startsOn: '2026-09-15',
    endsOn: '2027-06-10',
    reason: 'Orario dei trasporti',
  });
  await presidenza.post('/communications', {
    title: 'Circolare 37: assemblea d’istituto',
    body: 'Martedì 28 ottobre dalle 10:10 si svolge l’assemblea d’istituto in palestra. Le lezioni riprendono alle 12:10.',
    audience: { scope: 'school', roles: ['teacher', 'guardian', 'student'] },
  });

  // A template of the school (DOC-3): the teacher fills it in «Documenti», prefilled.
  await presidenza.post('/document-templates', {
    name: 'Relazione finale disciplinare',
    description: 'Una per cattedra, prima dello scrutinio finale.',
    scope: 'teaching',
    definition: {
      sections: [
        {
          key: 'quadro',
          title: 'Quadro della cattedra',
          fields: [
            { key: 'materia', label: 'Materia', type: 'text', source: 'teaching.subject' },
            { key: 'classe', label: 'Classe', type: 'text', source: 'class.name' },
            {
              key: 'argomenti',
              label: 'Argomenti svolti',
              type: 'long_text',
              source: 'teaching.topics',
            },
          ],
        },
        {
          key: 'giudizio',
          title: 'Giudizio',
          fields: [
            { key: 'profilo', label: 'Profilo della classe', type: 'long_text', required: true },
            {
              key: 'livello',
              label: 'Livello raggiunto',
              type: 'choice',
              options: ['Avanzato', 'Intermedio', 'Base'],
            },
          ],
        },
      ],
    },
  });

  // A template the office asks of every teaching post by 31 October, on paper too (DOC-4).
  await presidenza.post('/document-templates', {
    name: 'Piano di lavoro annuale',
    scope: 'teaching',
    definition: {
      sections: [
        {
          key: 'piano',
          title: 'Piano di lavoro',
          fields: [
            { key: 'classe', label: 'Classe', type: 'text', source: 'class.name' },
            { key: 'obiettivi', label: 'Obiettivi', type: 'long_text' },
          ],
        },
      ],
    },
    settings: { channel: 'both', deadline: { kind: 'yearly', month: 10, day: 31 } },
  });

  const rossi = await signIn(teacherEmail, schoolId);
  const past = schoolDaysBefore(today, 8);
  const topics = [
    'Il Partenone e l’ordine dorico',
    'Fidia e la scultura classica',
    'Il tempio greco: piante e alzati',
    'La ceramica attica',
    'Policleto e il canone',
    'Prassitele e Lisippo',
    'L’arte ellenistica',
    'Introduzione all’arte romana',
  ];
  for (const [i, date] of past.entries()) {
    await rossi.post('/lessons', {
      classGroupId: cls.id,
      subjectId: art.id,
      date,
      slot: 1,
      topic: topics[i % topics.length],
      tags: i === 2 ? ['civic_education'] : [],
    });
  }
  const scale: Record<string, string[]> = {
    Verdi: ['6+', '7-', '6', '6½'],
    Neri: ['6', '4', '6½', '5½'],
    Gialli: ['5', '5½', '5-', '4½'],
    Bruni: ['7', '7½', '8', '7'],
    Conti: ['6+', '7', '6½', '7'],
    Martini: ['8', '8½', '8', '9'],
    Russo: ['9', '9', '8½', '9½'],
  };
  for (const [familyName, written] of Object.entries(scale))
    for (const [i, w] of written.entries())
      await rossi.post('/grades', {
        studentId: sid(familyName),
        subjectId: art.id,
        date: past[7 - i * 2] ?? past[0],
        kind: i % 2 === 0 ? 'written' : 'oral',
        written: w,
        // A comment the family reads with the grade (A11Y-11: details as text, not a tooltip).
        ...(familyName === 'Verdi' && i === 1
          ? { comment: 'Esposizione chiara del fregio del Partenone' }
          : {}),
      });
  const yesterday = past[0] as string;
  await rossi.post('/attendance-events', {
    studentId: sid('Neri'),
    date: yesterday,
    kind: 'absence',
  });
  await rossi.post('/attendance-events', {
    studentId: sid('Neri'),
    date: past[3],
    kind: 'absence',
  });
  await rossi.post('/attendance-events', {
    studentId: sid('Gialli'),
    date: past[2],
    kind: 'absence',
  });
  const giuliaAbsence = await rossi.post<{ id: string }>('/attendance-events', {
    studentId: sid('Verdi'),
    date: past[1],
    kind: 'absence',
  });
  await rossi.post('/notes', {
    classGroupId: cls.id,
    kind: 'didactic',
    date: past[1],
    text: 'Ottima esposizione di gruppo sul fregio del Partenone.',
    studentIds: [sid('Russo'), sid('Bruni')],
  });
  await rossi.post('/assessments', {
    classGroupId: cls.id,
    subjectId: art.id,
    date: nextSchoolDay(today, 2),
    kind: 'written',
    description: 'Verifica sull’arte greca classica',
  });
  const galliSession = await signIn(email('galli'), schoolId);
  await galliSession.post('/assessments', {
    classGroupId: cls.id,
    subjectId: maths,
    date: nextSchoolDay(today, 2),
    kind: 'written',
    description: 'Equazioni di secondo grado',
  });
  await rossi.post('/communications', {
    title: 'Uscita didattica a Firenze',
    body: 'La classe visiterà il Museo dell’Opera del Duomo. Partenza dalla scuola alle 8:15, rientro previsto alle 13:30.',
    audience: { scope: 'class', classGroupId: cls.id, include: ['guardians', 'teachers'] },
  });
  const meetingDay = nextSchoolDay(today, 3);
  for (const time of ['12:10', '12:20', '12:30'])
    await rossi.post('/meeting-slots', {
      startsAt: `${meetingDay}T${time}:00+01:00`,
      durationMinutes: 10,
      location: 'Aula colloqui, piano terra',
    });

  // No endpoint links a student record to an account yet (docs/gaps.md): done here directly.
  const studentUser = await member('studente', 'Luca Martini', 'student', false);
  await linkStudentAccount(sid('Martini'), studentUser);
  const studentCookie = await spidSession(studentUser);
  const guardianCookie = await spidSession(guardian);
  const family = client(`better-auth.session_token=${guardianCookie}`, schoolId);
  await family.post('/justifications', {
    attendanceEventId: giuliaAbsence.id,
    reason: 'Visita medica',
  });

  return {
    schoolId,
    password: PASSWORD,
    teacherEmail,
    secretaryEmail,
    principalEmail: email('preside'),
    assistantEmail: email('custode'),
    guardianName,
    guardianCookie,
    studentCookie,
    classId: cls.id,
    className: cls.name,
    otherClassId: other.id,
    otherClassName: other.name,
    childName: 'Giulia Verdi',
  };
}

if (require.main === module) {
  createDemoSchool()
    .then((demo) => {
      writeFileSync(join(__dirname, '.demo-school.json'), JSON.stringify(demo, null, 2));
      console.log(`Scuola ${demo.schoolId}, classe ${demo.className}. Password: ${demo.password}`);
      console.log(`Docente:    ${demo.teacherEmail}`);
      console.log(`Segreteria: ${demo.secretaryEmail}`);
      console.log(`Dirigente:  ${demo.principalEmail}`);
      console.log(`Genitore (SPID simulato): ${WEB_URL}/accedi/sviluppo#${demo.guardianCookie}`);
      console.log(`Studente (SPID simulato): ${WEB_URL}/accedi/sviluppo#${demo.studentCookie}`);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
