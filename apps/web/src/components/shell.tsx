'use client';

import {
  ArchiveIcon,
  ArrowsLeftRightIcon,
  BellIcon,
  BookBookmarkIcon,
  BookOpenIcon,
  BooksIcon,
  BriefcaseIcon,
  BusIcon,
  CalendarBlankIcon,
  CalendarCheckIcon,
  CalendarDotsIcon,
  ChalkboardIcon,
  ChartBarIcon,
  ChatsCircleIcon,
  ClipboardTextIcon,
  ClockCountdownIcon,
  ClockIcon,
  ClockUserIcon,
  CoinsIcon,
  CreditCardIcon,
  DoorIcon,
  EyeIcon,
  FilesIcon,
  FolderOpenIcon,
  GraduationCapIcon,
  HandshakeIcon,
  LifebuoyIcon,
  ListNumbersIcon,
  MedalIcon,
  MegaphoneIcon,
  NewspaperIcon,
  PersonSimpleRunIcon,
  type Icon as PhosphorIcon,
  ScalesIcon,
  SealCheckIcon,
  SlidersHorizontalIcon,
  SquaresFourIcon,
  StampIcon,
  SunHorizonIcon,
  TreeStructureIcon,
  UploadSimpleIcon,
  UserGearIcon,
  UsersFourIcon,
  UsersIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { TodayResponseSchema } from '@registro/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/format';
import { forgetPushOnThisDevice } from '@/lib/push-device';
import type { Capability } from '@/lib/roles';
import { clearSchoolId } from '@/lib/school';
import { BrandMark } from './brand-mark';
import { type Command, useCommands, useOpenPalette } from './palette';
import type { Session } from './session';
import { Icon } from './ui';

const METHOD = { password: 'password', spid: 'SPID', cie: 'CIE' } as const;

interface NavItem {
  href: string;
  label: string;
  count?: number | string;
  alert?: boolean;
  /** Also current on deeper paths. */
  prefix?: boolean;
}
interface NavGroup {
  title?: string;
  items: NavItem[];
}

/** Sidebar shaped by the role of who signed in, the page on the right, ⌘K everywhere. */
export function Shell({ session, children }: { session: Session; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const openPalette = useOpenPalette();
  const [drawer, setDrawer] = useState(false);
  const [todo, setTodo] = useState<number | null>(null);
  const { can, me, school } = session;

  // The cockpit count in the sidebar: hours to sign and justifications to accept.
  useEffect(() => {
    if (!can.teacher) return;
    session
      .call('/me/today', { schema: TodayResponseSchema })
      .then((t) => setTodo(t.unsignedHours.length + t.pendingJustifications.length))
      .catch(() => setTodo(null));
  }, [can.teacher, session]);

  // Close the phone menu after moving to another page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger.
  useEffect(() => {
    setDrawer(false);
  }, [pathname]);

  const signOut = useCallback(async () => {
    // A shared tablet or a laboratory PC gets no more pushes of this person (SEC-20).
    await forgetPushOnThisDevice((endpoint) =>
      session.call('/me/push-subscriptions/remove', { method: 'POST', body: { endpoint } }),
    );
    await api('/api/auth/sign-out', { method: 'POST', body: {} }).catch(() => undefined);
    clearSchoolId();
    router.replace('/accedi');
  }, [router, session]);

  const groups = useMemo(() => navigation(session, todo), [session, todo]);
  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => router.push(href);
    const list: Command[] = groups.flatMap((g) =>
      g.items.map((i) => ({
        id: `nav-${i.href}`,
        label: i.label,
        group: g.title ?? 'Vai a',
        run: go(i.href),
      })),
    );
    for (const c of session.myClasses) {
      // «4B agenda» finds the agenda of the 4ª B: the short name as one word.
      const short = `${c.level ?? ''}${c.section}`;
      list.push(
        {
          id: `v-${c.id}`,
          label: `Voti della ${c.name}`,
          group: 'Classi',
          keywords: short,
          run: go(`/classi/${c.id}/voti`),
        },
        {
          id: `a-${c.id}`,
          label: `Agenda della ${c.name}`,
          group: 'Classi',
          keywords: `${short} compiti verifiche`,
          run: go(`/classi/${c.id}/agenda`),
        },
        {
          id: `e-${c.id}`,
          label: `Elenco di evacuazione della ${c.name}`,
          group: 'Classi',
          keywords: `${short} emergenza sicurezza stampa`,
          run: go(`/classi/${c.id}/evacuazione`),
        },
        {
          id: `s-${c.id}`,
          label: `Scrutinio della ${c.name}`,
          group: 'Classi',
          keywords: short,
          run: go(`/classi/${c.id}/scrutinio`),
        },
      );
    }
    if (can.staff)
      list.push({
        id: 'new-com',
        label: 'Nuova comunicazione',
        group: 'Azioni',
        keywords: 'circolare avviso scrivi',
        run: go('/comunicazioni/nuova'),
      });
    list.push({
      id: 'out',
      label: 'Esci dal registro',
      group: 'Azioni',
      run: () => void signOut(),
    });
    return list;
  }, [groups, session.myClasses, can.staff, router, signOut]);
  useCommands(commands);

  const current = (item: NavItem) =>
    pathname === item.href || (item.prefix && pathname.startsWith(`${item.href}/`));
  const roles = school.effectiveRoles.map((r) => ROLE_LABELS[r] ?? r).join(', ');

  return (
    <div className="app">
      <a className="skip" href="#contenuto">
        Vai al contenuto
      </a>
      <div className="topbar">
        <button
          type="button"
          className="btn ghost icon"
          aria-label="Apri il menu"
          aria-expanded={drawer}
          aria-controls="menu"
          onClick={() => setDrawer(true)}
        >
          <Icon name="menu" />
        </button>
        <span className="grow">{school.schoolName}</span>
        <button
          type="button"
          className="btn ghost icon"
          aria-label="Cerca un comando"
          onClick={openPalette}
        >
          <Icon name="search" />
        </button>
      </div>
      {drawer ? (
        <button
          type="button"
          className="drawer-scrim"
          aria-label="Chiudi il menu"
          onClick={() => setDrawer(false)}
        />
      ) : null}
      <aside className="side" id="menu" data-open={drawer}>
        <Link href={groups[0]?.items[0]?.href ?? '/'} className="brand">
          <BrandMark />
          <span>
            Estia
            <small>{school.schoolName}</small>
          </span>
        </Link>
        <button
          type="button"
          className="btn line small"
          onClick={openPalette}
          style={{ justifyContent: 'space-between' }}
        >
          <span>Cerca o fai…</span>
          <span>
            <span className="kbd">⌘</span> <span className="kbd">K</span>
          </span>
        </button>
        {groups.map((g, gi) => (
          <nav
            // biome-ignore lint/suspicious/noArrayIndexKey: groups are fixed per role.
            key={gi}
            className="nav-group"
            aria-label={g.title ?? 'Principale'}
          >
            {g.title ? <h2 className="nav-title">{g.title}</h2> : null}
            {g.items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="nav-item"
                aria-current={current(item) ? 'page' : undefined}
              >
                <span className="nav-label">
                  <NavIcon href={item.href} active={current(item) === true} />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined ? (
                  <span className={`count${item.alert ? ' alert' : ''}`}>{item.count}</span>
                ) : null}
              </Link>
            ))}
          </nav>
        ))}
        <div className="side-foot">
          <span>
            {me.user.displayName}
            <br />
            {roles}, con {METHOD[me.signInMethod]}
          </span>
          <div className="row">
            <Link href="/notifiche" className="btn ghost small">
              Notifiche
            </Link>
            {can.staff ? (
              <Link href="/sicurezza" className="btn ghost small">
                Sicurezza
              </Link>
            ) : null}
            {me.schools.length > 1 ? (
              <Link href="/" className="btn ghost small">
                Cambia scuola
              </Link>
            ) : null}
            <button type="button" className="btn ghost small" onClick={signOut}>
              Esci
            </button>
          </div>
        </div>
      </aside>
      <main className="main" id="contenuto" tabIndex={-1}>
        {children}
      </main>
      {can.family && !can.staff ? <FamilyTabbar session={session} pathname={pathname} /> : null}
    </div>
  );
}

