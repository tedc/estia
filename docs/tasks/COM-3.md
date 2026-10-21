# COM-3 — Personale ATA assegnato a un plesso

- Priorità: P1
- Area: Comunicazioni e circolari
- Livello: difficile
- Chi: —
- File: `apps/api/src/communications/audience.ts`, `packages/db/src/schema/staff.ts`
- Esempio: i destinatari per plesso in `apps/api/src/communications/audience.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: un test e2e prova che una circolare di plesso raggiunge i collaboratori scolastici di
  quel plesso e non quelli di un altro
