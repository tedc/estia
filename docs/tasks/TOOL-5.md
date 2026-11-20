# TOOL-5 — «Supplenze» manda proposte di supplenza al registro

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`)
- Livello: difficile
- Chi: —
- File: `apps/api/src/client-access/client-cover.service.ts` e `client-cover.controller.ts`, lo schema
  `packages/db/src/schema/client-access.ts` (le proposte di voto `grade_proposals` come modello), il cruscotto
  `apps/api/src/cover/cover.service.ts` e `apps/web/src/app/(app)/segreteria/supplenze/`, lo strumento
  `apps/supplenze/src/app/register-cover.ts` e `dashboard.tsx`
- Esempio: le proposte di voto di PRV-2 (`POST /client/assessments/:id/grade-proposals`, confermate dal docente
  in `/strumenti`)
- Controllo: test RLS in `packages/db/src/rls.test.ts`, e2e dell'API in `apps/api/src/client-access/tool-2.e2e.test.ts`,
  e2e collegato `apps/supplenze/e2e/connected.e2e.ts`, poi `pnpm check`

Resta da TOOL-2 (chiusa il 20/11/2026). Oggi il consenso chiede `substitution_proposals.write`, ma nessuna rotta
lo usa: collegata, «Supplenze» legge il cruscotto del registro (`GET /client/cover`) e manda la persona a
«Nomina nel registro». Il testo del consenso promette quindi più di quello che lo strumento fa.

Fatto quando:

1. Una tabella delle proposte di supplenza (`school_id`, RLS, solo in aggiunta: una proposta si conferma o si
   scarta, non si cancella), con migrazione rivista e additiva.
2. `POST /client/cover/proposals` (con `substitution_proposals.write`, in `audit_log` con lo strumento): ora,
   classe, docente proposto; una proposta nuova sulla stessa ora prende il posto di quella in attesa.
3. Nel cruscotto `/segreteria/supplenze` la presidenza vede le proposte e le conferma con un tocco: la nomina è
   quella del registro, con autore e data; lo strumento lo rilegge.
4. Finché il punto 2 non c'è, il testo di `/collega` per «Supplenze» non parla di proposte.
