# PRV-1 — La prova del compositore allegata alla verifica in calendario

- Priorità: P2
- Area: Registro di classe › Verifiche, con lo strumento `tools/verifiche` (sottomodulo, solo lettura)
- Livello: media (migrazione piccola: un valore nuovo di `attachment_owner_kind`)
- Chi: Claude (8/11)
- File: `ATTACHMENT_OWNER_KINDS` in `packages/domain/src/vocabulary.ts` e in `packages/contracts`, `apps/api/src/attachments/`, `apps/api/src/agenda/agenda.service.ts`, la verifica nell'agenda della web (`apps/web/src/components/agenda-week.tsx`)
- Esempio: gli allegati dei compiti (`homework`) e `apps/web/src/components/attachments.ts`
- Controllo: e2e dell'agenda e degli allegati, poi `pnpm check`
- Fatto quando: il docente allega alla verifica programmata il file della prova fatta con il
  compositore (il `.json` di «Scarica», il PDF della stampa o il Word di «Scarica per Word»), anche
  due file (completa e semplificata); l'allegato lo vedono **solo** il docente della verifica e la
  presidenza, mai studenti e famiglie (la prova non deve uscire prima del giorno); dopo la data il
  docente può renderlo visibile alla classe

Il compositore resta un progetto a sé (decisione del 30/10): qui si collega solo il suo file.

Fatto il 8/11: allegati `assessment` (anche il `.json` del compositore, più file), visibili solo al docente e alla presidenza finché il docente non li mostra alla classe con `POST /assessments/:id/release-papers`; da quando, e se i colleghi li leggono prima, lo sceglie la scuola (`/school/assessment-paper-settings`, «Parametri»). Migrazioni `0169_assessment_papers` e `0170_assessment_papers_rls` (con il trigger che non lascia riscrivere il rilascio).
