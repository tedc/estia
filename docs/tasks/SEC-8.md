# SEC-8 — Nessun oracolo di identità tra scuole

- Priorità: P1
- Area: Sicurezza › Isolamento tra scuole
- Livello: difficile
- Chi: agente del gruppo «authz» (20/11)
- File: la ricerca globale per email `apps/api/src/people/people.service.ts` (`findOrCreateUser` righe 503-515,
  `addMember` righe 104-124, `listMembers` righe 62-77, `linkStudentAccount`), il contratto
  `packages/contracts/src/people.ts`
- Esempio: l'invito con link monouso già usato per le password (`sendResetPassword`); SEC-2 per la parte delle
  credenziali
- Controllo: e2e dell'API con due scuole (la risposta è la stessa che l'email esista o no; l'utente
  esistente non è iscritto finché non accetta; la scuola B vede il nome che ha scritto lei, non quello
  della scuola A), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M7). L'account unico
su più scuole è una scelta voluta (un genitore con figli in due scuole). Ma chi amministra la scuola A,
aggiungendo un'email, scopre se esiste sulla piattaforma, ne legge il nome scelto da un'altra scuola,
prova un codice fiscale indovinato (la risposta `tax_code_mismatch` lo conferma) e aggancia la persona
alla propria scuola senza consenso. Dati di identità attraversano il confine tra scuole.

Fatto quando:

1. Se l'email è di un utente senza iscrizione in questa scuola, si crea un invito in attesa che la
   persona accetta dopo l'accesso, o il legame avviene solo per codice fiscale SPID/CIE al primo accesso.
2. La risposta di `POST /members` è la stessa che l'email esista o no; il ramo `tax_code_mismatch`
   verso dati di altre scuole sparisce.
3. Il nome mostrato è salvato per iscrizione (migrazione additiva) e gli elenchi restituiscono quello.
4. Stesse regole per `linkStudentAccount` e per il passaggio di consegne della presidenza.
5. La scelta è in `docs/decisions.md`.

Fatto il 20/11 (gruppo «authz», da integrare): colonne `memberships.display_name`, `invited_at`,
`accepted_at`, `declined_at` (migrazione `0289_sec_authz`); `registro_memberships_of` conta solo i
ruoli in vigore e `registro_invitations_of` dà gli inviti della persona (`0290_sec_authz_invitations`);
`SchoolContextGuard` non conta un ruolo in attesa. `findOrCreateUser` in
`apps/api/src/people/people.service.ts` non confronta né cambia l'account esistente (sparito
`tax_code_mismatch`) e non scrive su un account nuovo un codice fiscale già di un altro;
`invitationFor` (`apps/api/src/invitations/invitations.ts`) decide l'invito per `POST /members`,
l'importazione della segreteria, `linkStudentAccount` e il passaggio di consegne. Endpoint
`GET /me/invitations`, `POST /me/invitations/:id/accept` e `…/decline`; gli inviti in cima alla scelta
della scuola (`apps/web/src/app/page.tsx`). `GET /members` e `GET /staff-members` restituiscono il
nome scritto dalla scuola. Test `apps/api/src/invitations/sec-8.e2e.test.ts`.

Rivisto il 20/11: la password si calcola prima di cercare l'account, così il tempo della risposta
non dice se esisteva; nessuna notifica della scuola raggiunge chi ha solo un invito in attesa
(`notify` in `apps/api/src/common/notify.ts`, la persona resta fra i destinatari e nel conteggio);
l'importazione dei docenti non manda il link per la password a chi è invitato; il token dei client
(`client-token.guard.ts`) conta solo i ruoli in vigore. Test in
`apps/api/src/invitations/sec-8.e2e.test.ts`.

Resta aperto:
- **l'oracolo resta raggiungibile** finché gli altri elenchi leggono `users.display_name`: la scuola B
  aggiunge l'email con un nome di prova e la legge in un altro elenco (i tutori di uno studente in
  `families.service.ts`, le presenze del personale, gli organi: una quarantina di servizi leggono
  `users.displayName`); se compare un altro nome, l'account
  esisteva e quel nome è della scuola A. Va chiuso prima di considerare SEC-8 fatta;
- gli altri elenchi che mostrano il nome di una persona (cattedre, autori, firme) leggono ancora
  `users.display_name`: passarli a `memberships.display_name` uno per volta;
- la RLS di `users` per `registro_app` lascia leggere email e nome dell'account a una scuola in cui
  la persona ha anche solo un invito: una vista per scuola dei dati della persona è lavoro da
  disegnare con l'umano;
- l'assunzione da graduatoria (`prepareHiredMember`) cerca ancora l'account per codice fiscale su tutta
  la piattaforma e la risposta `invited` dice se aveva una password: lo si è lasciato perché la persona
  ha accettato la convocazione, ma è da decidere con l'umano;
- rifiutato un invito, la stessa scuola non può rinvitare la persona con lo stesso ruolo (vincolo
  `memberships_role_unique`): serve una decisione su come riproporlo.
