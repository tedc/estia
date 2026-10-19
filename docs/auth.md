# Accesso: password, SPID, CIE

## Regola

| Ruolo                                  | Password | SPID | CIE |
|----------------------------------------|----------|------|-----|
| Dirigente, vicepreside, docente, coordinatore, segreteria | sì | sì | sì |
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
- **Adesione**: SPID tramite AgID (la scuola come PA, o tramite un soggetto aggregatore); CIE
  tramite la federazione del Ministero dell'Interno. Va fatta prima della scuola pilota.

## Non ancora fatto

| Voce                                                                       | Perché conta                                     |
|----------------------------------------------------------------------------|--------------------------------------------------|
| Prova completa con iam-proxy-italia e il validatore SPID in docker         | il codice SPID/CIE oggi non è mai stato eseguito |
| Nomi dei claim del codice fiscale confermati sulla configurazione del proxy | `taxCodeFromClaims()` prova i nomi più probabili |
| Collegamento al profilo per **codice fiscale**, non solo per email         | oggi un'identità SPID si collega all'utente con la stessa email |
| Pagine di accesso nella webapp, con i pulsanti SPID e CIE secondo le linee guida | oggi si entra solo dall'API                 |
| Recupero password via email                                                | serve un servizio di invio email                 |
| Secondo fattore per i ruoli amministrativi                                 | `docs/security.md`                               |
