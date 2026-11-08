# MEE-3 — note per l'integrazione

Branch card/mee-3. Nessuna migrazione generata (vietato in questo worktree): va generata da chi
integra con `pnpm --filter @registro/db db:generate` dallo schema Drizzle già modificato
(`packages/db/src/schema/meetings.ts`, `notifications.ts`, `schools.ts`), confrontando il SQL
prodotto con quello qui sotto. Numeri suggeriti: `0167_online_meetings.sql` e
`0168_online_meetings_rls.sql` (l'ultima unita è 0166).

## SQL atteso — 0167_online_meetings.sql (solo additivo)

```sql
ALTER TABLE "meeting_slots" ADD COLUMN "online_url" text;--> statement-breakpoint
ALTER TABLE "notification_outbox" ADD COLUMN "scheduled_for" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "meeting_reminder_days" smallint DEFAULT 1;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "meeting_reminder_time" text DEFAULT '18:00' NOT NULL;--> statement-breakpoint
CREATE INDEX "notification_outbox_target_idx" ON "notification_outbox" USING btree ("target_id");--> statement-breakpoint
ALTER TABLE "meeting_slots" ADD CONSTRAINT "meeting_slots_online_url_check" CHECK ("meeting_slots"."online_url" is null or ("meeting_slots"."online_url" ~ '^https://[^/@[:space:]]+' and length("meeting_slots"."online_url") <= 500));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_meeting_reminder_check" CHECK (("schools"."meeting_reminder_days" is null or "schools"."meeting_reminder_days" between 0 and 14) and "schools"."meeting_reminder_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
```

Le righe esistenti: gli orari restano in presenza (`online_url` null), le notifiche già in coda
partono subito come prima (`scheduled_for` null), ogni scuola parte con il promemoria il giorno
prima alle 18:00.

## SQL atteso — 0168_online_meetings_rls.sql (a mano)

Nessuna tabella nuova: niente `registro_enable_tenant_rls`. `meeting_slots`,
`notification_outbox` e `schools` hanno già RLS; `SELECT, INSERT` a livello di tabella valgono
anche per le colonne nuove. Servono solo:

```sql
-- MEE-3: the school's reminder of a booked meeting, changed by the presidenza (audited). The link
-- of an online slot and the moment of a reminder are written once, never updated.
GRANT UPDATE (meeting_reminder_days, meeting_reminder_time) ON schools TO registro_app;--> statement-breakpoint
-- The worker skips the schools whose only pending rows are reminders not yet due.
CREATE OR REPLACE FUNCTION registro_schools_with_pending_notifications()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT o.school_id FROM notification_outbox o
  WHERE o.status = 'pending' AND o.mode = 'immediate'
    AND (o.scheduled_for IS NULL OR o.scheduled_for <= now())
$$;
```

La seconda istruzione è facoltativa (il worker filtra comunque per `scheduled_for`): evita solo
di aprire una transazione per scuole senza nulla da mandare. `CREATE OR REPLACE` conserva i grant
(`REVOKE ... FROM PUBLIC`, `GRANT EXECUTE ... TO registro_app` di 0111).

Il promemoria annullato usa la `UPDATE (status, last_error)` già concessa su
`notification_outbox` (0056): nessun grant nuovo. Nessun `UPDATE` su `online_url` né su
`scheduled_for` (il test `packages/db/src/online-meetings.test.ts` lo verifica).

## Test da eseguire con il database

- `packages/db/src/online-meetings.test.ts` (nuovo): vincolo https, default e vincolo del
  promemoria, RLS e nessun `UPDATE` su `scheduled_for`.
- `apps/api/src/meetings/mee-3.e2e.test.ts` (tolto lo skip, più tre casi: il docente vede il
  collegamento, il worker manda il promemoria solo al suo momento, nessun promemoria se la scuola
  non lo vuole).
- `apps/api/src/school-settings/criteria.e2e.test.ts` (nuovo gruppo `meeting-reminder-settings`).
- `apps/api/src/meetings/meetings.e2e.test.ts` deve restare verde (`role_required`,
  `not_your_teacher`, `already_booked`).
- `apps/web/e2e/admin.e2e.ts`: «parametri: la presidenza sceglie quanti giorni prima arriva il
  promemoria dei colloqui».

## Voce per docs/decisions.md

```markdown
### 2026-11-08 — Colloqui online e promemoria (MEE-3)

Il colloquio online è un orario con `meeting_slots.online_url`, solo https e senza credenziali
nell'indirizzo (vincolo nel database, `isMeetingLink` nel dominio, `MeetingLinkSchema` nei
contratti). Il collegamento lo vedono il docente e la famiglia che ha prenotato quell'orario: le
altre famiglie vedono solo che è online (`online: true`). Non è un campo libero «luogo» perché
un collegamento a tutti aprirebbe la stanza a chi non ha prenotato.

Il promemoria è una riga della coda delle notifiche con un'ora d'invio (`scheduled_for`), del tipo
`meeting` che c'era già, per chi ha prenotato (anche se è l'autore della prenotazione). Quando lo
decide la scuola: giorni prima e ora (`schools.meeting_reminder_days`, null = nessun promemoria,
e `meeting_reminder_time`; il registro suggerisce il giorno prima alle 18:00), con
`GET/POST /school/meeting-reminder-settings` cambiati dalla presidenza e la schermata in
Parametri della scuola. Va solo sui canali dove la persona riceve i colloqui «subito»: un
promemoria nel riepilogo della sera potrebbe arrivare dopo il colloquio. Chi prenota quando il
momento è già passato lo riceve subito; nessuno se il colloquio è già cominciato. Annullare la
prenotazione o l'orario segna il promemoria `skipped` (`booking_cancelled`): non si cancella. Una
prenotazione tiene il promemoria che aveva; il cambio della scuola vale per le prenotazioni dopo.
```

## Riga per docs/devlog.md

```markdown
- 2026-11-08 — MEE-3 colloqui online e promemoria: `meeting_slots.online_url` (solo https, visto da docente e da chi ha prenotato), `notification_outbox.scheduled_for` con il worker che aspetta il momento, promemoria per chi prenota secondo la scuola (`meeting_reminder_days` e `meeting_reminder_time` di `schools`, default il giorno prima alle 18:00, `GET/POST school/meeting-reminder-settings`, blocco in Parametri), tolto se si annulla la prenotazione o l'orario. Dominio 4 test nuovi, spec MEE-3 senza skip più 3 casi, test db nuovo, e2e web dei parametri. Migrazioni 0167-0168 da generare (vedi note). Aperto: promemoria anche al docente; collegamento nei colloqui generali.
```

## docs/gaps.md

Togliere MEE-3 dall'indice (o segnarla fatta).

## Da verificare

- **Ora e anticipo del promemoria**: «il giorno prima» della scheda è diventato un parametro della
  scuola (giorni prima 0-14 e ora; default 1 giorno alle 18:00). Da confermare con una scuola che
  le 18:00 vadano bene come suggerimento.
- **Canali del promemoria**: solo i canali in modalità «subito» per il tipo `meeting` (con i
  default del registro: push sì, email no, perché l'email va nel riepilogo). Se le scuole lo
  vogliono anche per email, servirebbe una scelta in più (la spec MEE-3 si aspetta un solo
  promemoria per la famiglia con i default).
- **Promemoria al docente**: oggi solo a chi ha prenotato. Il docente ha già la notifica della
  prenotazione e l'elenco in `/colloqui`; se serve, è una scelta in più della scuola.
- **Fornitore della videochiamata**: il registro conserva solo il collegamento scritto dal docente,
  non crea stanze né tratta dati presso il fornitore. Se una scuola vuole limitare i domini
  ammessi (solo la piattaforma adottata, per il registro dei trattamenti), è un parametro in più
  della scuola (elenco di domini), non fatto.
- **Colloqui generali** (`POST meeting-days`): nessun `onlineUrl`, perché ogni docente ha la sua
  stanza; il docente può pubblicare orari online da sé (`POST meeting-slots` e `POST meeting-slots/recurring`).
- Il trasporto delle notifiche non distingue ancora il promemoria dalla notifica della
  prenotazione (stesso tipo `meeting`, `targetId` = prenotazione): il testo del messaggio
  (NOT-2/NOT-3) può riconoscerlo da `scheduledFor`, che però non è in `OutgoingNotification`.
