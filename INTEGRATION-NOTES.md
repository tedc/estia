# NOT-3 — note per l'integrazione

Branch card/not-3. Nessuna migrazione generata (vincolo del compito): lo schema Drizzle è già
aggiornato in `packages/db/src/schema/notifications.ts` (`pushSubscriptions`) e
`packages/db/src/schema/schools.ts` (`pushDetail`). Generare con `drizzle-kit generate` e
confrontare con l'SQL qui sotto; poi la migrazione RLS a mano.

## SQL atteso

`0192_push_subscriptions.sql` (generata):

```sql
CREATE TABLE "push_subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_reason" text,
	CONSTRAINT "push_subscriptions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "push_subscriptions_endpoint_check" CHECK ("push_subscriptions"."endpoint" like 'https://%' and length("push_subscriptions"."endpoint") <= 1024 and length("push_subscriptions"."p256dh") between 80 and 100 and length("push_subscriptions"."auth") between 16 and 32),
	CONSTRAINT "push_subscriptions_revoked_check" CHECK (("push_subscriptions"."revoked_at" is null and "push_subscriptions"."revoked_reason" is null) or ("push_subscriptions"."revoked_at" is not null and "push_subscriptions"."revoked_reason" in ('user', 'expired', 'replaced')))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "push_detail" text DEFAULT 'kind' NOT NULL;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_live_endpoint_unique" ON "push_subscriptions" USING btree ("school_id","endpoint") WHERE "push_subscriptions"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_push_detail_check" CHECK ("schools"."push_detail" in ('kind', 'generic'));
```

`0193_push_subscriptions_rls.sql` (a mano, come 0142):

```sql
-- RLS and grants for the browsers subscribed to push (0192): not an act, but ended in place
-- (revoked_at, revoked_reason), never deleted; endpoint and keys never change. What a push says
-- is a column of schools.
SELECT registro_enable_tenant_rls('push_subscriptions'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON push_subscriptions TO registro_app;--> statement-breakpoint
GRANT UPDATE (revoked_at, revoked_reason) ON push_subscriptions TO registro_app;--> statement-breakpoint
GRANT UPDATE (push_detail) ON schools TO registro_app;
```

Test da far girare con il database: `packages/db/src/push-subscriptions.test.ts`,
`apps/api/src/push/push.e2e.test.ts`, la riga `push-settings` in
`apps/api/src/school-settings/criteria.e2e.test.ts`, e in `apps/web/e2e/admin.e2e.ts` il test
«parametri: la presidenza sceglie che cosa dice una notifica push…».

## Voce per docs/decisions.md

```markdown
## 2026-11-08: notifiche push con Web Push scritto da noi, testo scelto dalla scuola

**Decisione.** Il worker manda il canale push con Web Push (`apps/api/src/worker/web-push.ts`)
scritto sulla crittografia di Node, senza dipendenze nuove come per l'SMTP: payload cifrato per il
browser (RFC 8291, `aes128gcm`, provato byte per byte con l'esempio dell'RFC) e server identificato
con VAPID (RFC 8292, JWT ES256 di 12 ore). Chiavi in `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT` (tutte o nessuna, controllate all'avvio; `pnpm --filter @registro/api vapid-keys`
le genera); senza chiavi il push resta al log. I browser stanno in `push_subscriptions` (0192/0193),
salvati da `POST /me/push-subscriptions`: una riga viva per endpoint e scuola, così un browser
passato a un'altra persona smette di ricevere le notifiche della prima (`replaced`); il servizio
che risponde 404/410 chiude la riga (`expired`); mai cancellate. Il worker scrive solo ai servizi
push dei browser (`PUSH_SERVICE_HOSTS`, default Google, Mozilla, Apple, Microsoft), https sulla
443, senza seguire redirect: una sottoscrizione la manda chi ha fatto l'accesso, e il worker non
deve diventare un modo per chiamare indirizzi interni. Chi non ha un browser attivo: la notifica
push è `skipped` (`no_push_subscription`), non `failed`. L'invito non va mai in push (il
collegamento resta nell'email). Il messaggio dice al più il tipo di novità, mai l'atto; che cosa
dice lo sceglie la scuola (`schools.push_detail`, `GET/POST school/push-settings`): `kind`
(«Un nuovo voto sul registro», default, come l'oggetto dell'email) o `generic` («C'è una novità
per te sul registro»). La supplenza parte con urgenza alta; TTL di un giorno. Il service worker
(`apps/web/public/sw.js`) mostra solo la notifica, senza cache. Chiude NOT-3.
**Da decidere.** Se il default debba essere `generic` per i telefoni condivisi in famiglia; se
serve un'informativa specifica: l'endpoint passa per i server del fornitore del browser (Google,
Apple, Mozilla, Microsoft, anche fuori dall'UE) che vedono solo che arriva un messaggio cifrato.
```

## Riga per docs/devlog.md

```markdown
- 2026-11-08 — NOT-3: notifiche push con Web Push senza dipendenze (RFC 8291 provata con l'esempio dell'RFC, VAPID RFC 8292), browser in `push_subscriptions` (`/me/push-subscriptions`), solo verso i servizi push noti, testo scelto dalla scuola (`GET/POST school/push-settings`, default il tipo di novità), `apps/web/public/sw.js` e attivazione dalla pagina Notifiche. Test: dominio 2, worker 13 (cifratura, VAPID, trasporto con driver finto), configurazione 1, e2e API 5 e db 2 da far girare con il database, e2e web 1. Migrazioni 0192-0193 da generare. Resta: provarlo su un telefono vero (Android e iPhone con l'app sulla Home).
```

## Da verificare

- **Default del testo** (`kind`): sul telefono bloccato si legge «Un nuovo voto sul registro». È
  lo stesso livello dell'oggetto dell'email, ma un telefono è visto da più persone. Valutare con la
  persona incaricata della protezione dei dati se il default debba essere `generic`.
- **Informativa privacy**: i servizi push (Google FCM, Apple, Mozilla, Microsoft WNS) ricevono
  l'endpoint e un messaggio cifrato; possono trattare dati fuori dall'UE. Da dichiarare in
  `docs/compliance/` e nell'informativa per le famiglie.
- **Elenco dei servizi push** (`DEFAULT_PUSH_SERVICE_HOSTS` in `packages/domain/src/notifications.ts`):
  verificato a memoria (fcm.googleapis.com, *.push.services.mozilla.com, *.push.apple.com,
  *.notify.windows.com); da confermare con i browser reali prima del rilascio.
- **Prova reale**: nessun browser vero è stato usato in questa sessione. Provare in sviluppo su
  `localhost` con Chrome e Firefox, e su iPhone (iOS 16.4+, solo con il registro aggiunto alla Home).
- `onlySchools`/digest: il riepilogo push usa lo stesso trasporto; non c'è un e2e del riepilogo
  push con il database (c'è il test unitario in `apps/api/src/worker/push.test.ts`).

## Altro

- `NOTIFICATION_HEADLINES` è passato da `apps/api/src/worker/email.ts` a
  `packages/domain/src/notifications.ts`: email e push leggono le stesse frasi.
- `NotificationTransport.send` ora può rispondere `{ skipped: motivo }`: la riga diventa `skipped`
  con `last_error` = motivo, senza nuovi tentativi (`apps/api/src/worker/deliver.ts`).
- Nuove variabili in `.env.example`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
  `PUSH_SERVICE_HOSTS`. Da aggiungere anche in `docs/deploy.md` se elenca le variabili.
