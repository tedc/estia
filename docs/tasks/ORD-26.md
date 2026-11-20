# ORD-26 — Libri di testo per ordine: tetti di spesa e cedole librarie

- Priorità: P2
- Area: Libri di testo
- Livello: media
- Chi: —
- File: `textbookCapsCents` in `packages/db/src/schema/schools.ts`, `packages/domain/src/textbooks.ts`, i
  contratti `packages/contracts/src/textbooks.ts` (anni 1–5), il gruppo `TEXTBOOK_CAPS` di
  `apps/api/src/school-settings/criteria.ts`, la pagina `apps/web/src/app/(app)/libri/page.tsx`
- Esempio: il blocco `apps/web/src/app/(app)/segreteria/parametri/textbook-caps-block.tsx`
- Controllo: test di dominio, e2e dell'API e della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. In un omnicomprensivo i tetti della media e delle superiori
sono diversi, ma oggi l'elenco è uno solo; in primaria i libri sono gratuiti con le cedole del comune.
Dopo ORD-3.

Fatto quando:

1. **I tetti di spesa** sono per ordine e anno di corso, con i valori della scuola come predefinito.
2. **Primaria**: nessun tetto; l'elenco dei libri c'è lo stesso e la cedola libraria è un dato
   dell'alunno, stampabile per la famiglia (forma esatta da verificare, ORD-30).
3. **Infanzia**: nessun libro di testo, la voce non c'è.
4. Il contratto accetta l'ordine come campo facoltativo.
