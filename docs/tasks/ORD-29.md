# ORD-29 — Istituto comprensivo: un registro, più ordini

- Priorità: P1
- Area: Struttura › Istituti comprensivi
- Livello: media
- Chi: —
- File: la classe e i plessi in `packages/db/src/schema/structure.ts`, le cattedre, il collegio in
  `packages/domain/src/bodies.ts`, le statistiche in `apps/api/src/statistics/`, la barra
  `apps/web/src/components/class-switcher.tsx`, la presidenza in `apps/web/src/app/(app)/segreteria/page.tsx`
- Esempio: le regole di pubblicazione per plesso (`CAMPUS_PUBLISH_RULES` in `packages/domain/src/vocabulary.ts`)
- Controllo: e2e dell'API e della webapp con una scuola di tre ordini, con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola, compresi gli istituti comprensivi e omnicomprensivi:
un dirigente, un collegio, un consiglio d'istituto, più ordini e più plessi. Dopo ORD-2 e ORD-3.

Fatto quando:

1. **Filtro per ordine** dove si elencano classi, studenti, docenti, statistiche e circolari; il filtro
   per plesso resta.
2. **Docenti su più ordini** (per esempio strumento musicale o potenziamento): una persona sola con
   cattedre in ordini diversi, e in «Oggi» ogni lezione con le regole del suo ordine.
3. **Collegio per sezioni di ordine**: una seduta del collegio può riguardare un solo ordine, con le
   presenze di quell'ordine.
4. **Circolari e comunicazioni** si possono mandare a un ordine.
5. Una scuola con un ordine solo **non vede** nessuna di queste scelte.
