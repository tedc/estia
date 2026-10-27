# ORG-1 — Organigramma: ruoli, incarichi e gruppi di lavoro dell'anno

- Priorità: P1
- Area: Segreteria digitale › Organigramma e incarichi (`docs/plans/2026-10-27-segreteria-digitale.md`)
- Livello: difficile (migrazione)
- Chi: —
- File: un modulo nuovo `organization` in `apps/api/src`; pagina `apps/web/src/app/(app)/organigramma/page.tsx`
- Esempio: gli organi collegiali (`apps/api/src/bodies/`, con il tipo `committee`) e i ruoli di `packages/domain/src/permissions.ts`
- Controllo: i test del modulo, `packages/db/src/rls.test.ts`, poi `pnpm check`
- Fatto quando: per ogni anno la scuola ha il suo organigramma: figure (collaboratori del DS,
  funzioni strumentali, coordinatori di classe, referenti, tutor PCTO e di stage, animatore digitale,
  figure della sicurezza, …) e gruppi di lavoro e commissioni (per esempio «accoglienza
  multiculturale») con i componenti e il referente; ogni incarico rimanda alla sua nomina (COMP-2);
  la vista è per tutto il personale e la versione pubblica va in Amministrazione trasparente
  («Articolazione degli uffici», da verificare la sezione giusta)

I coordinatori di classe esistono già come ruolo per classe: l'organigramma li legge, non li duplica.
