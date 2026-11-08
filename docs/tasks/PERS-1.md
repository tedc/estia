# PERS-1 — Sportello del personale: notifiche a richiedente e a chi decide

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: Claude (card/pers-1)
- File: `apps/api/src/staff-requests/staff-requests.service.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: la specifica `apps/api/src/staff-requests/pers-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/staff-requests/pers-1.e2e.test.ts` (commento `// TASK PERS-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/staff-requests/staff-requests.e2e.test.ts` (`role_required`, `not_your_decision`, `own_request`).

**Serve una migrazione (2026-10-21).** Le notifiche hanno un tipo dall'enum Postgres `notification_kind` (`packages/domain/src/vocabulary.ts` › `NOTIFICATION_KINDS`), che non ha un tipo per le domande del personale: aggiungerlo è un `ALTER TYPE … ADD VALUE`. Per questo il livello è salito a `difficile`.

Fatto il 8/11: tipo di notifica `staff_request` (in fondo a `NOTIFICATION_KINDS`), `notify()` alla presentazione verso chi decide (`staffRequestNotifiedRoles` nel dominio) e alla decisione verso il richiedente, solo con l'id; la scuola sceglie se avvisare anche il dirigente delle domande delegate al vicario (`principalToldOfDelegated` in `/school/staff-decider-settings`, casella in Parametri). Specifica senza skip, sulla sola riga push (una notifica è una riga per canale). Migrazione da generare: vedi le note di integrazione del ramo.
