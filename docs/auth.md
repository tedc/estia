# Accesso: password, SPID, CIE

## Regola

| Ruolo                                  | Password | SPID | CIE |
|----------------------------------------|----------|------|-----|
| Personale (tutti i ruoli della tabella sotto) | sì | sì | sì |
| Genitore o tutore                      | **no**   | sì   | sì  |
| Studente                               | **no**   | sì   | sì  |

Per i cittadini la pubblica amministrazione usa solo SPID e CIE (CAD, art. 64, come modificato
dal DL 76/2020). Le scuole sono PA: genitori e studenti entrano con SPID o CIE. Per il personale
la scuola può dare anche credenziali proprie. La tabella è `DEFAULT_SIGN_IN_POLICY` in
`packages/domain/src/sign-in.ts`: una scuola può cambiarla, sotto la propria responsabilità.

> Da far verificare al DPO e al legale della scuola pilota: testo vigente dell'art. 64 e
> indicazioni del Ministero per l'accesso degli studenti minorenni.

**Il controllo è per sessione, a ogni richiesta.** Una persona che è docente e genitore ed è
entrata con la password agisce **solo come docente** (`effectiveRoles()`); per agire da genitore
deve entrare con SPID o CIE.

## Ruoli e capacità

L'API non controlla i nomi dei ruoli ma le **capacità** (`packages/domain/src/permissions.ts`):
un ruolo nuovo eredita i permessi giusti stando in questa tabella. `GET /me/permissions` restituisce
le capacità della sessione nella scuola dell'header `X-School-Id`, calcolate dai ruoli effettivi.
`ADMIN_ROLES`, `STAFF_ROLES`, `STAFF_ADMIN_ROLES` e `PRESIDENZA_ROLES` di
`apps/api/src/common/access.ts` derivano da qui.

| Capacità          | Cosa permette                                                             |
|-------------------|---------------------------------------------------------------------------|
| `register.admin`  | gestire il registro: struttura, studenti, iscrizioni, esiti, tutte le classi |
| `register.read`   | leggere il registro della scuola (struttura, persone, studenti)           |
| `staff.admin`     | personale: assenze del personale, disponibilità, banca delle ore          |
| `presidenza`      | supplenze, ritardi e uscite, permessi permanenti, cruscotti               |
| `teaching`        | cattedre e registro delle proprie classi                                  |
| `staff.member`    | membro del personale: può entrare anche con la password della scuola      |
| `civics.overview` | monte ore di Educazione civica di tutte le classi (solo i totali)         |
| `students.special` | dati particolari (PEI, PDP, PFI e GLO, salute, provvedimenti, religione, esoneri): presidenza, segreteria, ufficio alunni; mai il DSGA |

| Ruolo                                  | Valore                     | Capacità                                                         |
|----------------------------------------|----------------------------|------------------------------------------------------------------|
| Dirigente scolastico                   | `principal`                | register.admin, register.read, staff.admin, presidenza, staff.member |
| Vicepreside                            | `vice_principal`           | come il dirigente                                                |
| Collaboratore del DS                   | `ds_collaborator`          | come il vicepreside                                              |
| Segreteria (ruolo storico, entrambe le aree) | `secretary`          | register.admin, register.read, staff.admin, staff.member         |
| DSGA                                   | `dsga`                     | register.admin, register.read, staff.admin, staff.member         |
| Assistente amministrativo, area didattica | `admin_assistant_students` | register.admin, register.read, staff.member                   |
| Assistente amministrativo, area del personale | `admin_assistant_staff` | staff.admin, staff.member                                     |
| Docente, coordinatore di classe        | `teacher`, `class_coordinator` | teaching, register.read, staff.member                        |
| Assistente tecnico                     | `technical_assistant`      | staff.member                                                     |
| Collaboratore scolastico               | `school_assistant`         | staff.member                                                     |
| Animatore digitale                     | `digital_animator`         | staff.member                                                     |
| Referente di Educazione civica         | `civics_referent`          | staff.member, civics.overview                                    |
| Referente per l'inclusione, referente PCTO | `inclusion_referent`, `pcto_referent` | staff.member (vista dedicata non ancora fatta)       |
| Genitore o tutore, studente            | `guardian`, `student`      | nessuna: vedono solo i propri figli o sé stessi                  |

