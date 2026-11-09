# FUP-44 — MAD e convocazioni: un solo flusso con PERS-9

- Priorità: P2
- Area: Personale (PERS-9, PERS-10)
- Livello: difficile
- Chi: —
- File: `apps/api/src/staff-hiring/staff-hiring.service.ts`, `apps/api/src/worker`, `apps/web/src/app/(app)/segreteria/convocazioni`, `apps/web/src/app/(app)/segreteria/mad`, `packages/domain/src/mad.ts`, `apps/web/AGENTS.md`
- Esempio: il flusso «accetta» di PERS-9 in `staff-hiring.service.ts`
- Controllo: gli e2e di MAD e convocazioni, poi `pnpm check`
- Fatto quando: Accettare una convocazione da MAD passa dal flusso di PERS-9 (invito, contratto, protocollo VII.1, cattedra) e le MAD compaiono quando la graduatoria è esaurita in `/segreteria/convocazioni`. `normalizeMadPost` e `madMailerOf` riusano `normalizeRanking` e `smtpOf`. Le email non partono più dopo una risposta già registrata: il worker controlla la risposta al momento dell'invio. Le registrazioni di protocollo automatiche hanno un autore di sistema, a scelta della scuola. La riga `segreteria/*` di `apps/web/AGENTS.md` cita convocazioni e MAD. Una voce di `HIRING` sceglie se l'ufficio del personale crea gli account senza `register.admin` (all'inizio sì, come oggi).

Aperto da PERS-9 e PERS-10 (8-9/11).
