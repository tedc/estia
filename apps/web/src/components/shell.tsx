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
import { AccessibilityLinksSchema, TodayResponseSchema } from '@registro/contracts';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api } from '@/lib/api';
import { navCountText, ROLE_LABELS } from '@/lib/format';
import { forgetPushOnThisDevice } from '@/lib/push-device';
import type { Capability } from '@/lib/roles';
import { clearSchoolId } from '@/lib/school';
import { type AccessibilityLinks, AccessibilityLinksNav } from './accessibility-footer';
import { BrandMark } from './brand-mark';
import { pageNameOf } from './page-name';
import { type Command, useCommands, useOpenPalette } from './palette';
import type { Session } from './session';
import { Icon } from './ui';

const METHOD = { password: 'password', spid: 'SPID', cie: 'CIE' } as const;

/** Where the sidebar becomes a drawer: the same width as in globals.css. */
const PHONE_QUERY = '(max-width: 860px)';
const FOCUSABLE = 'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])';

/** Whether the media query matches now, following it as the window changes (zoom included). */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

interface NavItem {
  href: string;
  label: string;
  count?: number | string;
  /** What the count counts, singular and plural, read after it («, 3 cose da fare»). */
  countOf?: readonly [string, string];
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
  // Below 860 px the menu is a drawer: closed, it leaves the Tab order and the screen reader.
  const phone = useMediaQuery(PHONE_QUERY);
  const menuButton = useRef<HTMLButtonElement>(null);
  const side = useRef<HTMLElement>(null);
  const [todo, setTodo] = useState<number | null>(null);
  const { can, me, school } = session;
  // The school's accessibility links, at the foot of the menu on every page (A11Y-16).
  const [accessibility, setAccessibility] = useState<AccessibilityLinks | null>(null);
  useEffect(() => {
    session
      .call('/accessibility', { schema: AccessibilityLinksSchema })
      .then(setAccessibility)
      .catch(() => setAccessibility(null));
  }, [session]);

  // The cockpit count in the sidebar: hours to sign and justifications to accept.
  useEffect(() => {
    if (!can.teacher) return;
    session
      .call('/me/today', { schema: TodayResponseSchema })
      .then((t) => setTodo(t.unsignedHours.length + t.pendingJustifications.length))
      .catch(() => setTodo(null));
  }, [can.teacher, session]);

  // Close the phone menu after moving to another page: the focus then goes to the new page's
  // heading (A11Y-2), not back to the button.
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger.
  useEffect(() => {
    setDrawer(false);
  }, [pathname]);

  // Opened, the focus goes to the first item of the menu.
  useEffect(() => {
    if (!drawer || !phone) return;
    const first =
      side.current?.querySelector<HTMLElement>('.nav-item') ??
      side.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
  }, [drawer, phone]);

  /** Esc and the scrim close the menu and give the focus back to «Apri il menu». */
  const restoreFocus = useRef(false);
  const closeDrawer = useCallback(() => {
    restoreFocus.current = true;
    setDrawer(false);
  }, []);
  // After the render that lifts `inert` from the bar: an inert button takes no focus.
  useEffect(() => {
    if (drawer || !restoreFocus.current) return;
    restoreFocus.current = false;
    menuButton.current?.focus();
  }, [drawer]);

