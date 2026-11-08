# CONF-9: preavviso di convocazione per tipo di organo

Ramo «card/conf-9». Scelta: una mappa per tipo su `schools` (non una colonna su
`collegial_bodies`): i regolamenti fissano il preavviso per tipo di organo, e con una colonna per
organo andrebbe ripetuto su ogni consiglio di classe di ogni anno.

## SQL da generare (una migrazione, dopo l'ultima unita)

Schema già cambiato in `packages/db/src/schema/schools.ts`; generare con `pnpm db:generate` e
controllare che il SQL sia questo:

```sql
ALTER TABLE "schools" ADD COLUMN "convocation_notice_by_kind" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_convocation_notice_by_kind_check" CHECK (jsonb_typeof("schools"."convocation_notice_by_kind") = 'object');
```

Grant (migrazione a mano, come `0142_availability_types_rls.sql`; `schools` ha già la RLS e la
`SELECT` di tabella per `registro_app`):

```sql
-- The notice of the regulations by kind of body (CONF-9): changed by the presidenza, every
-- change in audit_log; a kind left out uses convocation_notice_days.
GRANT UPDATE (convocation_notice_by_kind) ON schools TO registro_app;
```

Nessuna tabella nuova, quindi niente `registro_enable_tenant_rls` né test RLS nuovo.

## Voce per `docs/decisions.md`

```md
### 2026-11-08: il preavviso di convocazione si sceglie per tipo di organo (CONF-9)

Un solo preavviso per la scuola non bastava: i regolamenti ne fissano spesso uno per organo
(sette giorni per il consiglio d'istituto, cinque per il collegio, meno per i consigli di
classe). La scuola tiene il suo preavviso (`schools.convocation_notice_days`) e ne aggiunge uno
per tipo di organo dove il regolamento ne fissa un altro (`schools.convocation_notice_by_kind`,
una mappa `{"school_council": 7}`); un tipo assente usa quello della scuola. Scartata la colonna
`collegial_bodies.notice_days`: andrebbe ripetuta su ogni consiglio di classe di ogni anno. Il
dominio sceglie il preavviso (`noticeDaysFor`) e lo passa a `checkConvocation`; la presidenza lo
cambia in «Parametri della scuola» (`GET/POST school/convocation-settings`), ogni modifica in
`audit_log` (`school.convocation_settings`). Un tipo che il registro non conosce più si ignora.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 · CONF-9: preavviso di convocazione per tipo di organo (`schools.convocation_notice_by_kind`, `GET/POST school/convocation-settings`, `noticeDaysFor` nel dominio, blocco in «Parametri della scuola»); test del dominio, e2e dell'API e della web scritti (da lanciare con il database); serve la migrazione con il grant.
```

## Da fare all'integrazione

- Generare la migrazione e il grant sopra, poi lanciare
  `apps/api/src/school-settings/criteria.e2e.test.ts` (test «applies the notice the regulations
  set for a kind of body») e l'e2e della web `apps/web/e2e/admin.e2e.ts` («calendario e
  parametri»).
- `docs/gaps.md`: togliere CONF-9 dalle schede aperte.
- Aperto: il modulo di convocazione in `organi` dice ancora «meno preavviso di quello della
  scuola»; potrebbe mostrare i giorni del tipo di organo leggendo `GET school/convocation-settings`.
