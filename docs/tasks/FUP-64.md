# FUP-64 — Documenti pagoPA: codice fiscale, font, modello e Data Matrix

- Priorità: P2
- Area: Pagamenti (PAG-3)
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payment-documents-pdf.ts`, `apps/api/src/common/pdf.ts`, `packages/domain/src/payment-documents.ts`, `packages/contracts/src/school-settings.ts`
- Esempio: `creditorTaxCode` e il QR del PDF
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Si controlla la cifra di controllo del codice fiscale della scuola (oggi solo 11 cifre). I PDF usano un font incorporato per i caratteri fuori da WinAnsi. L'avviso segue il modello grafico ufficiale e, se la scuola ha Poste, include il Data Matrix. Una voce di `PAYMENTS` sceglie chi scrive il creditore (all'inizio dirigente e DSGA).

Aperto da PAG-3 (9/11).
