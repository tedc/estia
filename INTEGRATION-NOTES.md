# Note di integrazione: PERS-12 (decreti di assenza e conteggi per tipo di contratto)

Ramo card/pers-12. Nessuna migrazione generata (vietato in questo ramo): lo schema Drizzle è già
aggiornato (`packages/db/src/schema/schools.ts`, `packages/db/src/schema/staff-requests.ts`).
Genera con `pnpm --filter @registro/db db:generate` (due file, come 0141/0142), rivedi l'SQL e
confrontalo con quello qui sotto.

## SQL atteso

Migrazione dello schema (per esempio `0182_staff_decrees.sql`):

```sql
CREATE TABLE "staff_decrees" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"staff_request_id" text NOT NULL,
	"protocol_entry_id" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"storage_key" text NOT NULL,
	"issued_by" text NOT NULL,
	CONSTRAINT "staff_decrees_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_decrees_request_unique" UNIQUE("school_id","staff_request_id"),
	CONSTRAINT "staff_decrees_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "staff_decrees_size_check" CHECK ("staff_decrees"."size_bytes" > 0),
	CONSTRAINT "staff_decrees_sha256_check" CHECK ("staff_decrees"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "staff_decrees_key_check" CHECK ("staff_decrees"."storage_key" ~ '^[a-z0-9_/]+$')
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_absence_rules" jsonb;--> statement-breakpoint
ALTER TABLE "staff_decrees" ADD CONSTRAINT "staff_decrees_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_decrees" ADD CONSTRAINT "staff_decrees_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_decrees" ADD CONSTRAINT "staff_decrees_request_fk" FOREIGN KEY ("school_id","staff_request_id") REFERENCES "public"."staff_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_decrees" ADD CONSTRAINT "staff_decrees_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_absence_rules_check" CHECK ("schools"."staff_absence_rules" is null or jsonb_typeof("schools"."staff_absence_rules") = 'object');
```

`staff_absence_rules` resta `NULL` per tutte le scuole: `NULL` (o una chiave mancante) si legge
come `DEFAULT_STAFF_ABSENCE_RULES` del dominio, cioè il comportamento proposto.

Migrazione di RLS e permessi (per esempio `0183_staff_decrees_rls.sql`, sul modello di
`0142_availability_types_rls.sql`):

```sql
-- RLS and grants for the decrees of absence (0182): an act, inserted once and never updated or
-- deleted. The school's rules for the counts and the decree are a jsonb column of schools.
SELECT registro_enable_tenant_rls('staff_decrees'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_decrees TO registro_app;--> statement-breakpoint
GRANT UPDATE (staff_absence_rules) ON schools TO registro_app;
```

Nessun `GRANT UPDATE` su `staff_decrees`: il test `packages/db/src/staff-decrees.test.ts` si aspetta
`permission denied` su update e delete.

## Test da far girare con il database

- `packages/db/src/staff-decrees.test.ts` (RLS, unicità per domanda, hash, FK della stessa scuola,
  check del jsonb).