**Minimo privilegio.** Assistente tecnico, collaboratore scolastico e animatore digitale non
vedono voti né dati degli studenti. Un referente è un docente con un ruolo in più: il ruolo di
referente aggiunge solo la vista d'insieme che coordina, mai le schede degli studenti; le
cattedre restano quelle del ruolo di docente. L'area del personale non legge gli studenti,
l'area didattica non gestisce le assenze del personale.

## Come funziona

```text
 browser ──► /api/auth/*  (Better Auth, connessione registro_auth)
               ├─ /sign-in/email        password (hash in auth_accounts)
               └─ /sign-in/social → iam-proxy-italia ──► SPID / CIE
                  /callback/spid|cie ◄── OIDC ◄──┘
             sessione con sign_in_method = password | spid | cie

 browser ──► /me                    chi sono, scuole e ruoli (registro_memberships_of)
 browser ──► /<risorsa> + X-School-Id
               SchoolContextGuard: sessione → ruoli nella scuola (sotto RLS) → ruoli effettivi
```

- **Better Auth** (`apps/api/src/auth/auth.ts`) gestisce password, sessioni, secondo fattore e
  provider OIDC. Iscrizione libera disattivata: le persone le aggiunge la scuola
  (`POST /members`). Password di almeno 12 caratteri, **scelta sempre dalla persona** (sotto).
  `createPasswordUser()` (`apps/api/src/auth/accounts.ts`) resta per le prove e per
  `seed:dev`, mai per persone vere.
- **Ruolo `registro_auth`**: il login avviene prima di sapere la scuola, quindi non può passare
  dalle policy per scuola. `registro_auth` vede solo `users` e le tabelle `auth_*`; nessun dato
  scolastico (dimostrato in `packages/db/src/core-model.test.ts`).
- **Metodo di accesso nella sessione**: un hook di Better Auth scrive `sign_in_method` quando la
  sessione nasce; un metodo sconosciuto fa fallire il login invece di essere indovinato.
- **Scuola per richiesta**: header `X-School-Id`. `SchoolContextGuard`
  (`apps/api/src/school-context/school-context.guard.ts`) legge i ruoli sotto RLS e risponde
  `401 not_signed_in`, `400 school_required`, `403 not_a_member`,
  `403 sign_in_method_not_allowed` o `403 second_factor_required` (sotto).
- **Regola della scuola**: la presidenza può togliere la password della scuola a dei ruoli del
  personale (`POST /school/sign-in-settings`, colonna `schools.password_disabled_roles`): per loro
  solo SPID o CIE. Una scuola toglie metodi, non ne aggiunge (le famiglie non hanno mai una
  password), e non può chiudere fuori la sessione con cui la presidenza sta operando
  (`422 locks_yourself_out`). `GET /me` mostra i ruoli effettivi con le regole di ogni scuola
  (metodo e secondo fattore), come li applica `SchoolContextGuard`.
- **La sessione sta solo nel cookie** (`better-auth.session_token`, `HttpOnly`): l'API toglie il
  token dai corpi JSON di `/api/auth/*` (`token`, `session.token`; `withoutSessionToken` in
  `apps/api/src/auth/routes.ts`). Un client che non è un browser (script, app) legge il cookie
  dall'intestazione `set-cookie` del login e lo rimanda nell'intestazione `cookie`.

## Password: solo dall'invito (SEC-2)

Nessuno sceglie la password di un altro. Utenti e credenziali sono globali: una password scelta
dalla segreteria di una scuola aprirebbe anche le altre scuole della persona.

