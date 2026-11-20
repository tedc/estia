# apps/orario (L2): lo strumento «Orario»

Il generatore dell'orario (TOOL-1), un sito statico che funziona da solo e si collega al registro.
È anche il **modello** degli strumenti (TOOL-0): `apps/verifica` e `apps/supplenze` sono fatti
allo stesso modo. Regole comuni: `packages/tool-kit/AGENTS.md`.

Il motore è quello del registro (`packages/domain`): `timetable-solver.ts` genera,
`timetable-drafts.ts` controlla e scambia le ore (`swapHours`), `timetable-workbook.ts` è il lavoro
dello strumento (dati con i nomi, fogli CSV, griglie, giro con il registro). L'app disegna e
chiama: nessuna regola qui.

| Percorso                     | Che cosa                                                                                               |
|------------------------------|--------------------------------------------------------------------------------------------------------|
| `src/tool.ts`                | nome, permessi (`TOOL_SCOPES.timetable`), configurazione, formato del file                             |
| `src/work-file.ts`           | lo schema del file (versione 2) e la migrazione dalla versione 1                                       |
| `src/sample.ts`              | la scuola inventata di «Carica un esempio» (test: genera senza violazioni)                             |
| `src/solver.worker.ts`       | il generatore in un worker; `src/lib/run-solver.ts` lo avvia e lo ferma                                |
| `src/lib/timetable-state.ts` | input del generatore e orario ricontrollato, dal lavoro                                                |
| `src/lib/register-names.ts`  | i nomi dei docenti del registro restano nella pagina, mai nei file                                     |
| `src/components/`            | dati e vincoli, genera, orario (scambia, blocca, stampa), fogli, registro                              |
| `src/app/layout.tsx`         | fogli in ordine (tema neutro, controlli, blocchi, cornice, `theme.css`)                                |
| `src/app/workspace.tsx`      | il lavoro dello strumento dentro `ToolWorkspace`                                                       |
| `src/app/aiuto`, `privacy`   | pagine d'aiuto e di privacy                                                                            |
| `src/app/collegato`          | il ritorno dal registro (indirizzo da registrare: `https://…/collegato/`)                              |
| `src/app/theme.css`          | l'aspetto dello strumento (variabili del tema)                                                         |
| `e2e/connect.e2e.ts`         | collegamento, dati dal registro, scollegamento (registro di sviluppo)                                  |
| `e2e/generator.alone.ts`     | da solo: esempio, genera, scambia (da tastiera), blocca, fogli fuori e dentro, file (axe a ogni passo) |

## Comandi

```sh
pnpm --filter @registro/orario dev        # http://localhost:3012
pnpm --filter @registro/orario build      # sito statico in out/
pnpm --filter @registro/orario start      # serve out/ come GitHub Pages
pnpm --filter @registro/orario test
pnpm --filter @registro/orario e2e        # serve il database di sviluppo (docs/development.md)
pnpm --filter @registro/orario e2e:alone  # da solo, sito statico su :3230 (E2E_ALONE_PORT)
```

## Pubblicare

`next build` scrive `out/`: si pubblica così com'è (GitHub Pages, uno spazio web qualsiasi).
Le impostazioni si danno alla build (`.env.example`); con GitHub Pages di un progetto,
`NEXT_PUBLIC_BASE_PATH=/<nome-del-repository>`. Per collegarlo al registro la presidenza
registra lo strumento («Orario») con l'indirizzo di ritorno `https://<sito>/collegato/` e mette
il `client_id` avuto in `NEXT_PUBLIC_REGISTER_CLIENT_ID`.

## Regole

- Le regole dell'orario stanno in `packages/domain` (le stesse del registro), mai qui.
- Niente scelte della scuola fisse: vincoli e priorità sono dati del lavoro o del registro.
- Ogni risultato si stampa (foglio leggibile) per chi lavora su carta.
- Con il registro si collega la segreteria (`register.admin`), non il docente: i permessi
  dell'orario sono dell'ufficio (`SCOPE_CAPABILITY` in `packages/domain/src/client-access.ts`).
  L'orario va al registro come bozza (`POST /client/timetable/drafts`): lo pubblica la presidenza.
- Si importa da `@registro/domain/src/<file>` (mai l'indice: porta `node:crypto` nel browser).
- Interfaccia in italiano, codice in inglese, WCAG 2.1 AA (axe negli e2e).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