- `apps/api/src/staff-requests/pers-12.e2e.test.ts` (parametri, saldo con i conteggi di una
  supplente fino al 30 giugno, decreto una volta sola, PDF letto dal richiedente e non da un collega,
  `not_an_absence`, `decree_not_found`, decreto con l'accoglimento, ferie ridotte da un congedo).
- Da ricontrollare: `staff-requests.e2e.test.ts` (PERS-4: il saldo ha ora `absences`; le ferie
  ridotte sono 0 per default), `pers-1.e2e.test.ts` (una notifica in più al richiedente solo quando
  si emette il decreto), `vocabulary.test.ts` (`STAFF_EMPLOYMENT_GROUPS`).

## Voce per `docs/decisions.md`

```markdown
## 2026-11-08 — Decreti di assenza e conteggi per tipo di contratto (PERS-12)

- **Le regole sono della scuola**, con la lettura del CCNL come proposta
  (`packages/domain/src/staff-absences.ts`, `DEFAULT_STAFF_ABSENCE_RULES`; colonna jsonb
  `schools.staff_absence_rules`, `NULL` = proposta; `/school/staff-absence-settings`, scrive la
  presidenza): per tre gruppi di rapporto (tempo indeterminato; determinato annuale o fino al 30
  giugno; supplenza breve) il periodo in mesi, i giorni di conservazione del posto e le fasce di
  retribuzione; i primi giorni di ogni malattia con la trattenuta (D.L. 112/2008, art. 71: 10);
  i tipi non retribuiti (sciopero), quelli che riducono le ferie e quelli non utili per
  l'anzianità (nessuno, finché la scuola non sceglie); se i giorni di malattia senza retribuzione
  riducono ferie e anzianità (sì); se il decreto si emette con l'accoglimento (no); i «VISTO…».
- **Giorni di calendario**: comporto, trattenute e riduzioni contano i giorni di calendario, festivi
  compresi; il periodo di comporto è quello che precede ogni giorno di malattia (36 mesi). Un
  rapporto non registrato si legge come tempo indeterminato (il più tutelato).
- **Ferie perse in proporzione**: ferie dell'anno × giorni che le riducono / giorni dell'anno
  scolastico, arrotondato; tolte sia dal saldo sia dal controllo delle domande nuove di ferie.
- **Il decreto è un atto a sé**: PDF (pdf-lib) salvato nello storage (`<scuola>/<dcr_…>`), una
  registrazione di protocollo in uscita riservata al richiedente con lo SHA-256 del PDF
  (`document_sha256`), nel fascicolo personale; uno per domanda (`staff_decrees`, mai modificato).
  L'oggetto del protocollo non dice il tipo («Decreto di assenza relativo alla prot. n. …»); il PDF
  sì, perché è riservato. Lo emette chi segue il personale (`staff.admin`); lo legge il richiedente.
- **Conteggi solo sulle assenze avvenute**: domande accolte e comunicazioni registrate, non quelle
  in attesa.
```

## Riga per `docs/devlog.md`

```markdown
2026-11-08 — PERS-12: decreti di assenza (PDF protocollato in uscita, nel fascicolo; `staff_decrees`,
`POST /staff-requests/:id/decree`, `GET …/decree/pdf`, `GET staff-requests/decrees/to-issue`) e
conteggi per tipo di contratto nel saldo (comporto, fasce di retribuzione, primi giorni trattenuti,
giorni non retribuiti, ferie e anzianità perse) con le regole della scuola in
`/school/staff-absence-settings` e il blocco in «Parametri»; saldo visibile in `/personale` e nel
fascicolo. 11 test di dominio, 1 suite RLS e 1 e2e da far girare con il database. Migrazione da
generare (note di integrazione). Aperto: firma digitale del decreto, rettifica di un decreto.
```

## Da verificare (con un DSGA)

- Comporto e retribuzione della malattia: tempo indeterminato 540 giorni in 36 mesi (270 al 100%,
  90 al 90%, 180 al 50%; CCNL 2006-09, art. 17); determinato annuale o fino al 30 giugno 270 giorni
  in 36 mesi (30 al 100%, 60 al 50%, poi senza retribuzione; art. 19, c. 3); supplenza breve 30
  giorni l'anno al 50% (art. 19, c. 10), qui come finestra di 12 mesi anziché l'anno scolastico.
- La trattenuta dei primi 10 giorni (D.L. 112/2008, art. 71, c. 1) riguarda il solo trattamento
  accessorio e ha eccezioni (ricovero, day hospital, gravi patologie, infortunio): il registro non
  le distingue, conta solo i giorni.
- Una malattia che prosegue senza interruzione (domande consecutive) è lo stesso evento: va bene?
- Quali assenze riducono le ferie e l'anzianità (aspettativa per motivi di famiglia, congedi non
  retribuiti, sciopero?): per default nessun tipo, salvo i giorni di malattia senza retribuzione.
  Il tipo `leave` (congedo) del registro mescola congedi retribuiti e non: forse serve un tipo in
  più (`unpaid_leave`), che sarebbe un valore enumerato nuovo e una migrazione.
- I riferimenti normativi per tipo nel decreto (`STAFF_DECREE_KIND_RULES`): articoli del CCNL
  2006-09, da aggiornare al CCNL 2019-21 e successivi se la numerazione è cambiata.

## Aperto

- Il decreto non è firmato digitalmente (PAdES) e non porta il proprio numero di protocollo nel
  testo (il numero è nel registro, con lo SHA-256 del PDF): serve la firma del dirigente.
- Nessuna rettifica: un decreto sbagliato oggi non si annulla (la tabella non ha colonne di
  annullamento); servirebbe `cancellationColumns()` e un decreto nuovo.
- I conteggi non vedono le assenze registrate fuori dallo sportello (`staff_absences` inserite
  dalla presidenza senza domanda): contano solo `staff_requests` accolte o registrate.
- Se lo storage scrive il PDF e la transazione poi fallisce, il file resta senza riga (come per gli
  allegati).
- Test web e2e (Playwright) del blocco «Assenze del personale: conteggi e decreti» e dei decreti in
  `/segreteria/personale` non scritti.
