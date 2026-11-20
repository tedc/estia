# SEC-15 — Trigger di annullamento su `textbook_cap_motivations`

- Priorità: P2
- Area: Database › Atti in sola aggiunta
- Livello: facile
- Chi: —
- File: i permessi della tabella `packages/db/drizzle/0218_textbook_formats_rls.sql` (righe 4-6), il servizio
  `apps/api/src/textbooks/textbooks.service.ts` (righe 497-520), i test `packages/db/src/rls.test.ts`
- Esempio: i trigger già presenti in `packages/db/drizzle/0068_textbooks_rls.sql` (righe 6-7) e
  `packages/db/drizzle/0222_textbook_loans_rls.sql` (righe 16-17)
- Controllo: test in `rls.test.ts` (togliere l'annullamento è rifiutato) e un test generico dello schema,
  poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B6). È l'unica
tabella con le colonne di annullamento e il permesso di aggiornarle senza il trigger
`guard_cancellation`. Provato in una transazione annullata come `registro_app`: un annullamento si
toglie. Nessun endpoint lo fa, ma due annullamenti insieme passano entrambi il controllo
dell'applicazione e il secondo sovrascrive autore e motivo del primo.

Fatto quando:

1. Una migrazione additiva crea `guard_cancellation` su `textbook_cap_motivations` (`/nuova-tabella`
   per le regole; una migrazione per volta).
2. `rls.test.ts` prova che togliere o riscrivere l'annullamento è rifiutato.
3. Un test generico: ogni tabella con `cancelled_at` e permesso di aggiornarlo ha il trigger.
4. L'`UPDATE` di annullamento ha anche `cancelled_at IS NULL` nella condizione.
