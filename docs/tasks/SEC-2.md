# SEC-2 — Nessuna password scelta da un amministratore

- Priorità: P0
- Area: Sicurezza › Isolamento tra scuole
- Livello: media
- Chi: Claude (20/11, gruppo identity)
- File: il contratto `packages/contracts/src/people.ts` (`AddMemberSchema.password`, righe 17-23), la creazione
  dell'utente `apps/api/src/people/people.service.ts` (`findOrCreateUser` righe 503-537, `addMember`
  righe 104-139), l'importazione `apps/api/src/secretariat/secretariat.service.ts` (righe 295-299)
- Esempio: l'invito con il link monouso che già esiste (`sendResetPassword`), provato in
  `apps/web/e2e/password.e2e.ts`
- Controllo: e2e dell'API (`POST /members` con `password` rifiutato; la persona riceve sempre l'invito;
  l'aggancio di un utente esistente a una nuova scuola è in `audit_log`), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, A2), gravità alta.
Chi aggiunge una persona del personale può sceglierne la password. Utenti e credenziali sono globali.
Se la persona entra poi come docente in una seconda scuola, la segreteria della prima conosce ancora la
password e, poiché per impostazione predefinita il personale accede con la password, entra nella
seconda scuola come quel docente: voti, assenze e note dei minori di un'altra scuola, a suo nome. La
seconda scuola non ne sa niente. Docenti su più istituti e supplenti lo rendono un caso comune.

Fatto quando:

1. `password` non c'è più in `AddMemberSchema` né in `prepareMember`: la credenziale nasce solo
   dall'invito monouso che la persona usa da sé. I client che la mandano ricevono un errore stabile.
2. Le credenziali già scelte da un amministratore sono marcate e chiedono il cambio al prossimo accesso
   (o sono invalidate, con un invito nuovo). Scelta in `docs/decisions.md`.
3. Quando un utente esistente viene agganciato a una nuova scuola: riga in `audit_log` e avviso alla
   persona per email. Il consenso della persona è trattato in SEC-8.
4. La webapp non offre più il campo password quando si aggiunge una persona.

Fatto il 20/11 (gruppo identity, da integrare): 1-4.

1. `password` non è più in `AddMemberSchema` né in `prepareMember`; `POST /members` con
   `password` risponde `400 password_not_accepted`. Il personale senza una password sua riceve
   l'invito (`invitation`) nella stessa transazione del ruolo; `POST /members/invitations` lo
   rimanda a chi è indicato o a tutto il personale senza password.
2. Scelta in `docs/decisions.md` (20/11): **invalidate**, non «da cambiare» (chi le ha scelte le
   conosce). La migrazione `0291_sec_identity_grants.sql` segna `password_invalidated_at` sulle
   password scritte dall'ufficio e mai cambiate; chi scrive la password giusta riceve
   `403 PASSWORD_RESET_REQUIRED`, chi la sbaglia la risposta di sempre; l'invito toglie il segno
   (`password.set` in `audit_log`). Un caso su mille resta valido (il millesimo tondo).
3. `member.add` ha `existingAccount` e `newToSchool`; la persona riceve l'avviso `account_notice`
   per email (tipo nuovo, mai una preferenza, mai push).
4. «Aggiungi una persona» non ha più il campo password; pulsante «Invita chi non ha la password».

Test: `apps/api/src/people/admin-password.e2e.test.ts` (rifiuto, invito, avviso, password
invalidata fino all'invito, inviti solo al personale) e i test esistenti aggiornati.

Revisione avversaria (20/11): il cambio della password dalla sessione SPID o CIE della persona
(`/change-password`, con quella vecchia) non toglieva il segno, e la sua password nuova era
rifiutata come quella della segreteria. Ora lo toglie; test in
`apps/api/src/people/admin-password.e2e.test.ts`.

Resta aperto:

- Dopo il rilascio ogni scuola deve premere «Invita chi non ha la password» (o l'integratore fa
  un invio unico per tutte le scuole): oggi niente lo fa da solo. Da decidere con l'umano.
- Il consenso della persona all'aggancio a una nuova scuola resta SEC-8.
