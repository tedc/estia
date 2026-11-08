# REG-3 — Correzione tracciata degli argomenti di lezione

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `docs/data-model.md`, `apps/api/src/register/register.service.ts`
- Esempio: la specifica `apps/api/src/register/reg-3.e2e.test.ts` (test saltati, `// TASK REG-3`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/register`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/register/reg-3.e2e.test.ts` e fallo passare: prima la decisione in `docs/decisions.md`; poi `POST /lessons/:id/topic` (solo chi ha firmato, solo il giorno della lezione: `not_your_lesson` 403, `topic_correction_closed` 422) con la versione precedente conservata in `topicHistory` (tabella nuova, solo in aggiunta)

Test di permesso negato che devono restare verdi: `apps/api/src/register/register.e2e.test.ts` (`not_your_class`, `not_your_lesson`).

**Serve una migrazione (2026-10-21).** Conservare la versione precedente dell'argomento corretto vuol dire una tabella nuova (per esempio `lesson_topic_revisions`, con autore, data e testo precedente) o colonne nuove su `lessons`: oggi la lezione si annulla e si riscrive (`apps/api/src/register/cancellation.ts`). Prima serve la decisione dell'umano «correggere sì o no»; se sì, è un lavoro da `difficile`.

Fatto il 8/11: `POST /lessons/:id/topic` (chi ha firmato, entro i giorni scelti dalla scuola: `topic_correction_closed`, `not_your_lesson`), versioni precedenti in `lesson_topic_revisions` e `topicHistory`; `POST /school/register-settings` (`topicCorrectionDays`, 0 = solo il giorno, schermata in «Parametri»); «Correggi» nel registro di classe; specifica senza skip. Migrazioni `0173_lesson_topic_revisions.sql` e `0174_lesson_topic_revisions_rls.sql` (con il trigger `registro_guard_topic_revision`).