- `POST /members` non accetta `password`: chi la manda riceve `400 password_not_accepted`. Il
  personale senza una password sua riceve un **invito** (`notification_outbox`, tipo
  `invitation`): il worker crea al momento dell'invio un link monouso di tre giorni
  (`/scegli-password?token=…`). Genitori e studenti non ricevono inviti: entrano con SPID o CIE.
- `POST /members/invitations` manda un nuovo invito al personale indicato (`userIds`) o, senza
  elenco, a tutto il personale della scuola che non ha una password sua. Risponde con gli invitati;
  `422 not_personnel` per chi non è del personale. Pulsante «Invita chi non ha la password» in
  «Personale e famiglie».
- **Password scelte prima da un amministratore**: la migrazione `0290_sec_identity_grants.sql`
  le marca (`auth_accounts.password_invalidated_at`) e da allora non aprono più sessioni. Chi
  scrive la password giusta riceve `403 PASSWORD_RESET_REQUIRED` con un messaggio che dice di
  chiedere un nuovo invito; chi la sbaglia riceve la solita risposta, così il controllo non dice
  niente a chi non la conosce. Scegliere la password dall'invito toglie il segno (`password.set`
  in `audit_log`); lo toglie anche `POST /api/auth/change-password` fatto dalla persona in una
  sua sessione SPID o CIE, scrivendo quella vecchia. Come si riconoscono e perché: `docs/decisions.md` (20/11/2026).
- **Una persona già registrata altrove**: quando una scuola aggiunge un account che esisteva già e
  non aveva ruoli in quella scuola, `member.add` ha `existingAccount: true` e la persona riceve
  per email un avviso (`account_notice`, mai una preferenza): chi non se lo aspettava chiama la
  segreteria. Il consenso della persona all'aggancio è SEC-8.

## Secondo fattore (SEC-4)

Dopo la password, un codice di 6 cifre dell'app di autenticazione (TOTP, RFC 6238) o uno dei
codici di riserva monouso. È il plugin `twoFactor` di Better Auth: segreto e codici di riserva
cifrati con `AUTH_SECRET` in `auth_two_factors`, che solo `registro_auth` vede.

| Che cosa                    | Dove                                                                                  |
|-----------------------------|---------------------------------------------------------------------------------------|
| Attivare                    | `/sicurezza` (fuori dalle pagine della scuola, raggiungibile anche senza ruoli): `POST /api/auth/two-factor/enable` con la password, poi il primo codice in `/two-factor/verify-totp`. Il QR lo disegna l'API (`POST /me/second-factor/qr`): il segreto non va a servizi esterni |
| Entrare                     | `POST /api/auth/sign-in/email` risponde `{ twoFactorRedirect: true }` senza sessione; `/two-factor/verify-totp` o `/two-factor/verify-backup-code` la aprono |
| Codici di riserva           | dieci, ognuno vale una volta; nuovi con `/two-factor/generate-backup-codes` e la password |
| Spegnere                    | `/two-factor/disable` con la password                                                 |
| Nella sessione              | `auth_sessions.second_factor` = `totp` o `backup_code`, null senza; null per SPID e CIE |

- **Chi deve averlo**: lo sceglie la scuola, per ruolo (`GET` e `POST /school/second-factor-settings`,
  gruppo `SECOND_FACTOR` di `apps/api/src/school-settings/criteria.ts`, colonna
  `schools.second_factor_roles`, blocco «Secondo fattore dopo la password» in «Parametri»). Valore
  iniziale `DEFAULT_SECOND_FACTOR_ROLES` (`packages/domain/src/sign-in.ts`): dirigente,
  vicepreside, collaboratori del DS, DSGA, segreteria e assistenti amministrativi. Contano solo i
  ruoli con la password: genitori e studenti sono ignorati.
