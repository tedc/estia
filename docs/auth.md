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
| `register.admin`  | gestire il registro: struttura, studenti, iscrizioni; leggere tutte le classi |
| `register.read`   | leggere il registro della scuola (struttura, persone, studenti)           |
| `staff.admin`     | personale: assenze del personale, disponibilità, banca delle ore          |
| `presidenza`      | supplenze, ritardi e uscite, permessi permanenti, cruscotti               |
| `teaching`        | cattedre e registro delle proprie classi                                  |
| `staff.member`    | membro del personale: può entrare anche con la password della scuola      |
| `civics.overview` | monte ore di Educazione civica di tutte le classi (solo i totali)         |
| `students.special` | dati particolari (PEI, PDP, PFI e GLO, salute, provvedimenti, religione, esoneri): presidenza, segreteria, ufficio alunni; mai il DSGA |
| `register.override` | scrivere nel registro di ogni classe (voti, note, verifiche, lezioni), annullare gli atti degli altri, deroghe, presiedere ogni consiglio: solo la presidenza (SEC-7) |
| `audit.read`      | consultare il registro delle azioni (`GET /audit-log`) e gli accessi delle persone della scuola (`GET /access-log`): la presidenza; ogni consultazione resta in `audit_log` |

| Ruolo                                  | Valore                     | Capacità                                                         |
|----------------------------------------|----------------------------|------------------------------------------------------------------|
| Dirigente scolastico                   | `principal`                | register.admin, register.read, register.override, staff.admin, presidenza, staff.member |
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

**Gli atti dei docenti e del consiglio (SEC-7).** `register.admin` legge il registro di ogni classe
ma non scrive gli atti dei docenti: voti, note, verifiche e lezioni li scrive chi ha una cattedra
nella classe (o la supplenza del giorno, per ciò che non è di una materia) e la presidenza
(`requireClassRegisterWrite`). Scrutini, esiti, deroghe, certificazione delle competenze e
approvazione dei piani li fa chi presiede il consiglio: il coordinatore della classe o la presidenza
(`requireCouncilChair`). L'appello, i ritardi e le uscite al banco, le giustificazioni portate su
carta e la trascrizione delle firme di carta del consiglio (HYB-7, `requireCouncilPaperRecorder`)
restano anche alla segreteria, con chi ha firmato e la data. Gli atti di un altro li annulla chi li
ha registrati, la presidenza e gli uffici che la scuola sceglie (`annulOthersRoles` di
`/school/register-settings`, fra `secretary`, `dsga`, `admin_assistant_students`; all'inizio
nessuno).

**Anagrafe e assenze solo a chi serve (SEC-9).** `GET /students`, `GET /members` e
`GET /classes/:id/enrollments` sono interi per chi gestisce il registro; un docente legge gli studenti
e le famiglie delle classi di cui tiene il registro oggi (cattedra o supplenza del giorno) e il
personale; senza cattedre riceve un elenco vuoto o 403 `not_your_class`. I membri di un gruppo di
studio li legge per intero chi insegna nel gruppo, gli altri docenti solo quelli delle loro classi.
La webapp carica `/staff-members` per i docenti al posto di `/members`. Le assenze di una classe
(`GET /classes/:id/attendance`) si leggono giorno per giorno: le date delle cattedre del docente, il
giorno di ogni sua supplenza; mai le assenze di una classe in cui lo studente stava prima.

**Una persona, più scuole (SEC-8).** L'account è unico sulla piattaforma (un genitore con figli in
due scuole), ma una scuola non scopre nulla delle altre. `POST /members` risponde allo stesso modo
che l'email esista o no, non confronta il codice fiscale con quello dell'account esistente e non lo
cambia; il nome mostrato negli elenchi è quello che la scuola ha scritto (`memberships.display_name`).
Se l'account esisteva già e non ha ruoli in vigore nella scuola, il ruolo è un **invito**
(`memberships.invited_at`): non vale finché la persona, dopo l'accesso, non lo accetta da
`GET /me/invitations` (`POST /me/invitations/:id/accept` o `…/decline`), e la scelta della scuola
nella webapp li mostra per primi. Un account creato ora dalla scuola, o una persona che è già nella
scuola, ha il ruolo subito. Così anche il collegamento dell'account dello studente e il passaggio di
consegne del dirigente; l'assunzione da graduatoria no, perché la persona ha accettato la
convocazione. Un codice fiscale che un altro account ha già non si scrive sull'account nuovo.

