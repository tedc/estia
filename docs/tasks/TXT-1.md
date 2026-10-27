# TXT-1 — Formato dei libri e tetti di spesa per formato

- Priorità: P1
- Area: Libri di testo
- Livello: difficile (migrazione, regola di legge)
- Chi: —
- File: `packages/domain/src/textbooks.ts`, `apps/api/src/textbooks/`, `apps/web/src/app/(app)/libri/page.tsx`
- Esempio: `booksCost()` in `packages/domain/src/textbooks.ts`
- Controllo: `pnpm --filter @registro/domain test`, i test di `textbooks`, poi `pnpm check`
- Fatto quando: ogni adozione ha il formato (cartaceo con contenuti digitali, misto, solo digitale)
  e il prezzo; il tetto di spesa della classe tiene conto della riduzione prevista per le versioni
  digitali e miste; il prospetto per anno di corso e indirizzo dice spesa, tetto, sforamento e se la
  delibera motivata del collegio lo copre; il prospetto si allega alla delibera

**Da verificare**: le riduzioni del tetto per formato (DM 781/2013 e note successive) e se valgono
ancora per l'anno in corso.
