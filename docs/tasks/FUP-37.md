# FUP-37 — Colloqui online: docente, pomeriggi generali e domini ammessi

- Priorità: P2
- Area: Colloqui (MEE-3)
- Livello: media
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`, `packages/domain/src/notifications.ts`, `apps/api/src/worker/deliver.ts`, `apps/api/src/school-settings/criteria.ts` (`MEETING_REMINDER`)
- Esempio: `remind` in `apps/api/src/common/notify.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: La scuola sceglie se il promemoria arriva anche al docente, se i pomeriggi generali hanno un collegamento online, e un elenco di domini ammessi per i collegamenti (all'inizio vuoto: ogni `https`). Una notifica in uscita distingue il promemoria dall'avviso di prenotazione. I promemoria seguono anche i canali a digest, se la scuola lo sceglie.

Aperto da MEE-3 (8/11).
