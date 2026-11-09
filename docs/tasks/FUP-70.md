# FUP-70 — Correzione dell'argomento: presidenza e famiglie

- Priorità: P2
- Area: Registro (REG-3)
- Livello: media
- Chi: —
- File: `apps/api/src/register/register.service.ts` (`correctTopic`), `apps/api/src/school-settings/criteria.ts` (`REGISTER`), `apps/web/src/components/register`
- Esempio: `lesson_topic_revisions` e la scelta dei giorni in `REGISTER`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una voce di `REGISTER` sceglie se anche la presidenza corregge l'argomento (all'inizio no). Una voce sceglie se famiglie e studenti vedono che l'argomento è stato corretto e le versioni precedenti (all'inizio solo l'argomento in vigore).

Aperto da REG-3 (8/11).