- **Come si applica**: `SchoolContextGuard`, dopo il metodo, toglie i ruoli che chiedono il
  secondo fattore a una sessione con la sola password (`rolesWithSecondFactor`). Una segreteria che
  insegna resta docente; se non resta niente, `403 second_factor_required`. `GET /me` dice
  `secondFactor: { enabled, used }` e, per scuola, `secondFactorMissing`.
- **SPID e CIE** hanno già due fattori: chi entra così non deve aggiungere niente.
- **La sola password non collega un'app** (`secondFactorChangeRefusal`, prima di ogni
  `/two-factor/*` che cambia o legge il fattore): chi avesse rubato la password collegherebbe il
  suo telefono e da lì passerebbe la regola della scuola. La prima app si attiva con SPID o CIE,
  oppure con la password nei tre giorni dopo averla scelta da un collegamento arrivato per email
  (l'invito; il segno `second-factor-enrollment-<userId>` in `auth_verifications`, speso alla
  prima app). Senza: `403 SECOND_FACTOR_ENROLLMENT_LINK_REQUIRED`, e la persona chiede il
  collegamento da `/sicurezza` (`POST /me/second-factor/enrollment-link`, `{ queued }`; in
  `audit_log` `second_factor.enrollment_link`). Una sessione con la sola password aperta prima
  di attivare l'app non legge la chiave (`get-totp-uri`), non rifà i codici di riserva e non
  spegne il fattore: `403 SECOND_FACTOR_SESSION_REQUIRED`.
- **Nessun «ricorda questo dispositivo»**: i computer della scuola sono condivisi (LIM,
  laboratori, segreteria), quindi `trustDevice` è ignorato.
- **Registro**: `second_factor.enable`, `second_factor.disable`, `second_factor.backup_code_use`,
  `second_factor.backup_codes_regenerate` in `audit_log` di ogni scuola della persona
  (`apps/api/src/auth/auth-audit.ts`). Cinque codici sbagliati chiudono la prova d'accesso, dieci
  di fila bloccano l'account per 15 minuti (limiti del plugin).
- **Telefono perso e niente codici di riserva**: la persona entra con SPID o CIE, oppure chi
  gestisce gli account spegne il fattore dal database (non c'è ancora un'azione della segreteria:
  scheda SEC-4).

## SPID e CIE

SPID e CIE non si collegano come un login social: servono un proxy che parli i loro protocolli e
l'adesione formale.

- **Proxy**: [iam-proxy-italia](https://github.com/italia/iam-proxy-italia) (Developers Italia,
  Apache-2.0), basato su SATOSA. Verso SPID e CIE fa da service provider (SAML2, e OIDC per CIE);
  verso di noi è un provider **OIDC standard**. Ha un docker compose di sviluppo con il validatore
  SPID.
- **Da noi**: due provider OIDC (`spid`, `cie`) con il plugin `genericOAuth` di Better Auth,
  attivi solo se nel `.env` ci sono `*_OIDC_DISCOVERY_URL`, `*_OIDC_CLIENT_ID` e
  `*_OIDC_CLIENT_SECRET`. URL di ritorno da registrare sul proxy:
  `<PUBLIC_API_URL>/api/auth/callback/spid` e `…/callback/cie`.
- **Codice fiscale**: SPID lo manda come `TINIT-RSSMRA85T10A562S`, CIE senza prefisso;
  `normalizeTaxCode()` (`packages/domain/src/tax-code.ts`) li riporta alla stessa forma.
- **Chi entra (SEC-1)**: un'identità SPID o CIE si lega alla persona **solo per codice fiscale**
  (`matchIdentity`, `apps/api/src/auth/identity.ts`), mai per la sola email, che la persona
  scrive da sé presso il suo gestore (una casella condivisa da due genitori). Nessun utente nasce
  da un'identità (`disableSignUp`). I rifiuti, con il motivo nella risposta `401`:

  | Motivo                    | Quando                                                                 |
  |---------------------------|------------------------------------------------------------------------|
  | `tax_code_missing`        | l'identità non porta un codice fiscale                                 |
  | `unknown_person`          | nessuno ha quel codice né quell'email                                  |
  | `tax_code_mismatch`       | la persona con quell'email ha un altro codice fiscale                  |
  | `tax_code_not_registered` | la persona con quell'email non ha ancora un codice fiscale: lo registra la scuola |
  | `ambiguous_tax_code`      | due persone con lo stesso codice (non dovrebbe succedere: è unico)     |