/** The ATA profiles a school may give the day's cover sheet to (SUB-9). */
const ATA_SHEET_ROLES: readonly string[] = [
  'school_assistant',
  'dsga',
  'technical_assistant',
  'admin_assistant_students',
  'admin_assistant_staff',
  'secretary',
];

function navigation(session: Session, todo: number | null): NavGroup[] {
  const { can } = session;
  const groups: NavGroup[] = [];
  if (can.teacher) {
    groups.push({
      items: [
        { href: '/oggi', label: 'Oggi', ...(todo ? { count: todo, alert: true } : {}) },
        { href: '/agenda', label: 'Agenda' },
        { href: '/comunicazioni', label: 'Comunicazioni', prefix: true },
        { href: '/messaggi', label: 'Messaggi' },
        { href: '/colloqui', label: 'Colloqui' },
        { href: '/uscite', label: 'Uscite e viaggi' },
        { href: '/orario', label: 'Orario' },
      ],
    });
    if (session.myClasses.length > 0)
      groups.push({
        title: 'Le mie classi',
        items: session.myClasses.map((c) => ({
          href: `/classi/${c.id}`,
          label: c.name,
          prefix: true,
        })),
      });
    groups.push({
      title: 'Fine periodo',
      items: [
        { href: '/scrutini', label: 'Scrutini' },
        { href: '/recupero', label: 'Recupero e sportelli' },
      ],
    });
    groups.push({
      title: 'Lavoro del docente',
      items: [
        { href: '/organi', label: 'Organi collegiali', prefix: true },
        { href: '/pfi', label: 'PFI dei tutorati' },
        { href: '/studenti-atleti', label: 'Studenti-atleti' },
        { href: '/documenti', label: 'I miei documenti' },
        { href: '/strumenti', label: 'Strumenti collegati' },
        { href: '/prenotazioni', label: 'Prenotazioni' },
        { href: '/libri', label: 'Libri di testo' },
        { href: '/competenze', label: 'Competenze' },
        { href: '/statistiche', label: 'Statistiche' },
      ],
    });
  }
  if (can.office) {
    groups.push({
      title: can.teacher ? 'Segreteria' : undefined,
      items: [
        { href: '/segreteria', label: can.teacher ? 'Cruscotto' : 'Oggi' },
        { href: '/segreteria/studenti', label: 'Studenti', prefix: true },
        { href: '/segreteria/persone', label: 'Personale e famiglie' },
        { href: '/segreteria/importa', label: 'Importa ed esporta' },
        {
          href: '/segreteria/classi',
          label: 'Classi e cattedre',
          count: session.directory?.classes.length,
        },
        { href: '/segreteria/gruppi', label: 'Gruppi di classe' },
        { href: '/segreteria/orario', label: 'Orario e campanelle' },
        { href: '/segreteria/anno', label: 'Anno e periodi' },
        { href: '/segreteria/calendario', label: 'Calendario' },
        ...(can.presidenza
          ? [{ href: '/segreteria/parametri', label: 'Parametri della scuola' }]
          : []),
        // The office marks «firmato sul foglio» there (SUB-7); can.office is register.admin.
        { href: '/segreteria/supplenze', label: 'Supplenze' },
        ...(can.teacher ? [] : [{ href: '/comunicazioni', label: 'Comunicazioni', prefix: true }]),
        { href: '/segreteria/colloqui', label: 'Colloqui generali' },
        { href: '/segreteria/moduli', label: 'Moduli e consensi' },
        ...(can.teacher ? [] : [{ href: '/scrutini', label: 'Scrutini' }]),
        ...(can.teacher ? [] : [{ href: '/recupero', label: 'Recupero e sportelli' }]),
        ...(can.teacher ? [] : [{ href: '/organi', label: 'Organi collegiali', prefix: true }]),
        ...(can.teacher || !can.presidenza ? [] : [{ href: '/messaggi', label: 'Messaggi' }]),
        ...(can.teacher ? [] : [{ href: '/pfi', label: 'PFI e tutor' }]),
        ...(can.teacher ? [] : [{ href: '/studenti-atleti', label: 'Studenti-atleti' }]),
        ...(can.teacher ? [] : [{ href: '/documenti', label: 'Documenti dei docenti' }]),
        ...(can.teacher ? [] : [{ href: '/uscite', label: 'Uscite e viaggi' }]),
        ...(can.teacher
          ? []
          : [
              { href: '/statistiche', label: 'Statistiche' },
              { href: '/prenotazioni', label: 'Prenotazioni' },
              { href: '/libri', label: 'Libri di testo' },
              { href: '/competenze', label: 'Competenze' },
            ]),
        { href: '/libri/comodato', label: 'Libri in comodato' },
      ],
    });
  }
  // Administration follows the capabilities: the DSGA or an assistant sees only their part.
  const any = (...c: Capability[]) => c.some((x) => can.has(x));
  const admin: NavItem[] = [
    ...(any('circulars.draft', 'circulars.sign')
      ? [{ href: '/segreteria/circolari', label: 'Circolari' }]
      : []),
    ...(any('protocol.register', 'protocol.cancel')
      ? [{ href: '/segreteria/protocollo', label: 'Protocollo' }]
      : []),
    ...(any('albo.publish', 'albo.cancel')
      ? [
          { href: '/segreteria/albo', label: 'Albo online' },
          { href: '/segreteria/trasparenza', label: 'Amministrazione trasparente' },
        ]
      : []),
    ...(any('payments.manage') ? [{ href: '/segreteria/pagamenti', label: 'Pagamenti' }] : []),
    ...(any('staff.admin')
      ? [{ href: '/segreteria/personale/ore-eccedenti', label: 'Ore eccedenti' }]
      : []),
    ...(any('compensation.manage')
      ? [{ href: '/segreteria/mof', label: 'Fondo d’istituto (MOF)' }]
      : []),
    ...(any('appointments.issue', 'compensation.manage')
      ? [{ href: '/segreteria/nomine', label: 'Nomine' }]
      : []),
    ...(any('staff.admin')
      ? [{ href: '/segreteria/convocazioni', label: 'Graduatorie e convocazioni' }]
      : []),
    ...(any('staff.admin') ? [{ href: '/segreteria/mad', label: 'Messe a disposizione' }] : []),
    ...(any('audit.read')
      ? [{ href: '/segreteria/registro-azioni', label: 'Registro delle azioni' }]
      : []),
  ];
  if (admin.length > 0) groups.push({ title: 'Amministrazione', items: admin });
  if (can.member) {
    const decides =
      can.has('staff_requests.decide_teachers') ||
      can.has('staff_requests.decide_ata') ||
      can.roles.includes('vice_principal');
    groups.push({
      title: 'Personale',
      items: [
        ...(can.teacher || can.office
          ? []
          : [{ href: '/comunicazioni', label: 'Comunicazioni', prefix: true }]),
        { href: '/personale', label: 'Sportello del personale' },
        // The day's cover sheet (SUB-9): the API says whether the school gives it to this profile.
        ...(can.roles.some((r) => ATA_SHEET_ROLES.includes(r))
          ? [{ href: '/supplenze-oggi', label: 'Supplenze di oggi' }]
          : []),
        ...(can.teacher
          ? [{ href: '/personale/desiderata', label: 'Desiderata per l’orario' }]
          : []),
        { href: '/organigramma', label: 'Organigramma' },
        ...(decides
          ? [{ href: '/segreteria/personale', label: 'Ferie e permessi da decidere' }]
          : []),
        ...(can.has('staff.admin')
          ? [{ href: '/segreteria/presenze', label: 'Presenze del personale' }]
          : []),
      ],
    });
  }
  if (can.family && !can.staff) {
    groups.push({
      items: [{ href: '/comunicazioni', label: 'Comunicazioni', prefix: true }],
    });
    for (const s of session.myStudents) {
      const base = `/famiglia/${s.id}`;
      groups.push({
        title: s.relation === 'self' ? 'Il mio registro' : s.givenName,
        items: [
          { href: base, label: 'Oggi' },
          { href: `${base}/andamento`, label: s.relation === 'self' ? 'Voti' : 'Andamento' },
          { href: `${base}/assenze`, label: 'Assenze' },
          { href: `${base}/agenda`, label: 'Agenda e compiti' },
          { href: `${base}/orario`, label: 'Orario' },
          ...(s.relation === 'guardian' ? [{ href: `${base}/colloqui`, label: 'Colloqui' }] : []),
          // The API narrows what each one reads: the guardians every plan, the student their PFI
          // and, of age, every plan of theirs (PLAN-5).
          ...(s.relation === 'guardian' || s.relation === 'self'
            ? [
                {
                  href: `${base}/piano`,
                  label:
                    s.relation === 'guardian'
                      ? 'PEI, PDP e PFI'
                      : s.isAdult
                        ? 'I miei piani'
                        : 'Il mio PFI',
                },
              ]
            : []),
          ...(s.relation === 'guardian' ? [{ href: `${base}/pagamenti`, label: 'Pagamenti' }] : []),
          { href: `${base}/pagelle`, label: 'Pagelle' },
          { href: `${base}/corsi`, label: 'Corsi e sportelli' },
          { href: `${base}/libri`, label: 'Libri di testo' },
          { href: `${base}/comodato`, label: 'Libri in comodato' },
          ...(s.relation === 'guardian'
            ? [{ href: `${base}/deleghe`, label: 'Deleghe al ritiro' }]
            : []),
          ...(s.relation === 'guardian' || s.isAdult
            ? [{ href: `${base}/permessi`, label: 'Permessi e uscite' }]
            : []),
          ...(s.relation === 'guardian' ? [{ href: `${base}/messaggi`, label: 'Messaggi' }] : []),
          ...(s.relation === 'self' && s.isAdult
            ? [{ href: `${base}/genitori`, label: 'Cosa vedono i genitori' }]
            : []),
        ],
      });
    }
  }
  return groups;
}

