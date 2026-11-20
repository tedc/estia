# apps/supplenze (L2): lo strumento «Supplenze»

Il cruscotto delle supplenze del giorno (TOOL-2), un sito statico che funziona da solo e si collega
al registro. Aspetto e gesti presi da `teachers-table` come riferimento visivo (giorno con le
frecce, assenti come «chip», una riga per ora, clic sul nome e «Sì», fogli da stampare): non si
copia codice, **mai dati**.

Struttura, comandi e pubblicazione come il modello: `apps/orario/AGENTS.md` (porta di sviluppo
3011, permessi `TOOL_SCOPES.substitutions`, ritorno `https://<sito>/collegato/`). Regole comuni:
`packages/tool-kit/AGENTS.md`.

## Dove sta cosa

| File                          | Che cosa                                                                                  |
|-------------------------------|-------------------------------------------------------------------------------------------|
| `src/tool.ts`                 | definizione, file del lavoro (versione 2, la 1 si apre migrata)                           |
| `src/school.ts`               | orario da CSV (`TIMETABLE_COLUMNS` + `sostegno`, `aula`), file JSON della scuola          |
| `src/day.ts`                  | il giorno con `coverDay()`, testo da copiare, foglio firme e dei collaboratori            |
| `src/work.ts`                 | importazioni, dati di esempio, assenze, classi fuori, scelte                              |
| `src/sample.ts`               | la scuola inventata dei dati di esempio                                                   |
| `src/app/dashboard.tsx`       | il cruscotto del giorno                                                                   |
| `src/app/setup.tsx`           | prima pagina, dati e criteri della scuola                                                 |
| `src/app/sheets.tsx`          | fogli da stampare                                                                         |
| `src/app/register-cover.ts`   | `GET /client/cover` quando è collegata («Dal registro»)                                   |
| `e2e/alone.e2e.ts`            | e2e da sola sul sito statico (`pnpm build`, poi `pnpm e2e`, porta 3221)                   |
| `e2e/connected.e2e.ts`        | e2e collegata (`pnpm e2e:register`, serve il database di sviluppo)                        |

## Regole

- Le regole delle supplenze stanno in `packages/domain` (`cover.ts`, `cover-day.ts`), mai qui;
  criteri, tipi di ore a disposizione e mosse delle classi sono della scuola. Dal dominio si
  importano i file per percorso (`@registro/domain/src/cover-day`), mai l'indice (`node:crypto`).
- Mai i motivi delle assenze; il foglio dei collaboratori non ha nemmeno i nomi degli assenti.
- Collegata, legge il cruscotto del registro e non nomina: la nomina la fa una persona nel registro.
- Il foglio del giorno e il foglio firme si stampano per chi lavora su carta.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
