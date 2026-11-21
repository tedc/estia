# apps/web (L2)

Next.js 16 (App Router), PWA. Tutte le pagine sono componenti client che chiamano l'API dal
browser con il cookie di sessione. Leggi questo file, poi solo i file della schermata che tocchi.

## Regole

- **Solo API**: si legge e si scrive con `call()` validando con gli schemi di
  `@registro/contracts`. Mai import da `db` o `domain` (`pnpm layers` lo blocca). Niente regole
  nella web (medie, limiti, permessi): se un dato manca, è una voce in `docs/gaps.md`.
- I ruoli decidono solo cosa **mostrare** (`can` in `src/lib/roles.ts`); l'API decide cosa si
  può fare e risponde con un messaggio in italiano, che `toast.run` mostra così com'è.
- Gli atti non si cancellano: si annullano con un motivo (`CancelDialog`).
- WCAG 2.1 AA: tabelle con `<th scope>`, etichette su ogni campo, gruppi di pulsanti in
  `<fieldset>` con `<legend>`, focus visibile, niente informazione solo nel colore.
- Controlli dei form da `src/components/fields.tsx` (`SelectField`, `DateField`, `TimeField`,
  `Checkbox`, da `packages/ui`, comuni con gli strumenti): mai `<select>`,
  `<input type="date">`/`"time"` o checkbox nativi. Hanno l'etichetta dentro (`label`) e mandano una stringa con `name`, quindi `FormData` funziona come prima.
  Negli e2e: `pick(scope, etichetta, valore)`, `fillDate`, `fillTime` di `e2e/fixtures.ts`; una
  `Checkbox` si spunta con `.check({ force: true })` (l'input vero è nascosto sotto il disegno).
- Testi in italiano semplice; ogni stato vuoto o errore dice cosa fare.
- Titoli di pagina (`.title`, 26 px, Titillium Web bold); prima la densità d'informazione. L'h1 dà
  il nome alla scheda del browser (`TitleFromHeading`: «‹h1› · ‹classe o studente› | Estia», con
  `docTitle` di `PageHead` se il titolo non è testo semplice); in caricamento, errore o senza
  permesso la cornice mostra l'h1 della voce del menu finché la pagina non ha il suo (`PageState`
  per farlo nella pagina). Caricamenti
  con `Loading` (skeleton), mai un testo «Carico…» a mano; icone da `@phosphor-icons/react` (nomi
  con `Icon` in fondo, per esempio `CalendarDotsIcon`).
- Riferimento visivo di ogni schermata: `docs/design/mockup/` (elenco nel README).
- Prima di usare un'API di Next leggi `node_modules/next/dist/docs/`. Evita `useSearchParams`
  (vuole un `Suspense`): leggi `window.location.search` in un effetto.

## Struttura

