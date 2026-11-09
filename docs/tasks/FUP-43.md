# FUP-43 — La rinuncia ritira dal corso di recupero chi è già iscritto

- Priorità: P2
- Area: Recupero (REC-2)
- Livello: media
- Chi: —
- File: `apps/api/src/support/recovery-opt-out.service.ts`, `apps/api/src/support/support.service.ts`, `apps/api/src/school-settings/criteria.ts` (`RECOVERY_OPT_OUT`), `packages/domain/src/support.ts`
- Esempio: `recovery_opt_outs` e il ritiro con motivo
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una voce di `RECOVERY_OPT_OUT` sceglie se una dichiarazione ritira lo studente già iscritto al corso (all'inizio: non lo ritira, come oggi), con riga di ritiro con motivo e `audit_log`.

Aperto da REC-2 (8/11).
