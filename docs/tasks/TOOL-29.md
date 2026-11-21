# TOOL-29 — «Verifica»: «Correggi» e «Manda al registro» come nel vecchio strumento

- Priorità: P1
- Area: Strumenti separati › Verifica
- Livello: media
- Chi: —
- File: `apps/verifica/src/components/correct-view.tsx`, `packages/test-paper/src/correction.ts`
  (`scoreExercise`), `apps/verifica/src/scoring.ts`, `apps/verifica/src/components/send-panel.tsx`,
  `apps/verifica/src/register-gateway.ts` (tutto in una richiesta), i contratti
  `packages/contracts/src/client-access.ts` (`CreateGradeProposalsSchema` con `max(60)`, riga 176;
  `ProposedGradeSchema.comment`)
- Esempio: `tools/verifiche/apps/web/src/components/Correggi.tsx` (Niente/Metà/Tutto, risposte giuste, riepilogo
  «Fin qui») e `tools/verifiche/apps/web/src/components/RegistroCorreggi.tsx` (voto e commento modificabili, invio
  a gruppi di 60)
- Controllo: test di `apps/verifica` (statistiche, gruppi da 60), e2e con il registro finto
  `apps/verifica/e2e/fake-register.ts` (61 elaborati, voto cambiato, commento), poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Il totale «Prova ridotta (PDP)» è in TOOL-24.

Fatto quando:

1. Accanto a ogni esercizio la **risposta giusta** (o la traccia, TOOL-23) e i pulsanti rapidi **Niente / Metà /
   Tutto** per i punti, oltre al conteggio automatico delle chiuse che c'è già.
2. **«Fin qui»**: per esercizio i punti medi e quanti l'hanno fatto giusto, e la media dei voti proposti.
3. **Prima di mandare** il docente cambia il voto proposto e scrive un commento per elaborato; tutti e due vanno
   nella proposta (il commento c'è già nel contratto). Cambiare il voto quando si conferma nel registro
   (`ConfirmGradeProposalSchema` non ha il voto) non è di questa scheda: va con TOOL-7.
4. L'invio va a **gruppi di 60**, con l'avanzamento e chi non è passato da rimandare.
