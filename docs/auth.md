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

- **Better Auth** (`apps/api/src/auth/auth.ts`) gestisce password, sessioni e provider OIDC.
  Iscrizione libera disattivata: le persone le aggiunge la scuola (`createPasswordUser()` in
  `apps/api/src/auth/accounts.ts`). Password di almeno 12 caratteri.
- **Ruolo `registro_auth`**: il login avviene prima di sapere la scuola, quindi non può passare
  dalle policy per scuola. `registro_auth` vede solo `users` e le tabelle `auth_*`; nessun dato
  scolastico (dimostrato in `packages/db/src/core-model.test.ts`).
- **Metodo di accesso nella sessione**: un hook di Better Auth scrive `sign_in_method` quando la
  sessione nasce; un metodo sconosciuto fa fallire il login invece di essere indovinato.
- **Scuola per richiesta**: header `X-School-Id`. `SchoolContextGuard`
  (`apps/api/src/school-context/school-context.guard.ts`) legge i ruoli sotto RLS e risponde
  `401 not_signed_in`, `400 school_required`, `403 not_a_member` o
  `403 sign_in_method_not_allowed`.
- **Regola della scuola**: la presidenza può togliere la password della scuola a dei ruoli del
  personale (`POST /school/sign-in-settings`, colonna `schools.password_disabled_roles`): per loro
  solo SPID o CIE. Una scuola toglie metodi, non ne aggiunge (le famiglie non hanno mai una
  password), e non può chiudere fuori la sessione con cui la presidenza sta operando
  (`422 locks_yourself_out`). `GET /me` mostra ancora i ruoli secondo le regole di default.
- **La sessione sta solo nel cookie** (`better-auth.session_token`, `HttpOnly`, `Secure` in
  produzione): l'API toglie ogni `token` dai corpi JSON di `/api/auth/*`, a qualsiasi profondità,
  anche dentro gli elenchi (`withoutSessionToken` in `apps/api/src/auth/routes.ts`). Un client che
  non è un browser (script, app) legge il cookie dall'intestazione `set-cookie` del login e lo
  rimanda nell'intestazione `cookie`.
- **Solo gli endpoint di Better Auth che servono** (SEC-6, `AUTH_ROUTES` in
  `apps/api/src/auth/routes.ts`): `POST sign-in/email`, `POST sign-in/social` e `POST sign-in/oauth2`,
  il ritorno `callback/{spid,cie}` (e `oauth2/callback/…`), `POST sign-out`, `GET get-session`,
  `POST request-password-reset`, `GET reset-password/:token`, `POST reset-password`, `GET error`.
  Tutto il resto (`update-user`, `list-sessions`, `change-email`, `delete-user`, …) risponde
  `404 not_found`. Il nome mostrato lo cambia la segreteria (`POST members/:userId/display-name`
  con `displayName` e `reason`, in `audit_log` come `member.display_name_change`); messaggi e
  circolari tengono il nome dell'autore di quando sono stati scritti (`author_name`, fissato dal
  database all'inserimento).
- **Durata delle sessioni** (SEC-5): una sessione vale `SESSION_MAX_HOURS` ore dall'accesso (12),
  usata o no, e non si allunga con l'uso (`disableSessionRefresh`). L'inattività che la chiude
  prima è un parametro della scuola (`GET`/`POST school/session-settings`, `idleMinutes`, 60
  all'inizio): `SchoolContextGuard` tiene l'ultimo uso in `auth_sessions.updated_at` (al minuto) e
  oltre il limite chiude la sessione con `401 session_expired`. Le azioni delicate (metodi di
  accesso della scuola, ruoli con poteri, passaggio di consegne della presidenza, e gli stessi
  parametri delle sessioni, perché una sessione vecchia non allarghi prima `freshMinutes`) vogliono
  un accesso degli ultimi `freshMinutes` (15): altrimenti `403 recent_sign_in_required`.
- **Uscire da tutto** (SEC-5): una nuova password chiude ogni sessione aperta
  (`revokeSessionsOnPasswordReset`); `GET me/sessions` elenca i miei dispositivi (senza token) e
  `POST me/sessions/close` (`keepCurrent`) mi fa uscire da tutti o dagli altri; la presidenza
  chiude tutte le sessioni di un membro con `POST members/:userId/sessions/close` (`reason`, in
  `audit_log` come `member.sessions_close`, funzione `registro_revoke_member_sessions`); quando
  finisce l'ultima iscrizione di una persona in ogni scuola, al primo uso le sue sessioni si
  chiudono.
- **Limiti ai tentativi** (SEC-3): Better Auth limita per indirizzo (`SIGN_IN_RATE_LIMIT` accessi
  al minuto, e altrettante scelte della password dal link; 20 richieste di reset ogni 15 minuti) con le finestre in `auth_rate_limits`,
  condivise da tutte le istanze; l'indirizzo è quello che vede Fastify dopo `TRUST_PROXY` (il ponte
  toglie `X-Forwarded-For` e simili mandati dal client), gli IPv6 contano per /64. Ogni
  controllo del ponte legge il percorso già normalizzato (`authPath`: `/./`, `/%2e/`, `/x/../`), lo
  stesso che riceve Better Auth, e il limitatore pubblico legge la rotta trovata da Fastify, non
  l'indirizzo scritto (`/%70ublic/…` conta come `/public/…`). In più un
  contatore per account (`auth_sign_in_failures`, per email scritta, che esista o no): dopo
  `lockoutThreshold` password sbagliate (5) l'account aspetta `lockoutSeconds` (60), il doppio a
  ogni errore successivo, al massimo un giorno, da qualsiasi indirizzo (`429 sign_in_locked` con
  `Retry-After`); la persona e i ruoli scelti dalla scuola (`lockoutNoticeRoles`, la segreteria
  all'inizio) ricevono la notifica `sign_in_lockout`. Chi è in più scuole ha la scelta più severa.
  Il tentativo si conta prima di provare la password, sotto il blocco della riga dell'account
  (`SignInLockout.begin`): tentativi mandati tutti insieme non passano oltre la soglia; la password
  giusta azzera il contatore, una risposta che non è né giusta né sbagliata restituisce il tentativo.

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
  `normalizeTaxCode()` (`packages/domain/src/tax-code.ts`) li riporta alla stessa forma e lo
  salva in `users.tax_code`.
- **Chi entra**: un'identità SPID o CIE trova la persona registrata dalla scuola per codice
  fiscale, e solo se nessuno ha quel codice per email (`matchIdentity`,
  `apps/api/src/auth/identity.ts`). Nessun utente nasce da un'identità (`disableSignUp`); un
  codice fiscale che contraddice quello della persona con la stessa email è rifiutato
  (`tax_code_mismatch`). Da provare dal vivo con AUTH-1.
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
vale due volte. Non prova il lato SAML del proxy verso gli IdP (AUTH-1) né l'adesione (AUTH-4).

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
| Collegamento al profilo per **codice fiscale**, non solo per email         | oggi un'identità SPID si collega all'utente con la stessa email |
| Recupero password via email                                                | serve un servizio di invio email                 |
| Secondo fattore per i ruoli amministrativi                                 | `docs/security.md`, SEC-4                        |
| Nuova autenticazione sul posto per le azioni delicate                      | oggi si esce e si rientra (`recent_sign_in_required`) |
