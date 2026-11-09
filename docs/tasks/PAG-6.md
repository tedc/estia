# PAG-6 — Rimborso di un avviso pagato

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`, `packages/domain/src/payments.ts`
- Esempio: l'annullamento in `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/payments/pag-6.e2e.test.ts` (`// TASK PAG-6`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/payments/payments.e2e.test.ts` (`role_required`, `not_your_student`, `notice_paid`)

**Serve una migrazione (2026-10-21).** Un rimborso è un atto da conservare su un avviso pagato (motivo, autore, data, riferimento del rimborso presso il partner): `payment_notices` non ha colonne per questo e lo stato `refunded` va aggiunto. Per questo il livello è salito a `difficile`.

**Fatto il 8/11:** `POST payment-notices/:id/refund` (motivo, giorno del bonifico, importo
facoltativo, riferimento CRO/TRN), una volta e solo su un avviso pagato; stato `refunded`, il
pagamento resta con il rimborso accanto; `checkRefund` nel dominio con le scelte della scuola
(`GET/POST school/refund-settings`: rimborso parziale, riferimento obbligatorio); colonne
`payment_notices.refund_*` e `schools.refund_partial_allowed`/`refund_reference_required`
(migrazioni `0255_payment_refunds.sql` e `0256_payment_refunds_rls.sql`); pulsante «Rimborso» in `/segreteria/pagamenti`, rimborso
visibile in `/famiglia/[sid]/pagamenti`, blocco in `/segreteria/parametri`; specifica
`pag-6.e2e.test.ts` attiva, casi in `packages/db/src/payments.test.ts`.
