# SEC-4 — Secondo fattore per il personale

- Priorità: P1
- Area: Sicurezza › Accesso
- Livello: difficile
- Chi: Claude (20/11, gruppo identity)
- File: la configurazione di Better Auth `apps/api/src/auth/auth.ts`, la guardia
  `apps/api/src/school-context/school-context.guard.ts`, i metodi ammessi per ruolo
  `packages/db/src/schema/schools.ts` (`password_disabled_roles`), `docs/auth.md`, `docs/security.md`
- Esempio: i metodi di accesso per ruolo già scelti dalla scuola (`password_disabled_roles`), provati in
  `apps/api/src/auth/sign-in.e2e.test.ts`
- Controllo: e2e dell'API (un ruolo amministrativo senza secondo fattore riceve un errore stabile sulle
  rotte della scuola; con TOTP passa; i codici di riserva sono monouso) e della webapp con
  `expectAccessible`, poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M2). Presidenza,
segreteria e docenti entrano con la sola password; `docs/security.md` lo segna da fare. Una password
rubata o riusata dà tutti i poteri sui minori della scuola. È sotto ASVS L2 per gli account privilegiati
e sotto le attese di AgID e ACN.

Fatto quando:

1. Il personale può attivare un secondo fattore (TOTP con codici di riserva, o passkey) dal profilo.
2. Per i ruoli amministrativi è obbligatorio per impostazione predefinita; la scuola sceglie per quali
   ruoli (un gruppo di `apps/api/src/school-settings/criteria.ts`).
3. La sessione ricorda se il secondo fattore è stato usato e `SchoolContextGuard` lo controlla.
4. Chi accede con SPID o CIE non deve aggiungere niente.
5. Attivazione, disattivazione e uso dei codici di riserva sono in `audit_log`.

Fatto il 20/11 (gruppo identity, da integrare): 1-5.

1. TOTP con dieci codici di riserva (plugin `twoFactor` di Better Auth, tabella
   `auth_two_factors` solo per `registro_auth`), dalla pagina `/sicurezza` (QR disegnato dall'API,
   `POST /me/second-factor/qr`; chiave da scrivere a mano; codici da stampare); in `/accedi` il
   passo del codice, anche con un codice di riserva. Niente «ricorda il dispositivo».
2. Gruppo `SECOND_FACTOR` di `apps/api/src/school-settings/criteria.ts`
   (`GET`/`POST /school/second-factor-settings`, blocco in «Parametri»), all'inizio
   `DEFAULT_SECOND_FACTOR_ROLES`: presidenza, DSGA, segreteria, assistenti amministrativi.
3. `auth_sessions.second_factor` (`totp`, `backup_code`); `SchoolContextGuard` toglie i ruoli che
   lo chiedono a una sessione con la sola password, `403 second_factor_required` se non resta
   niente; `GET /me` ha `secondFactor` e `secondFactorMissing`.
4. SPID e CIE contano come due fattori.
5. `second_factor.enable`, `second_factor.disable`, `second_factor.backup_code_use`,
   `second_factor.backup_codes_regenerate` in `audit_log` di ogni scuola della persona.

Revisione avversaria (20/11): con la prima versione la sola password attivava la prima app, quindi
chi l'aveva rubata collegava il suo telefono e passava la regola. Ora la prima app si attiva con
SPID/CIE o nei tre giorni dopo aver scelto la password da un collegamento per email
(`403 SECOND_FACTOR_ENROLLMENT_LINK_REQUIRED`, `POST /me/second-factor/enrollment-link`, pulsante
in `/sicurezza`); una sessione con la sola password non legge la chiave, non rifà i codici e non
spegne il fattore (`403 SECOND_FACTOR_SESSION_REQUIRED`). Decisione in `docs/decisions.md`.

Test: `packages/domain/src/sign-in.test.ts`, `apps/api/src/auth/auth.test.ts` (`sessionProof`),
`apps/api/src/auth/second-factor.e2e.test.ts`, `apps/web/e2e/second-factor.e2e.ts` (con
`expectAccessible`).

Resta aperto:

- Chi ruba la password nei tre giorni dopo l'invito può ancora collegare il suo telefono prima
  della persona; un avviso per email all'attivazione e allo spegnimento (oggi solo `audit_log`)
  lo renderebbe visibile subito. Serve un tipo di notifica nuovo (`notification_kind`, migrazione).
- Attivare l'app non chiude le altre sessioni aperte con la sola password: non agiscono con i
  ruoli che chiedono il fattore e non toccano l'app, ma restano aperte fino alla scadenza.

- Chi perde telefono e codici di riserva e non ha SPID o CIE: oggi lo sblocca solo chi gestisce
  il database (`delete from auth_two_factors …`, `update users set two_factor_enabled = false`).
  Serve un'azione registrata (la presidenza di tutte le scuole della persona? l'amministratore
  del servizio?): da decidere con l'umano.
- Passkey (WebAuthn) come alternativa al TOTP.
- «Ricorda questo dispositivo» come scelta della scuola, se una scuola lo chiede (oggi spento).
- Gli accessi degli strumenti esterni (PRV-2, `apps/api/src/client-access/client-token.guard.ts`) ricordano il metodo del consenso ma non il secondo fattore: un consenso dato dopo SEC-4 è passato da `SchoolContextGuard` (quindi con il fattore), uno dato prima da una segreteria con la sola password vale fino alla sua scadenza (al più 24 ore). Da chiudere insieme a SEC-16 (stesso file): una colonna `client_grants.second_factor` e lo stesso `rolesWithSecondFactor` nella guardia.
