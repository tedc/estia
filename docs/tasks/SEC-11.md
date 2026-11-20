# SEC-11 — Consultare `audit_log` e registrare gli accessi

- Priorità: P1
- Area: Privacy › Registro delle azioni
- Livello: media
- Chi: —
- File: le scritture in `apps/api/src/common/actions.ts`, la configurazione di Better Auth
  `apps/api/src/auth/auth.ts` (`databaseHooks` righe 107-115), i permessi già dati a `registro_app` su
  `audit_log` in `packages/db/drizzle/0001_rls.sql`, le capacità `packages/domain/src/permissions.ts`
- Esempio: un modulo nuovo con `/modulo-api`; una schermata di segreteria con `/nuova-schermata`
- Controllo: e2e dell'API (la presidenza filtra per studente, azione, autore e date, con pagine; un
  docente riceve 403; la consultazione stessa lascia una riga; un accesso fallito e un collegamento SPID
  lasciano una riga) e della webapp con `expectAccessible`, poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M10, B3). Nessun
endpoint legge `audit_log`: letture di PEI e note sanitarie, rifiuti e chiamate degli strumenti esterni
sono registrati ma nessuno li vede senza collegarsi al database come proprietario. Il dirigente e il DPO
non possono rispondere a «chi ha aperto il PEI di mio figlio» né valutare una violazione (art. 33 GDPR).
Accessi riusciti e falliti, collegamenti SPID, reset e uscite non sono registrati affatto.

Fatto quando:

1. `GET /audit-log` in sola lettura, dietro una capacità dedicata (presidenza; il DPO se ha un ruolo),
   con filtri per studente, prefisso dell'azione, autore e periodo, e paginazione.
2. Ogni consultazione lascia `audit_log.read`.
3. «Chi ha letto i dati di questo studente» si può chiedere: `studentId` nei dettagli o in una colonna
   indicizzata (migrazione additiva).
4. Gli hook di Better Auth registrano: accesso riuscito e fallito (hash dell'email, indirizzo, metodo),
   collegamento di un'identità, password impostata, sessione chiusa.
5. Una schermata della segreteria, accessibile, per consultarlo.
