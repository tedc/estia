# PLAN-4 — Notifica alla famiglia di una versione da firmare

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/student-plans/plan-cycle.service.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: `apps/api/src/common/notify.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/student-plans/plan-4.e2e.test.ts` (`// TASK PLAN-4`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/student-plans/plan-cycle.e2e.test.ts` (`plan_signature_denied`, tutore escluso fuori dal GLO), `apps/api/src/worker/deliver.e2e.test.ts` (tutore escluso: `skipped`)

**Serve una migrazione (2026-10-21).** Il tipo di notifica nuovo è un valore nuovo dell'enum Postgres `notification_kind`. Per questo il livello è salito a `difficile`.

Fatto il 8/11: tipo di notifica `plan_to_sign` (in fondo a `NOTIFICATION_KINDS`), `notify()` all'approvazione verso chi firma (tutori che possono agire, lo studente per il suo PFI; `planSignNotified` nel dominio), solo con l'id; la scuola sceglie per quali tipi (PEI, PDP, PFI) avvisare (`/school/plan-sign-notice-settings`, blocco in Parametri). Specifica senza skip, sulle sole righe push. Migrazione da generare: vedi le note di integrazione del ramo.
