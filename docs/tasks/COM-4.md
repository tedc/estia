# COM-4 — Circolare di plesso letta in classe

- Priorità: P1
- Area: Comunicazioni e circolari
- Livello: difficile
- Chi: —
- File: `apps/api/src/class-events/class-events.service.ts`
- Esempio: la comunicazione letta in classe in `apps/api/src/class-events/class-events.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/class-events`, poi `pnpm check`
- Fatto quando: un test e2e prova che una circolare di plesso si legge in una classe di quel plesso e
  si rifiuta in una classe di un altro