**Le proprie presenze (SEC-14).** Nessuno registra per sé una timbratura, la chiusura del mese o
una voce della banca delle ore, né le annulla: risposta 400 `own_record`. La scuola può permetterlo
(`selfRecording` di `/school/staff-attendance-settings`, all'inizio no, e lo cambia solo la presidenza).
Nell'importazione del rilevatore le righe di chi importa restano fuori, fra gli errori di riga.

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
- **Registro degli accessi** (SEC-11, `apps/api/src/auth/access-log.ts`): gli hook di Better Auth
  scrivono in `access_log`, con la connessione `registro_auth` e solo in aggiunta, gli accessi
  riusciti (`sign_in`, con il metodo; con il secondo fattore quando entra il codice) e falliti
  (`sign_in_failed`: password, codice del secondo fattore, SPID/CIE), le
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
- **La sessione sta solo nel cookie** (`better-auth.session_token`, `HttpOnly`, `Secure` in
  produzione): l'API toglie ogni `token` dai corpi JSON di `/api/auth/*`, a qualsiasi profondità,
  anche dentro gli elenchi (`withoutSessionToken` in `apps/api/src/auth/routes.ts`). Un client che
  non è un browser (script, app) legge il cookie dall'intestazione `set-cookie` del login e lo
  rimanda nell'intestazione `cookie`.
- **Solo gli endpoint di Better Auth che servono** (SEC-6, `AUTH_ROUTES` in
  `apps/api/src/auth/routes.ts`): `POST sign-in/email`, `POST sign-in/social` e `POST sign-in/oauth2`,
  il ritorno `callback/{spid,cie}` (e `oauth2/callback/…`), `POST sign-out`, `GET get-session`,
  `POST request-password-reset`, `GET reset-password/:token`, `POST reset-password`,
  `POST change-password` (la propria password, scrivendo la vecchia), `GET error`,
  e il secondo fattore (SEC-4): `POST two-factor/verify-totp`, `verify-backup-code`, `enable`,
  `disable`, `get-totp-uri`, `generate-backup-codes`.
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
  al minuto, e altrettante scelte della password dal link; 20 richieste di reset ogni 15 minuti; i codici del secondo fattore `SIGN_IN_RATE_LIMIT` al minuto per percorso) con le finestre in `auth_rate_limits`,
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
- **Password scelte prima da un amministratore**: la migrazione `0291_sec_identity_grants.sql`
  le marca (`auth_accounts.password_invalidated_at`) e da allora non aprono più sessioni. Chi
  scrive la password giusta riceve `403 PASSWORD_RESET_REQUIRED` con un messaggio che dice di
  chiedere un nuovo invito; chi la sbaglia riceve la solita risposta, così il controllo non dice
  niente a chi non la conosce. Scegliere la password dall'invito toglie il segno (`password.set`
  in `audit_log`); lo toglie anche `POST /api/auth/change-password` fatto dalla persona in una
  sua sessione SPID o CIE, scrivendo quella vecchia. Come si riconoscono e perché: `docs/decisions.md` (20/11/2026).
- **Una persona già registrata altrove**: quando una scuola aggiunge un account che esisteva già e
  non aveva ruoli in quella scuola, il ruolo resta un invito finché la persona non lo accetta
  (`GET /me/invitations`, SEC-8), e la persona riceve per email un avviso (`account_notice`, mai
  una preferenza): chi non se lo aspettava chiama la segreteria. La risposta e `member.add` non
  dicono alla scuola che l'account esisteva.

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
- **Uscire spegne le notifiche push del dispositivo** (SEC-20): prima di chiudere la sessione la
  webapp legge l'iscrizione push del browser, chiama `POST /me/push-subscriptions/remove` con il
  suo endpoint e poi `unsubscribe()` (`apps/web/src/lib/push-device.ts`). Il browser si disiscrive
  anche se il registro non risponde (offline, errore, oltre 3 secondi): il servizio push dimentica
  l'endpoint e il primo invio del registro, con 404/410, chiude l'iscrizione anche lì. Senza
  iscrizione esce come prima; ogni passo rinuncia dopo 3 secondi. Un tablet di famiglia o un PC di
  laboratorio non riceve più le notifiche di chi è uscito. Chi non ha più un'iscrizione in vigore
  nella scuola (`memberships`, le stesse date di `SchoolContextGuard`) non riceve push: alla prima
  che gli spetterebbe il worker revoca i suoi browser con `revoked_reason = 'access_ended'`.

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
  `POST /members` (`taxCode`) e nell'account dello studente da `students.tax_code`
  (`POST /students/:id/account`) solo su un account **nuovo** e solo se nessun altro lo ha, senza
  errori che direbbero alla scuola che l'email o il codice esistono (SEC-8); per un membro in
  vigore che ne è senza, con `POST /members/:userId/tax-code`. Questo lo scrive solo una scuola
  che è l'unica della persona, contando anche gli inviti aperti altrove
  (`422 tax_code_other_school`), mai sopra un codice già presente (`422 tax_code_mismatch`) né con
  il codice di un'altra persona (`422 tax_code_in_use`); la persona riceve un avviso per email
  (`account_notice`) e la scuola ha `member.tax_code_add` in `audit_log`.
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
| Nuova autenticazione sul posto per le azioni delicate                      | oggi si esce e si rientra (`recent_sign_in_required`) |
