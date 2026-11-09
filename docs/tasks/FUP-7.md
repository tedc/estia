# FUP-7 — Agenda di famiglie e studenti: solo le verifiche del proprio gruppo

- Priorità: P1
- Area: Agenda (REG-6)
- Livello: media
- Chi: —
- File: `apps/api/src/agenda/agenda.service.ts` (`agendaOf`, `classes/:id/agenda`), `apps/web/src/components/agenda-week.tsx`, `apps/web/src/app/(app)/famiglia/[sid]/agenda/page.tsx`, `apps/web/src/app/(app)/famiglia/[sid]/page.tsx`, `apps/web/e2e/admin.e2e.ts`
- Esempio: `studyGroupMembers` già letta in `load` di `agenda.service.ts`; `Solo {gruppo}` in `apps/web/src/components/register/hours-table.tsx`
- Controllo: un e2e dell'API con due gruppi della stessa classe e un e2e web del blocco, poi `pnpm check`
- Fatto quando: Le famiglie e gli studenti vedono in agenda solo le verifiche della classe intera o del gruppo a cui appartiene lo studente: il filtro è nell'API, non nella pagina. `AgendaWeek` segna le verifiche di gruppo con il nome del gruppo. Un e2e Playwright copre il blocco «Verifiche che contano nei limiti» di Parametri.

Aperto da REG-6 (8/11).
