# COM-5 — Circolare: firma digitale del PDF e protocollo

- Priorità: P1
- Area: Comunicazioni e circolari
- Livello: difficile
- Chi: —
- File: `apps/api/src/communications/circulars.service.ts`, `apps/api/src/protocol/register.ts`
- Esempio: il protocollo automatico in `apps/api/src/staff-requests/staff-requests.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: un test e2e prova che la firma del DS registra la circolare a protocollo in uscita;
  la firma digitale del PDF ha una decisione in `docs/decisions.md`
