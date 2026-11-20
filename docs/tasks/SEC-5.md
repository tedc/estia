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
