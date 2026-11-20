# SEC-4 — Secondo fattore per il personale

- Priorità: P1
- Area: Sicurezza › Accesso
- Livello: difficile
- Chi: —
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
