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
| `audit.read`      | consultare il registro delle azioni (`GET /audit-log`) e gli accessi delle persone della scuola (`GET /access-log`): la presidenza; ogni consultazione resta in `audit_log` |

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
- **Registro degli accessi** (SEC-11, `apps/api/src/auth/access-log.ts`): gli hook di Better Auth
  scrivono in `access_log`, con la connessione `registro_auth` e solo in aggiunta, gli accessi
  riusciti (`sign_in`, con il metodo) e falliti (`sign_in_failed`, password o SPID/CIE), le
  identità SPID o CIE collegate (`identity_linked`), le password scelte dal link o cambiate
  (`password_set`), i link per la password chiesti (`password_link_requested`) e le uscite
  (`sign_out`, anche la revoca di una sessione; non la scadenza). Mai l'email in chiaro: un
  HMAC-SHA256 con `AUTH_SECRET` (cambiare il segreto rompe il legame tra righe vecchie e nuove).
  L'indirizzo è quello che Fastify ricava (`request.ip`, secondo `TRUST_PROXY`), passato a Better
  Auth nell'intestazione interna `x-registro-client-ip`; quella mandata dal client viene tolta.
  Una scrittura fallita finisce nel log senza dati personali e non blocca l'accesso. La presidenza
  vede, con `GET /access-log`, solo le righe delle persone con un'appartenenza alla propria scuola
  valida nel giorno (italiano) dell'evento (policy RLS): mai gli accessi di chi è arrivato dopo o se
  n'è andato, per esempio un supplente passato a un'altra scuola. Chi ha appartenenze in due scuole
  nello stesso periodo è visto da entrambe, perché l'accesso avviene prima di scegliere la scuola.
  I tentativi su un'email di nessuno restano fuori da ogni scuola.
- **La sessione sta solo nel cookie** (`better-auth.session_token`, `HttpOnly`): l'API toglie il
  token dai corpi JSON di `/api/auth/*` (`token`, `session.token`; `withoutSessionToken` in
  `apps/api/src/auth/routes.ts`). Un client che non è un browser (script, app) legge il cookie
  dall'intestazione `set-cookie` del login e lo rimanda nell'intestazione `cookie`.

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
| Secondo fattore per i ruoli amministrativi                                 | `docs/security.md`                               |
