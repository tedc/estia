# FUP-54 — Comodato: copia persa o danneggiata, criteri e stati della scuola

- Priorità: P2
- Area: Libri (TXT-3)
- Livello: media
- Chi: —
- File: `apps/api/src/textbooks/textbook-loans.service.ts`, `packages/domain/src/textbooks.ts`, `apps/api/src/school-settings/criteria.ts` (`TEXTBOOK_LOAN`), `apps/api/src/payments/payments.service.ts`
- Esempio: i criteri di graduatoria di `TEXTBOOK_LOAN`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una copia persa o danneggiata può generare un avviso di risarcimento su pagoPA, se la scuola lo sceglie (all'inizio no). Criteri aggiuntivi di graduatoria (fratelli, disabilità) sono voci scelte dalla scuola. Una voce dice se una copia danneggiata si può ancora prestare (all'inizio no). Una domanda senza anno va all'anno scelto dalla scuola, non all'ultimo.

Aperto da TXT-3 (8/11).
