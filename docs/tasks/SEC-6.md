# SEC-6 — Solo gli endpoint di Better Auth che servono

- Priorità: P1
- Area: Sicurezza › Accesso
- Livello: media
- Chi: —
- File: il ponte `apps/api/src/auth/routes.ts` (righe 8-23 il percorso `/api/auth/*`, righe 32-46
  `withoutSessionToken`), il nome dell'autore letto dal vivo in `apps/api/src/messages/messages.service.ts`
  (righe 228-230) e `apps/api/src/communications/circulars.service.ts` (righe 130-132)
- Esempio: i test `apps/api/src/auth/auth.test.ts` e `apps/api/src/auth/sign-in.e2e.test.ts`
- Controllo: e2e dell'API (`update-user` e `list-sessions` rispondono 404; nessun corpo di `/api/auth/*`
  contiene un token di sessione; un messaggio già inviato tiene il nome di allora), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M5, B2). Il ponte
inoltra a Better Auth ogni percorso. Un docente, un genitore o uno studente può cambiare il proprio nome
con `update-user`, senza riga in `audit_log`, e firmarsi «Dirigente» o «Segreteria» con le famiglie.
Il nome cambia anche sui messaggi e sulle circolari già inviati. `list-sessions` restituisce il token di
ogni sessione, perché `withoutSessionToken` toglie la chiave solo dall'oggetto in cima e non dagli
array. Il token da solo non basta a entrare (serve la firma con `AUTH_SECRET`), ma va contro la
garanzia scritta in `docs/auth.md`.

Fatto quando:

1. `registerAuthRoutes` inoltra solo un elenco chiuso: accesso con email, accesso e ritorno OAuth2,
   uscita, sessione corrente, richiesta e reset della password, e quello che serve a SEC-4 e SEC-5.
   Il resto risponde 404.
2. `withoutSessionToken` toglie i token anche dentro array e oggetti annidati.
3. Il nome mostrato si cambia solo dalla segreteria, con un endpoint registrato.
4. Messaggi e circolari salvano il nome dell'autore al momento dell'invio (migrazione additiva) e
   mostrano quello.

## Stato (20/11, gruppo «session»)

Fatti tutti e quattro i punti: elenco chiuso `AUTH_ROUTES` in `apps/api/src/auth/routes.ts` (il
resto 404); `withoutSessionToken` toglie ogni `token` a qualsiasi profondità;
`POST members/:userId/display-name` (amministrazione, `audit_log`); `author_name` su `messages` e
`communications` scritto da un trigger all'inserimento (migrazioni `0292_sec_session.sql`,
`0293_sec_session_rls.sql`). **Resta**: una schermata della segreteria per cambiare il nome (oggi
solo l'endpoint).

Test: `apps/api/src/auth/routes.test.ts`, `apps/api/src/sessions/sessions.e2e.test.ts`,
`packages/db/src/messages.test.ts`.