/** On the phone the family area has the five things they open most, at the thumb. */
function FamilyTabbar({ session, pathname }: { session: Session; pathname: string }) {
  const match = /^\/famiglia\/([^/]+)/.exec(pathname);
  const sid = match?.[1] ?? session.myStudents[0]?.id;
  if (!sid) return null;
  const base = `/famiglia/${sid}`;
  const items = [
    { href: base, label: 'Oggi' },
    { href: `${base}/andamento`, label: 'Andamento' },
    { href: `${base}/agenda`, label: 'Agenda' },
    { href: `${base}/assenze`, label: 'Assenze' },
    { href: '/comunicazioni', label: 'Avvisi' },
  ];
  return (
    <nav className="tabbar" aria-label="Sezioni">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={pathname === i.href ? 'page' : undefined}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

/** One icon per area of the sidebar, by the start of its path; the label still carries the meaning. */
const NAV_ICONS: [prefix: string, icon: PhosphorIcon][] = [
  ['/oggi', SunHorizonIcon],
  ['/agenda', CalendarDotsIcon],
  ['/comunicazioni', MegaphoneIcon],
  ['/messaggi', ChatsCircleIcon],
  ['/colloqui', UsersIcon],
  ['/uscite', BusIcon],
  ['/orario', ClockIcon],
  ['/classi/', ChalkboardIcon],
  ['/scrutini', ClipboardTextIcon],
  ['/recupero', LifebuoyIcon],
  ['/organigramma', UsersFourIcon],
  ['/organi', ScalesIcon],
  ['/pfi', GraduationCapIcon],
  ['/studenti-atleti', PersonSimpleRunIcon],
  ['/documenti', FolderOpenIcon],
  ['/prenotazioni', DoorIcon],
  ['/libri/comodato', BooksIcon],
  ['/libri', BookOpenIcon],
  ['/competenze', MedalIcon],
  ['/statistiche', ChartBarIcon],
  ['/personale/desiderata', CalendarCheckIcon],
  ['/personale', BriefcaseIcon],
  ['/notifiche', BellIcon],
  ['/famiglia', UsersThreeIcon],
  ['/segreteria/studenti', GraduationCapIcon],
  ['/segreteria/persone', UserGearIcon],
  ['/segreteria/importa', UploadSimpleIcon],
  ['/segreteria/classi', ChalkboardIcon],
  ['/segreteria/gruppi', TreeStructureIcon],
  ['/segreteria/orario', ClockIcon],
  ['/segreteria/anno', CalendarBlankIcon],
  ['/segreteria/calendario', CalendarDotsIcon],
  ['/segreteria/parametri', SlidersHorizontalIcon],
  ['/segreteria/supplenze', ArrowsLeftRightIcon],
  ['/segreteria/personale/ore-eccedenti', ClockCountdownIcon],
  ['/segreteria/personale', BriefcaseIcon],
  ['/segreteria/presenze', ClockUserIcon],
  ['/segreteria/circolari', NewspaperIcon],
  ['/segreteria/protocollo', StampIcon],
  ['/segreteria/albo', ArchiveIcon],
  ['/segreteria/colloqui', UsersThreeIcon],
  ['/segreteria/moduli', SealCheckIcon],
  ['/segreteria/trasparenza', EyeIcon],
  ['/segreteria/pagamenti', CreditCardIcon],
  ['/segreteria/mof', CoinsIcon],
  ['/segreteria/nomine', SealCheckIcon],
  ['/segreteria/convocazioni', ListNumbersIcon],
  ['/segreteria/mad', HandshakeIcon],
  ['/segreteria', SquaresFourIcon],
];

function NavIcon({ href, active }: { href: string; active: boolean }) {
  const match = NAV_ICONS.find(([prefix]) => href === prefix || href.startsWith(prefix));
  const Glyph = match?.[1] ?? (href.includes('/registro') ? BookBookmarkIcon : FilesIcon);
  return <Glyph size={17} weight={active ? 'duotone' : 'regular'} aria-hidden="true" />;
}
