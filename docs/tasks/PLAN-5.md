# PLAN-5 — Firma dello studente maggiorenne e dei componenti del GLO

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/student-plans/plan-cycle.service.ts`
- Esempio: la firma della famiglia in `apps/api/src/student-plans/plan-cycle.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/student-plans/plan-5.e2e.test.ts` (`// TASK PLAN-5`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/student-plans/plan-cycle.e2e.test.ts` (`plan_signature_denied`, `plan_already_signed`, `body_role_required`) e `apps/api/src/student-plans/special-data.e2e.test.ts` (`special_data_denied`)

Chi firma per uno studente maggiorenne (lo studente da solo? anche i genitori?) è una regola di legge: se incerta, un parametro della scuola con una voce «Da verificare» in `docs/decisions.md`.

**Serve una migrazione (2026-10-21).** I componenti del GLO senza account non hanno dove stare (serve una tabella con nome e qualifica), e la firma dello studente maggiorenne va distinta da quella della famiglia in `plan_signatures`. Per questo il livello è salito a `difficile`.

Fatto il 8/11: `student_plan_signatures.role` (`guardian`|`self`), `planSignerRole` nel dominio con la scelta della scuola (`schools.adult_plan_signers`, gruppo `PLAN_SIGNATURES`, `/school/plan-signature-settings`, blocco in `/segreteria/parametri`); lo studente maggiorenne legge e firma ogni suo piano; `qualification` dei componenti senza account (`body_members`, `meeting_attendance`) e `approval.presentMembers` dalle presenze della riunione. Migrazioni `0246_plan_adult_signature` e `0247_plan_adult_signature_grants`; nel menu dello studente la voce «I miei piani» (da minorenne «Il mio PFI»), e l’avviso di PLAN-4 segue la stessa regola di chi firma.