| Percorso                                                                        | Che cosa                                                                                                                                                                               |
|---------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `src/app/(app)/layout.tsx`                                                      | sessione, barra laterale per ruolo, palette ⌘K                                                                                                                                         |
| `src/app/(app)/oggi`                                                            | cruscotto del docente                                                                                                                                                                  |
| `src/app/(app)/classi/[id]/*`                                                   | registro di classe, una cartella per scheda                                                                                                                                            |
| `src/app/(app)/studenti/[id]`                                                   | scheda dello studente (personale); `piano` = PEI e PDP                                                                                                                                 |
| `src/app/(app)/comunicazioni`                                                   | elenco, `[id]` con presa visione, `nuova`                                                                                                                                              |
| `src/app/(app)/agenda` (e `colloqui`, …)                                        | viste del docente su tutte le sue classi                                                                                                                                               |
| `src/app/(app)/segreteria/*`                                                    | area della segreteria, con circolari, moduli, protocollo, albo, trasparenza, pagamenti, calendario, parametri, gruppi, importa                                                         |
| `src/app/(app)/organi`, `organi/sedute/[id]`                                    | organi collegiali; la seduta con presenze, verbale e delibere                                                                                                                          |
| `src/app/(app)/personale`                                                       | sportello del personale (le mie domande, `desiderata` per l'orario); si decide in `/segreteria/personale`                                                                              |
| `src/app/(app)/supplenze-oggi`                                                  | supplenze del giorno per i collaboratori scolastici (SUB-9), prima il telefono, con «vigilo io» e stampa                                                                               |
| `src/app/(app)/messaggi`, `uscite`, `recupero`, `pfi`, `documenti`              | messaggi, uscite e viaggi, recupero, PFI, documenti del docente                                                                                                                        |
| `src/app/(app)/studenti-atleti`                                                 | studenti-atleti con tutor e PFP (riconoscimento della presidenza)                                                                                                                      |
| `src/app/(app)/statistiche`, `prenotazioni`, `libri`, `competenze`, `notifiche` | statistiche, aule, libri di testo, certificazione, preferenze                                                                                                                          |
| `src/app/(app)/famiglia/[sid]/*`                                                | area di genitori e studenti, prima il telefono                                                                                                                                         |
| `src/app/(app)/collega`, `strumenti`                                            | consenso OAuth a uno strumento della scuola; gli strumenti della scuola da `GET /tools` (TOOL-3), poi i voti proposti da confermare (PRV-2)                                            |
| `src/app/scuole/[codice]/albo`, `trasparenza`, `libri`, `mad`, `supplenze`      | pagine pubbliche, senza accesso; `mad` = messe a disposizione, con la conferma dal link dell’email; `supplenze` = foglio del giorno della portineria, dal link con il codice dopo `#`  |
| `src/app/scuole/[codice]/accessibilita`, `src/app/accessibilita`                | dichiarazione e segnalazioni di accessibilità (A11Y-16); il piede con i tre collegamenti è `src/components/accessibility-footer.tsx`, in ogni pagina pubblica, su `/accedi` e nel menu |
| `src/app/(app)/segreteria/accessibilita`                                        | la presidenza imposta la dichiarazione e risponde alle segnalazioni entro 30 giorni                                                                                                    |
| `src/app/accedi`                                                                | accesso; `sviluppo` = SPID simulato, solo in `next dev`                                                                                                                                |
| `src/app/scegli-password`                                                       | scelta della password dal link dell’invito (`?token=`)                                                                                                                                 |
| `e2e/`                                                                          | Playwright, scuola di prova (`demo-school.ts`), un file per area                                                                                                                       |

## Come si chiama l'API

```tsx
const { call, can, me, directory, download, subjectName, personName, className } = useSession();
// can.office, can.teacher, …; can.has('protocol.cancel'): le capacità di GET /me/permissions
const toast = useToast();
const { data, error, reload } = useLoad(
  () => call(`/classes/${id}/agenda`, { schema: AgendaSchema }),
  [call, id],
);
const ok = await toast.run(() => call('/assessments', { method: 'POST', body }), 'Fatto');
if (ok) void reload();
```

`directory` (solo personale) ha classi, materie, persone e cattedre della scuola, caricate una
volta; dopo una modifica di questi elenchi chiama `reload()` della sessione.

## Componenti da riusare

| File                                      | Componenti                                                                                                               |
|-------------------------------------------|--------------------------------------------------------------------------------------------------------------------------|
| `src/components/ui.tsx`                   | `PageHead`, `PageState`, `Block`, `Empty`, `ErrorNote`, `Dialog` (da `packages/ui`), …                                   |
| `src/components/fields.tsx`               | `SelectField`, `DateField`, `TimeField`, `Checkbox` (da `packages/ui`)                                                   |
| `src/components/register/*`               | ore del giorno, appello, annotazioni, `NoteDialog`, `CancelDialog`                                                       |
| `src/components/agenda-week.tsx`          | settimana con verifiche e compiti                                                                                        |
| `src/components/timetable-grid.tsx`       | orario settimanale come tabella                                                                                          |
| `src/components/student-grades.tsx`       | voti per materia con media e andamento                                                                                   |
| `src/components/plan-view.tsx`            | PEI, PDP, PFI e PFP con versioni, misure, approvazione e firma                                                           |
| `src/components/family.tsx`               | dati della famiglia, `JustifyForm`                                                                                       |
| `src/components/palette.tsx`              | `useCommands(comandi, parser)`: comandi della pagina in ⌘K                                                               |
| `src/components/coming-soon.tsx`          | pagina in attesa della sua API                                                                                           |
| `src/components/audience.tsx`             | destinatari di comunicazioni e circolari (`AudienceFields`)                                                              |
| `src/components/attachments.ts`           | allegati: carica, elenca, scarica il documento di un atto                                                                |
| `src/components/conversation.tsx`         | elenco e conversazione dei messaggi                                                                                      |
| `src/components/report-card.tsx`          | pagella stampabile                                                                                                       |
| `src/components/print-sheet.tsx`          | fogli stampabili A4 dei flussi ibridi: `PrintSheet`, `PrintPage`, `printSheet()`                                         |
| `src/components/collegial-signatures.tsx` | firme di verbali e tabellone, nel registro o su carta (HYB-7): `CollegialSignaturesPanel`, `PrintPortal`, `usePrintOnly` |
| `src/components/scrutiny-outcomes.tsx`    | esiti, carenze, recupero e verbale dello scrutinio                                                                       |
| `src/components/use-year.ts`              | `useCurrentYear()`: l'anno scolastico in corso                                                                           |
| `src/components/public-link.tsx`          | collegamento alla pagina pubblica (albo, trasparenza, libri)                                                             |
| `src/components/book-list.tsx`            | libri adottati di una classe con prezzo e versione digitale                                                              |
| `src/lib/format.ts`                       | date e numeri all'italiana, etichette dei valori enumerati                                                               |

## Stile

Solo le variabili e le classi di `src/app/globals.css`, `src/app/screens.css` e dei fogli di
`packages/ui` (`controls.css`, `blocks.css`; `docs/ui-design.md`): `.btn` (`accent`,
`line`, `ghost`, `small`, `danger`), `.tag` (`red`, `amber`, `green`, `accent`, `ink`), `.table`,
`.cell` (voto scritto nella cella), `.todo-list`/`.todo`, `.callout`, `.card`, `.cols`/`.wide`,
`.form`/`.form-row`/`.field`, `.label`, `.num`, `.steps` (iter di un atto), `.doc` (testo di un atto). Rosso = insufficiente o assente, ambra = ritardo o
da fare, verde = presente o firmato, blu = azione. Tema scuro automatico.

## Ricetta: aggiungere una schermata

1. Trova l'endpoint in `apps/api/src/<area>/*.controller.ts` e lo schema in `packages/contracts`.
2. Copia la schermata più simile (tabella che si scrive: `classi/[id]/voti`; elenco con azione:
   `colloqui`; telefono: `famiglia/[sid]/agenda`) in `src/app/(app)/<percorso>/page.tsx`.
3. Carica con `useLoad`, scrivi con `toast.run`, annulla con `CancelDialog`; stati vuoti con
   `Empty` che dice cosa fare.
4. Aggiungi la voce in `navigation()` di `src/components/shell.tsx` per i ruoli giusti.
5. Se è un flusso importante, un test in `e2e/` con `expectAccessible(page)`.
6. `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test &&
   pnpm layers`, poi prova la pagina (`docs/development.md` › Webapp con dati di prova).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
