# SEC-13 — Intestazioni di sicurezza su web e API

- Priorità: P1
- Area: Sicurezza › Configurazione web
- Livello: facile
- Chi: —
- File: la configurazione di Next `apps/web/next.config.ts` (nessun `headers()`, `poweredByHeader` attivo), la
  pagina di accesso `apps/web/src/app/accedi/page.tsx` (riga 106, il `<form>` senza `method`), gli hook di
  Fastify `apps/api/src/main.ts` (righe 36-61), `docs/deploy.md`
- Esempio: gli scaricamenti dei file, che già mandano `nosniff` e `no-store`
  (`apps/api/src/attachments/attachments.controller.ts`)
- Controllo: e2e della webapp che legge le intestazioni di `/`, `/accedi` e `/collega`, e dell'API su
  `/me`; `curl -sI` su web e API in sviluppo; poi `pnpm check` e `pnpm build`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B1, B7, B8). Né la
webapp né l'API mandano CSP, `frame-ancestors`, `X-Frame-Options`, HSTS, `nosniff` sulle pagine e sul
JSON, `Referrer-Policy`; la webapp dichiara `X-Powered-By: Next.js`. Il cookie `SameSite=Lax` limita
l'incorniciatura da altri siti, ma manca una seconda difesa contro un XSS. Le risposte JSON con dati dei
minori non hanno `Cache-Control: no-store` e possono restare nella cache dei PC condivisi. Il modulo di
`/accedi`, inviato prima che React sia pronto, va in GET e mette la password nell'indirizzo.

Fatto quando:

1. La webapp manda su ogni percorso: CSP con `frame-ancestors 'none'`, `object-src 'none'`,
   `base-uri 'none'`, `form-action 'self'` e `connect-src` verso l'API; `X-Frame-Options: DENY`;
   `X-Content-Type-Options: nosniff`; `Referrer-Policy` (`no-referrer` almeno su `/scegli-password` e
   sulla conferma della MAD); `Permissions-Policy`; HSTS in produzione. `poweredByHeader: false`.
2. L'API manda `nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: default-src 'none';
   frame-ancestors 'none'` (più larga per `/docs`), `Referrer-Policy: no-referrer`, e
   `Cache-Control: no-store` quando la rotta non è `/public/*` e il gestore non ne ha messo un altro.
3. Il modulo di `/accedi` ha `method="post"` e il pulsante resta disattivo finché la pagina non è pronta;
   un eventuale parametro `password` nell'indirizzo viene tolto al caricamento.
4. `docs/deploy.md` chiede HSTS al proxy.

## Stato (20/11, gruppo «session»)

1. Fatto: `apps/web/src/proxy.ts` con nonce per richiesta e `apps/web/src/lib/security-headers.ts`;
   il layout radice aspetta la richiesta (`connection()`); `poweredByHeader: false`.
2. Fatto: `apps/api/src/common/security-headers.ts` e `no-store` in `apps/api/src/main.ts`.
3. Fatto: `/accedi`, `/scegli-password` e i moduli della MAD con `method="post"`; i pulsanti di
   `/accedi` e `/scegli-password` restano spenti finché React non è pronto; `email`, `password` e
   `repeat` tolti dall'indirizzo al caricamento (`apps/web/src/components/use-hydrated.ts`).
4. Fatto: `docs/deploy.md` chiede HSTS al proxy.

Test: `apps/web/src/lib/security-headers.test.ts`, `apps/web/e2e/security.e2e.ts`,
`apps/api/src/common/security-headers.e2e.test.ts`. Resta all'umano: `curl -sI` sull'installazione
vera.
