# SEC-1 — SPID e CIE legati al codice fiscale, non all'email
- Priorità: P0
- Area: Sicurezza › Accesso con SPID e CIE
- Livello: difficile
- Chi: Claude (20/11, gruppo identity)
- File: il confronto delle identità `apps/api/src/auth/identity.ts` (righe 27-35), la configurazione di
  Better Auth `apps/api/src/auth/auth.ts` (`accountLinking` righe 96-100, `mapProfileToUser` righe 149-159),
  l'account dello studente in `apps/api/src/people/people.service.ts` (`linkStudentAccount`), i contratti
  `packages/contracts/src/people.ts` (`AddMemberSchema`, `LinkStudentAccountSchema`), `docs/auth.md`
- Esempio: i test esistenti `apps/api/src/auth/identity.e2e.test.ts` e `apps/api/src/auth/spid-sign-in.e2e.test.ts`
- Controllo: e2e dell'API (primo accesso SPID salva il codice fiscale; secondo accesso con un codice diverso
  e la stessa email rifiutato; utente senza codice fiscale con email uguale non legato in silenzio), poi
  `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, A1), gravità alta.
Se nessun utente ha il codice fiscale dichiarato da SPID o CIE, `matchIdentity` cerca per email, e il
controllo `tax_code_mismatch` scatta solo se un codice è già salvato. Better Auth non scrive il codice
fiscale al collegamento, perché `updateUserInfoOnLink` non è impostato: resta `null` per sempre. Chi ha
uno SPID con l'email registrata (per esempio una casella condivisa da due genitori) entra nell'account
del genitore, e vede e firma per il minore. `docs/auth.md` (righe 115-116) dice che il codice viene
salvato: oggi non è vero. Non riprodotto da capo a fondo perché in sviluppo manca un fornitore SPID.

Fatto quando:

1. Al primo collegamento SPID o CIE il codice fiscale dichiarato finisce in `users.tax_code` (un hook
   `databaseHooks.account.create.after`, o `updateUserInfoOnLink` limitato al codice fiscale). Da lì in
   poi un'identità con un codice diverso è rifiutata con `tax_code_mismatch`.
2. `linkStudentAccount` copia `students.tax_code` nell'account dello studente.
3. Se l'identità porta un codice fiscale e l'utente trovato per email non ne ha uno, niente collegamento
   silenzioso: un collegamento in attesa che la segreteria conferma. In alternativa il codice fiscale è
   obbligatorio per genitori e studenti; la scelta va in `docs/decisions.md`.
4. Al massimo un account `spid` e uno `cie` per utente.
5. Ogni collegamento di un'identità è in `audit_log`.
6. `docs/auth.md` descrive quello che il codice fa davvero.

Fatto il 20/11 (gruppo identity, da integrare): 1-6. Il codice fiscale decide da solo: un'identità senza codice fiscale è rifiutata (`tax_code_missing`), una persona trovata per email ma senza codice non si lega (`tax_code_not_registered`), un collegamento di prima (stesso gestore e `sub`) salva il codice al primo accesso e poi rifiuta un codice diverso. Scelta in `docs/decisions.md` (20/11): codice fiscale obbligatorio per tutti, non il collegamento in attesa. Il codice lo scrive la scuola (`POST /members` con `taxCode`, `POST /members/:userId/tax-code`, `linkStudentAccount` da `students.tax_code`), solo se è l'unica scuola della persona. Indice unico `auth_accounts_one_identity_idx` (un `spid` e un `cie`; uno nuovo sostituisce il vecchio). `identity.link`, `identity.unlink`, `identity.tax_code_bind` in `audit_log` di ogni scuola della persona. Test: `apps/api/src/auth/identity.e2e.test.ts`, `apps/api/src/auth/spid-sign-in.e2e.test.ts`, `apps/api/src/people/admin-password.e2e.test.ts`. Migrazioni 0289-0290.

Revisione avversaria (20/11): un'identità già collegata per sola email a un'altra persona
(prima di SEC-1) faceva entrare in quell'account anche quando il suo codice fiscale era di una
persona registrata (Better Auth sceglie il titolare del collegamento, non l'email). Ora il
collegamento sbagliato si toglie (`identity.unlink`, `tax_code_of_another_person`); test in
`apps/api/src/auth/spid-sign-in.e2e.test.ts`.

Resta aperto:

- Un codice fiscale scritto dalla segreteria di una scuola su una persona di quella sola scuola
  vale poi anche nelle scuole che la aggiungono dopo per email, senza codice: una segreteria che
  scrivesse il codice di un terzo che controlla entrerebbe con SPID in quelle scuole. La seconda
  scuola che dà il codice vero lo vede rifiutato (`tax_code_mismatch`); senza codice no. Da
  decidere con l'umano (per esempio chiedere il codice a ogni scuola che aggiunge un account già
  esistente, o farlo confermare dalla persona al primo accesso SPID).

- Chi ha ruoli in più scuole e nessun codice fiscale non può riceverlo da una scuola sola (`tax_code_other_school`): serve una procedura di chi gestisce gli account (per esempio la presidenza di tutte le scuole della persona, o la persona stessa con un collegamento firmato). Da decidere con l'umano.
- La prova dal vivo con iam-proxy-italia e un IdP di prova AgID (SEC-22, punto 2; AUTH-1): i nomi dei claim del codice fiscale vanno confermati.
- La segreteria non vede ancora chi ha tentato l'accesso con SPID ed è stato rifiutato per `tax_code_not_registered` (servirebbe una riga per scuola senza il codice; SEC-11 registra gli accessi falliti).
- Nella webapp manca il pulsante per registrare il codice fiscale di una persona già aggiunta (`POST /members/:userId/tax-code` c'è; oggi lo si dà aggiungendo la persona con il codice). Livello facile, `/nuova-schermata` su `apps/web/src/app/(app)/segreteria/persone/page.tsx`.
