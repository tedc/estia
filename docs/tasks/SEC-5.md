# SEC-5 — Durata delle sessioni e uscita da tutti i dispositivi

- Priorità: P1
- Area: Sicurezza › Sessioni
- Livello: media
- Chi: —
- File: le sessioni in `apps/api/src/auth/auth.ts` (righe 77-90: niente `expiresIn`, `updateAge`, `freshAge`,
  `revokeSessionsOnPasswordReset`), l'uscita `apps/web/src/components/shell.tsx` (riga 103), la guardia
  `apps/api/src/school-context/school-context.guard.ts` (righe 81-87)
- Esempio: i parametri della scuola in `apps/api/src/school-settings/criteria.ts`
- Controllo: e2e dell'API (dopo il reset le vecchie sessioni non valgono; una sessione oltre il limite
  assoluto non vale; la presidenza chiude le sessioni di un membro e resta la riga in `audit_log`) e
  della webapp con `expectAccessible`, poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M3, M4). Una
sessione dura 7 giorni e si allunga a ogni uso: nessun limite di inattività né assoluto. Sui PC di
classe e sulle LIM chi viene dopo legge e firma come il docente. Il reset della password non chiude le
sessioni già aperte, e non c'è modo di chiuderle: chiudere l'iscrizione blocca la scuola ma lascia viva
la sessione.

Fatto quando:

1. Le sessioni con password hanno una durata breve e un limite assoluto; l'inattività che chiude la
   sessione è un parametro della scuola (valore iniziale 60 minuti).
2. Cambiare i metodi di accesso, i ruoli e il passaggio di consegne della presidenza chiedono una
   sessione recente (`freshAge`) o una nuova autenticazione.
3. `revokeSessionsOnPasswordReset: true`.
4. Nel profilo: l'elenco dei dispositivi (senza token) ed «Esci da tutti i dispositivi».
5. La presidenza può chiudere tutte le sessioni di un membro con un endpoint registrato; quando finisce
   l'ultima iscrizione di una persona le sue sessioni si chiudono.

## Stato (20/11, gruppo «session»)

1. Fatto: `SESSION_MAX_HOURS` (12) dall'accesso, senza allungamento; inattività della scuola
   (`idleMinutes`, 60) in `SchoolContextGuard`, `401 session_expired`.
2. Fatto in parte: metodi di accesso, ruoli con poteri (presidenza, amministrazione, segreteria del
   personale) e passaggio di consegne vogliono un accesso degli ultimi `freshMinutes` (15),
   altrimenti `403 recent_sign_in_required`; dalla revisione anche `POST school/session-settings`
   (`recentSignIn` del gruppo `SESSION`), che altrimenti allargava `freshMinutes` da una sessione
   vecchia. **Resta**: una nuova autenticazione sul posto (oggi si esce e si rientra) e la stessa
   regola sugli altri parametri delicati (per esempio `client-access-settings`).
3. Fatto: `revokeSessionsOnPasswordReset: true`.
4. Fatto: `GET me/sessions`, `POST me/sessions/close`; nel profilo (`/notifiche`) il blocco «Dove sei
   entrato» con «Esci da tutti i dispositivi» (e2e con `expectAccessible` in
   `apps/web/e2e/security.e2e.ts`).
5. Fatto: `POST members/:userId/sessions/close` con `audit_log`; quando finisce l'ultima iscrizione
   le sessioni si chiudono al primo uso (non allo scadere: nessun lavoro del worker).

Test: `apps/api/src/sessions/sessions.e2e.test.ts`.