- **Dove nasce il codice fiscale della persona**: lo scrive la scuola, dai documenti che ha. In
  `POST /members` (`taxCode`), con `POST /members/:userId/tax-code` per chi ne è senza, e
  nell'account dello studente da `students.tax_code` (`POST /students/:id/account`). Lo scrive
  solo una scuola che è l'unica della persona (`422 tax_code_other_school`), mai sopra un codice
  già presente (`422 tax_code_mismatch`) né con il codice di un'altra persona
  (`422 tax_code_in_use`); la persona riceve un avviso per email (`account_notice`) e la scuola
  ha `member.tax_code_add` in `audit_log`.
- **Collegamenti fatti prima di SEC-1**: un'identità già collegata alla persona (stesso gestore e
  stesso `sub`) senza codice fiscale salvato scrive il suo codice al primo accesso
  (`identity.tax_code_bind`); da allora un codice diverso è rifiutato. Se invece lo stesso
  gestore e `sub` era stato collegato per sola email a un'altra persona (una casella condivisa)
  e il codice fiscale dell'identità è di una persona registrata, quel collegamento si toglie
  (`identity.unlink`, motivo `tax_code_of_another_person`) ed entra la persona del codice:
  Better Auth altrimenti aprirebbe l'account a cui l'identità era già legata.
- **Un'identità SPID e una CIE per persona** (indice unico `auth_accounts_one_identity_idx`):
  una nuova (altro gestore, altro `sub`) sostituisce la vecchia, con `identity.unlink` e
  `identity.link` in `audit_log` di ogni scuola della persona. Da provare dal vivo con AUTH-1.
- **Adesione**: SPID tramite AgID (la scuola come PA, o tramite un soggetto aggregatore); CIE
  tramite la federazione del Ministero dell'Interno. Va fatta prima della scuola pilota.
