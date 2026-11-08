# CONF-5 — Categorie di nota della scuola

- Priorità: P2
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: difficile
- Chi: Claude (8/11)
- File: `NOTE_KINDS` in `packages/domain/src/vocabulary.ts` (enum `note_kind`), `apps/api/src/statistics/statistics.service.ts`, `apps/api/src/discipline/discipline.service.ts`, la nota nel registro della web
- Esempio: `availability_types` (`apps/api/src/cover/availability-types.service.ts`): tipi della scuola con ordine e fuori uso; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: esistono solo disciplinare e didattica; le scuole usano anche note di merito, per compiti o materiale mancanti, annotazioni solo informative. Tabella per scuola `note_categories(label, base_kind, counts_for_risk, visible_to_family)` con RLS; `kind` resta il valore stabile dell'API, ricavato dalla categoria; statistiche e disciplina guardano «la categoria conta come disciplinare». Predefinito: le due di oggi, solo se la scuola le chiede. La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: tabella `note_categories` (RLS, fuori uso mai cancellate, due suggerite solo a richiesta), `notes.category_id`, `kind` ricavato dalla categoria; statistiche e provvedimenti guardano «conta come disciplinare»; blocco «Categorie di nota» in `/segreteria/parametri`. Migrazione da generare: vedi il commit.
