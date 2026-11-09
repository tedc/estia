# FUP-65 — Rimborsi: storno dal partner, mandato e parametri uniti

- Priorità: P2
- Area: Pagamenti (PAG-6)
- Livello: difficile
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`, `apps/api/src/payment-gateway`, `packages/domain/src/payments.ts`, `apps/api/src/school-settings/criteria.ts` (`REFUNDS`, `PAYMENTS`)
- Esempio: `transferReferenceRequired` nel gruppo `REFUNDS`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Il rimborso si può fare come storno dal partner (`refund()` su `PaymentGateway`, simulato dal driver finto) o come bonifico, a scelta della scuola (all'inizio bonifico). Una voce chiede il numero di protocollo o il mandato di pagamento (all'inizio no). `/school/refund-settings` e `/school/payment-settings` restano rotte stabili, ma si leggono da un blocco solo in Parametri.

Aperto da PAG-6 (9/11).