  /** While the phone menu is open, Esc closes it and Tab stays inside. */
  function onMenuKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (!drawer || !phone) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeDrawer();
      return;
    }
    if (e.key !== 'Tab' || !side.current) return;
    const items = [...side.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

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
  const main = useRef<HTMLElement>(null);
  const pageName = useMemo(() => pageNameOf(groups, pathname), [groups, pathname]);
  useFocusAfterNavigation(main, pathname);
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

  // The drawer open on the phone is modal: the page behind leaves the Tab order meanwhile.
  const behind = phone && drawer;
  return (
    <div className="app">
      <a className="skip" href="#contenuto">
        Vai al contenuto
      </a>
      <header className="topbar" inert={behind}>
        <button
          ref={menuButton}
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
      </header>
      {behind ? (
        <button
          type="button"
          className="drawer-scrim"
          aria-label="Chiudi il menu"
          tabIndex={-1}
          onClick={closeDrawer}
        />
      ) : null}
      <aside
        ref={side}
        className="side"
        id="menu"
        aria-label="Menu del registro"
        data-open={drawer}
        inert={phone && !drawer}
        onKeyDown={onMenuKeyDown}
      >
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
                  <span className={`count${item.alert ? ' alert' : ''}`}>
                    <span aria-hidden="true">{item.count}</span>
                    <span className="sr-only">{navCountText(item.count, item.countOf)}</span>
                  </span>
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
          <AccessibilityLinksNav links={accessibility} />
          {can.presidenza && accessibility && !accessibility.statementUrl ? (
            <Link href="/segreteria/accessibilita" className="callout accent">
              Manca la dichiarazione di accessibilità: collegala
            </Link>
          ) : null}
        </div>
      </aside>
      <main ref={main} className="main" id="contenuto" tabIndex={-1} inert={behind}>
        {/* Loading, failed or not allowed, every page still says where the reader is (A11Y-2):
            hidden by globals.css as soon as the page shows an h1 of its own. */}
        <h1 className="title" data-fallback="">
          {pageName}
        </h1>
        {children}
      </main>
      {can.family && !can.staff ? (
        <FamilyTabbar session={session} pathname={pathname} inert={behind} />
      ) : null}
    </div>
  );
}

const realHeading = (main: HTMLElement | null) =>
  main?.querySelector<HTMLElement>('h1:not([data-fallback])') ?? null;

/**
 * After a change of page, the focus on the page's own h1 (or on `main` until it comes), as a
 * screen reader expects (A11Y-2). A field the new page focuses by itself keeps the focus.
 */
function useFocusAfterNavigation(main: RefObject<HTMLElement | null>, pathname: string): void {
  const first = useRef(true);
  const pending = useRef<{ before: Element | null; until: number } | null>(null);

  const settle = useCallback(() => {
    const box = main.current;
    const heading = realHeading(box);
    const wait = pending.current;
    if (!box || !wait) return;
    if (Date.now() > wait.until) {
      pending.current = null;
      return;
    }
    const active = document.activeElement;
    // The page moved the focus to one of its own fields: leave it there.
    if (active && active !== wait.before && active !== box && box.contains(active)) {
      pending.current = null;
      return;
    }
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus();
      pending.current = null;
    } else if (active !== box) {
      box.focus();
      pending.current = { before: box, until: wait.until };
    }
  }, [main]);

  useEffect(() => {
    const box = main.current;
    if (!box) return;
    const observer = new MutationObserver(settle);
    observer.observe(box, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [main, settle]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = { before: document.activeElement, until: Date.now() + 5000 };
    const frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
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
        {
          href: '/oggi',
          label: 'Oggi',
          ...(todo
            ? { count: todo, countOf: ['cosa da fare', 'cose da fare'] as const, alert: true }
            : {}),
        },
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
        { href: '/strumenti', label: 'Strumenti' },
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
          countOf: ['classe', 'classi'],
        },
        { href: '/segreteria/gruppi', label: 'Gruppi di classe' },
        { href: '/segreteria/orario', label: 'Orario e campanelle' },
        { href: '/segreteria/anno', label: 'Anno e periodi' },
        { href: '/segreteria/calendario', label: 'Calendario' },
        ...(can.presidenza
          ? [
              { href: '/segreteria/parametri', label: 'Parametri della scuola' },
              { href: '/segreteria/accessibilita', label: 'Accessibilità' },
            ]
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
        // «Orario» and «Supplenze» are of the office and the presidenza too (TOOL-3).
        ...(can.teacher ? [] : [{ href: '/strumenti', label: 'Strumenti' }]),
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
function FamilyTabbar({
  session,
  pathname,
  inert,
}: {
  session: Session;
  pathname: string;
  inert: boolean;
}) {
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
    <nav className="tabbar" aria-label="Sezioni" inert={inert}>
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