- **Pulsanti**: in `/accedi` «Entra con SPID» ed «Entra con CIE» sono blu `#06c` in entrambi i
  temi, con il logo ufficiale (`apps/web/public/spid.svg` dal kit `spid-sp-access-button` di
  Developers Italia, `apps/web/public/cie.svg` da [cie-graphics](https://github.com/italia/cie-graphics)) e il testo nel pulsante:
  il logo è decorativo (`alt=""`). Un solo pulsante SPID, senza elenco dei gestori: l'elenco lo
  mostra iam-proxy-italia.

## Prova automatica (provider OIDC finto)

Il lato OIDC del registro gira a ogni `pnpm check`: `apps/api/src/auth/spid-sign-in.e2e.test.ts`
avvia un provider finto (`apps/api/test/fake-oidc.ts`, discovery, JWKS, token con PKCE, id_token
RS256 con nonce, userinfo) al posto di iam-proxy-italia e prova l'accesso completo: la persona
registrata dalla scuola trova la sua sessione `spid` per codice fiscale anche con un'altra email;
un codice fiscale sconosciuto non apre sessioni (`401 unknown_person`); un codice già usato non
vale due volte; una persona registrata solo per email non si lega in silenzio
(`401 tax_code_not_registered`); un collegamento di prima salva il codice fiscale e poi rifiuta un
codice diverso; resta un solo account `spid` per persona, ogni collegamento in `audit_log`. Non prova il lato SAML del proxy verso gli IdP (AUTH-1) né l'adesione (AUTH-4).

## Provare SPID in locale

Preparato e verificato fino alla configurazione; **non ancora avviato** (servono 5-7 GB di
immagini e una riga in `/etc/hosts`, decisione dello sviluppatore sulla propria macchina).

1. Clona [iam-proxy-italia](https://github.com/italia/iam-proxy-italia) **fuori** da questo
   repository ed entra in `Docker-compose/`.
2. Segui la «strada lunga» della [loro guida](https://github.com/italia/iam-proxy-italia/blob/master/docs/docker-compose.md): crea le cartelle, copia i
   file, `cp env.example .env`. **Non usare** `run-docker-compose.sh`: prova a scrivere in
   `/etc/hosts` con `sudo` da solo.
3. Copia `docker/iam-proxy/docker-compose.override.yml` di questo repository accanto al loro
   `docker-compose.yml`: libera le porte 80, 8000 e 27017 (spesso occupate da altri servizi) e
   registra il registro come client OIDC (`registro-dev`, ritorno su
   `http://localhost:3001/api/auth/callback/spid`).
4. Aggiungi a `/etc/hosts`: `127.0.0.1 iam-proxy-italia.example.org`.
5. `COMPOSE_PROFILES=storage_mongo,saml2 docker compose up -d`. L'IdP di prova è lo SPID SAML
   checker su <https://localhost:8443>.
6. Nel `.env` del registro: `SPID_OIDC_DISCOVERY_URL=https://iam-proxy-italia.example.org/OIDCOP/.well-known/openid-configuration`,
   `SPID_OIDC_CLIENT_ID=registro-dev`, `SPID_OIDC_CLIENT_SECRET=registro-dev-secret-not-for-production`,
   e `NODE_EXTRA_CA_CERTS` sul certificato generato in `Docker-compose/certbot/live/…` (è
   autofirmato).

Da verificare al primo avvio: quali claim arrivano (codice fiscale, `acr`), e come distinguere SPID
da CIE quando entrambi passano dallo stesso proxy (la pagina di scelta è del proxy).

## Strumenti esterni (PRV-2)

Uno strumento della scuola che lavora nel browser (il compositore di `tools/verifiche`) entra con
l'accesso del docente: **OAuth 2 con codice e PKCE** (RFC 6749, RFC 7636), client pubblico
registrato dalla presidenza in «Parametri della scuola» (`api_clients`). Il docente apre
`/collega?response_type=code&client_id=…&redirect_uri=…&scope=…&state=…&code_challenge=…&code_challenge_method=S256`,
vede che cosa chiede lo strumento e consente; il registro torna all'indirizzo con un codice di un
minuto, che lo strumento scambia in `POST /oauth/token` con il verificatore. Il token (Bearer,
nessun cookie) apre solo le rotte `/client/…`; la sessione non le apre e il token non apre le
altre. Vale finché lo decide la scuola (`client_token_minutes`), il docente lo revoca in
`/strumenti`, e ogni chiamata è in `audit_log` con lo strumento. I ruoli sono letti di nuovo a
ogni chiamata, con il metodo d'accesso del consenso: chi non è più docente chiude anche lo
strumento.

## Non ancora fatto

| Voce                                                                       | Perché conta                                     |
|----------------------------------------------------------------------------|--------------------------------------------------|
| Avvio di iam-proxy-italia in locale (procedura sopra, preparata)           | il lato SAML non è mai stato provato (l'OIDC sì, con il provider finto) |
| Distinguere SPID da CIE dietro un unico proxy                              | oggi il provider si chiama `spid`; la scelta avviene sulla pagina del proxy |
| Nomi dei claim del codice fiscale confermati sulla configurazione del proxy | `taxCodeFromClaims()` prova i nomi più probabili |
| Recupero password via email                                                | oggi la password nuova arriva solo con un invito della scuola |
| Spegnere il secondo fattore di chi ha perso telefono e codici               | oggi lo fa solo chi gestisce il database (SEC-4) |
| Passkey (WebAuthn) come secondo fattore                                     | più comoda del TOTP; plugin a parte di Better Auth |
