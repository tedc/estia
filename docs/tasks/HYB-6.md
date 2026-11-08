# HYB-6 — PEI, PDP e PFI firmati su carta

- Priorità: P1
- Area: Inclusione › Piani dello studente
- Livello: difficile
- Chi: —
- File: `packages/db/src/schema/student-plans.ts` (`student_plan_signatures`: oggi solo una firma nel registro, senza annullamento), `apps/api/src/student-plans/plan-cycle.service.ts` (`sign`), `apps/api/src/attachments/owner-access.ts` (caso `student_plan`), `apps/web/src/components/plan-view.tsx`, `apps/web/src/app/(app)/famiglia/[sid]/piano/page.tsx`, `apps/web/src/app/(app)/studenti/[id]/page.tsx`
- Esempio: SUB-7 (`docs/tasks/SUB-7.md`); la firma della famiglia in `apps/api/src/student-plans/plan-cycle.e2e.test.ts`; i mattoni di HYB-1
- Controllo: test RLS, e2e `apps/api/src/student-plans/hyb-6.e2e.test.ts` (firma su carta registrata dalla segreteria, annullata con motivo, piano «firmato» nel riepilogo; `special_data_denied` resta verde), poi `pnpm check`
- Fatto quando: oggi la famiglia prende visione o firma una versione approvata solo nel registro, con il proprio account; un PEI firmato al tavolo del GLO o un PDP firmato in segreteria non risulta, e una firma data per errore non si annulla. (1) **La scuola sceglie** per PEI, PDP e PFI: registro, carta, entrambi (iniziale: entrambi), con un blocco in `/segreteria/parametri`. (2) **Stampa** della versione approvata con lo spazio per le firme (famiglia; con PLAN-5 anche studente maggiorenne e componenti del GLO). (3) **Su carta**: chi tiene i dati particolari registra «firmato su carta» per un genitore (o lo studente) con la data del foglio; autore in `audit_log`; annullabile con motivo (colonne di annullamento anche per la firma nel registro, mai cancellata); scansione facoltativa come allegato `student_plan`. Dati particolari (GDPR art. 9): ogni lettura resta in `audit_log` come per il piano. (4) La scheda del piano mostra per ogni firmatario: firmato nel registro, su carta, non ancora.

Trovata dalla revisione dell'8/11 dei flussi ibridi carta/registro. Da coordinare con PLAN-5 (firme dello studente maggiorenne e del GLO): chi prende una delle due legge l'altra.

Fatto il 8/11: scelta per PEI, PDP e PFI (registro, carta, entrambi; quando è «firmato»: una firma o tutte) in `PLAN_SIGNATURES` con il blocco «Firme di PEI, PDP e PFI» in `/segreteria/parametri`; dominio `packages/domain/src/plan-signatures.ts`; tabella `student_plan_paper_signatures` (carta, con data del foglio) e annullamento della firma nel registro; `POST student-plans/:id/paper-signatures`, `…/cancel`; `signatureStatus` per firmatario nella scheda del piano, stampa della versione approvata con lo spazio per le firme (`PrintSheet`), «firmato» nel riepilogo dello studente. Migrazione da generare: vedi INTEGRATION-NOTES.md.
