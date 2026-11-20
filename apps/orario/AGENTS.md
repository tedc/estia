# apps/orario (L2): lo strumento «Orario»

Il generatore dell'orario, un sito statico che funziona da solo e si collega al registro (scheda
TOOL-1, da fare). Oggi è il **modello** degli strumenti (TOOL-0): `apps/verifica` e
`apps/supplenze` sono fatti allo stesso modo. Regole comuni: `packages/tool-kit/AGENTS.md`.

| Percorso                    | Che cosa                                                                     |
|-----------------------------|------------------------------------------------------------------------------|
| `src/tool.ts`               | nome, permessi (`TOOL_SCOPES.timetable`), configurazione, formato del file   |
| `src/app/layout.tsx`        | fogli in ordine (tema neutro, controlli, blocchi, cornice, `theme.css`)      |
| `src/app/workspace.tsx`     | il lavoro dello strumento dentro `ToolWorkspace`                             |
| `src/app/aiuto`, `privacy`  | pagine d'aiuto e di privacy                                                  |
| `src/app/collegato`         | il ritorno dal registro (indirizzo da registrare: `https://…/collegato/`)    |
| `src/app/theme.css`         | l'aspetto dello strumento (variabili del tema)                               |
| `e2e/`                      | collegamento e scollegamento con un registro di sviluppo (Playwright)         |

## Comandi

```sh
pnpm --filter @registro/orario dev        # http://localhost:3012
pnpm --filter @registro/orario build      # sito statico in out/
pnpm --filter @registro/orario start      # serve out/ come GitHub Pages
pnpm --filter @registro/orario test
pnpm --filter @registro/orario e2e        # serve il database di sviluppo (docs/development.md)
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
- Interfaccia in italiano, codice in inglese, WCAG 2.1 AA (axe negli e2e).
