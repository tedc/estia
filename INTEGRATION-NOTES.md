# Note per l'integrazione: CONF-3 (modalità di notifica predefinite della scuola)

Ramo card/conf-3. Nessuna migrazione generata: va generata dall'integratore, una per volta.

## Migrazione

Schema Drizzle cambiato: `schoolNotificationDefaults` in `packages/db/src/schema/notifications.ts`.
Generare con `pnpm --filter @registro/db db:generate` (rivedere l'SQL), poi una migrazione a mano per RLS e grant.

### Tabella (generata da drizzle-kit, attesa così)

```sql
CREATE TABLE "school_notification_defaults" (
	"school_id" text NOT NULL,
	"kind" "notification_kind" NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"mode" "notification_mode" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_notification_defaults_school_id_kind_channel_pk" PRIMARY KEY("school_id","kind","channel")
);
--> statement-breakpoint
ALTER TABLE "school_notification_defaults" ADD CONSTRAINT "school_notification_defaults_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;
```

### RLS e grant (a mano, come `0142_availability_types_rls.sql`)

```sql
-- RLS and grants for the school's notification defaults (CONF-3): one row per kind and channel
-- the school decided, changed in place (every change is in audit_log), never deleted: without a
-- row the register's suggestion applies.
SELECT registro_enable_tenant_rls('school_notification_defaults'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON school_notification_defaults TO registro_app;--> statement-breakpoint
GRANT UPDATE (mode, updated_at) ON school_notification_defaults TO registro_app;
```

Nessun dato da migrare: senza righe vale il comportamento di oggi (`DEFAULT_NOTIFICATION_MODES` e
`KIND_DEFAULT_MODES`). Il salvataggio usa `INSERT … ON CONFLICT DO UPDATE SET mode, updated_at`:
servono `INSERT` e `UPDATE (mode, updated_at)`, non `DELETE`.

## Test da far girare con il database

- `packages/db/src/school-notification-defaults.test.ts` (RLS, chiave, niente `DELETE`).
- `apps/api/src/notifications/school-notification-defaults.e2e.test.ts` (lettura del personale,
  scrittura della presidenza, audit, effetto su `/me/notification-preferences` e sulla coda).
- `apps/api/src/notifications/notifications.e2e.test.ts` (invariato, deve restare verde).
- Web: `apps/web/e2e/admin.e2e.ts` › «calendario e parametri» (cambia e ripristina assenze per email).

## Voce per `docs/decisions.md`

```markdown
### 2026-11-08 — Le notifiche di chi non ha scelto le decide la scuola (CONF-3)

Fino a oggi il modo di una notifica era la scelta della persona o, in mancanza, una costante del
registro (push subito, email nel riepilogo; la supplenza subito su entrambi). Una scuola però può
volere, per esempio, che assenze e ritardi arrivino subito alle famiglie per email. Ora l'ordine è:
la scelta della persona, poi quella della scuola (`school_notification_defaults`, una riga per tipo
e canale, con RLS), poi il suggerimento del registro. `effectiveMode` e `preferenceMatrix` ricevono
la scelta della scuola come parametro; le costanti restano solo come suggerimento iniziale
(`registerDefaultMode`). La presidenza la cambia da «Parametri della scuola» con
`POST school/notification-defaults`; ogni modifica finisce in `audit_log`
(`school.notification_defaults`). L'invito non è una scelta e resta fuori. Le righe si cambiano,
non si cancellano: per tornare al suggerimento si salva il modo suggerito.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — CONF-3: la scuola sceglie come avvisa chi non ha scelto. Tabella `school_notification_defaults` (RLS), `effectiveMode`/`preferenceMatrix` con la scelta della scuola come parametro, `GET/POST school/notification-defaults` (presidenza, in `audit_log`), blocco «Notifiche alle persone» in Parametri con ritorno ai suggerimenti. Test: dominio +2, db 1, e2e API 3, e2e web 1 passo. Da fare: migrazione (SQL qui sopra) e gli e2e con il database.
```

## `docs/gaps.md`

Segnare CONF-3 come fatta.

## Aperto

- La schermata salva a ogni scelta (come «Notifiche» della persona); il ritorno ai suggerimenti
  scrive le righe con il modo suggerito invece di cancellarle (le righe non si cancellano).
- Il canale dell'invito resta fisso (email subito): non è una preferenza.
- Se in futuro cambia il suggerimento del registro, le scuole che hanno salvato quel modo
  restano sulla loro scelta (è voluto).
