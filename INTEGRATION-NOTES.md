# PERS-5 — note per l'integrazione (branch card/pers-5)

Questo file va tolto dopo l'integrazione. Nessuna migrazione generata (`packages/db/drizzle/` non
toccato): lo schema Drizzle è già aggiornato, la migrazione va generata con `pnpm db:generate` e
confrontata con lo SQL qui sotto, poi aggiunta la migrazione `_rls` scritta a mano.

## SQL atteso

Migrazione 1 (generata da Drizzle, nome suggerito `0167_principal_delegations.sql`; il numero è
quello libero al momento dell'integrazione):

```sql
CREATE TABLE "principal_delegations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"principal_id" text NOT NULL,
	"delegate_id" text NOT NULL,
	"capability" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"protocol_signature" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "principal_delegations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "principal_delegations_dates_check" CHECK ("principal_delegations"."ends_on" >= "principal_delegations"."starts_on"),
	CONSTRAINT "principal_delegations_capability_check" CHECK ("principal_delegations"."capability" in ('staff_requests.decide_teachers')),
	CONSTRAINT "principal_delegations_self_check" CHECK ("principal_delegations"."delegate_id" <> "principal_delegations"."principal_id"),
	CONSTRAINT "principal_delegations_protocol_check" CHECK ("principal_delegations"."protocol_signature" is null or btrim("principal_delegations"."protocol_signature") <> '')
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "delegate_roles" "role"[] DEFAULT '{vice_principal}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "delegation_protocol_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decision_ground" text;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decision_delegation_id" text;--> statement-breakpoint
ALTER TABLE "principal_delegations" ADD CONSTRAINT "principal_delegations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "principal_delegations" ADD CONSTRAINT "principal_delegations_principal_id_users_id_fk" FOREIGN KEY ("principal_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "principal_delegations" ADD CONSTRAINT "principal_delegations_delegate_id_users_id_fk" FOREIGN KEY ("delegate_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "principal_delegations_delegate_idx" ON "principal_delegations" USING btree ("delegate_id","capability");--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_delegation_fk" FOREIGN KEY ("school_id","decision_delegation_id") REFERENCES "public"."principal_delegations"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_delegate_roles_check" CHECK ("schools"."delegate_roles" <@ '{vice_principal,ds_collaborator}'::role[]);--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decision_ground_check" CHECK (("staff_requests"."decision_delegation_id" is null and ("staff_requests"."decision_ground" is null or "staff_requests"."decision_ground" in ('own', 'standing')))
        or ("staff_requests"."decision_delegation_id" is not null and "staff_requests"."decision_ground" = 'delegation'));
```

Tutte additive: le colonne nuove hanno un valore iniziale (o sono nullable) e le righe esistenti
soddisfano i vincoli (le domande già decise restano con `decision_ground` null).

Migrazione 2 (a mano, `0168_principal_delegations_rls.sql`, sul modello di
`packages/db/drizzle/0142_availability_types_rls.sql` e `0083_staff_requests_rls.sql`):

```sql
-- RLS, grants and guards for the principal's dated delegations (0167, PERS-5): given, then only
-- revoked by cancellation. The school's choice of who may receive one is a column of schools;
-- a decided request keeps the ground of the decision.
SELECT registro_enable_tenant_rls('principal_delegations'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON principal_delegations TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON principal_delegations TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON principal_delegations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (delegate_roles, delegation_protocol_required) ON schools TO registro_app;--> statement-breakpoint
GRANT UPDATE (decision_ground, decision_delegation_id) ON staff_requests TO registro_app;
```

Il trigger `guard_staff_request` già esistente (0083) protegge anche le colonne nuove dopo la
decisione. Test da far girare con il database: `packages/db/src/principal-delegations.test.ts`,
`apps/api/src/staff-requests/pers-5.e2e.test.ts`, `conf-1.e2e.test.ts`,
`staff-requests.e2e.test.ts`, `concurrency.e2e.test.ts`, `apps/api/src/me/staff-roles.e2e.test.ts`,
`apps/api/src/people/grant-roles.e2e.test.ts`, `apps/api/src/common/vocabulary.test.ts`; web:
il test nuovo «deleghe: …» in `apps/web/e2e/admin.e2e.ts`.

## Voce per `docs/decisions.md`

```md
## 2026-11-08 — Deleghe datate del dirigente (PERS-5)

- **Una delega è un atto** (`principal_delegations`, `pdl_`): il dirigente, e solo lui, delega a
  una persona nominata un potere (`capability`, oggi `staff_requests.decide_teachers`) dal giorno al
  giorno, con il numero di protocollo dell'atto se c'è (D.Lgs. 165/2001, art. 25, c. 5). Non si
  modifica: si revoca annullandola con il motivo; ciò che il delegato ha deciso resta.
- **Integrata con CONF-1, non duplicata.** `schools.staff_teacher_decider = 'deputy'` resta la
  scelta stabile della scuola di instradare le domande dei docenti al vicario (fondamento
  `standing`); la delega datata vale per la persona e per il periodo, e raggiunge anche le domande
  dei docenti che aspettano il dirigente (fondamento `delegation`). Il dirigente conserva sempre il
  potere (`own`). Il dominio decide il fondamento (`staffDecisionGround`), l'API lo salva sulla
  domanda (`decision_ground`, `decision_delegation_id`), lo restituisce (`decidedBy`,
  `decisionGround`) e lo scrive nel registro delle azioni («per delega»); l'oggetto del protocollo
  in uscita dice «per delega del dirigente scolastico».
- **La delega vale nel giorno della decisione** e solo se il delegato ha ancora un ruolo ammesso:
  un vicario che non è più vicario non decide con una delega vecchia. Copre le domande dei docenti,
  non quelle del DSGA né quelle degli ATA che la scuola manda al dirigente. Il delegato non decide
  mai le proprie.
- **Scelte della scuola** (gruppo `DELEGATIONS`, `GET`/`POST school/delegation-settings`, solo il
  dirigente): a chi si può delegare (`delegate_roles`, tra vicario e collaboratori del DS; all'inizio
  solo il vicario) e se l'atto vuole il numero di protocollo (`delegation_protocol_required`,
  all'inizio no).
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — PERS-5: deleghe datate del dirigente (`principal_delegations`, `POST/GET principal-delegations`, revoca), integrate con la scelta `deputy` di CONF-1; fondamento della decisione (`own`/`standing`/`delegation`) su `staff_requests`, nelle risposte, nel registro delle azioni e nel protocollo; parametri `delegation-settings` (ruoli ammessi, protocollo obbligatorio); blocchi web in Parametri e in Ferie e permessi. Test dominio verdi, db/e2e scritti e saltati senza database. Migrazioni 0167–0168 da generare.
```

## `docs/gaps.md`

Segnare PERS-5 come fatta (2026-11-08).

## Da verificare

- **Chi può ricevere una delega.** L'art. 25, c. 5, del D.Lgs. 165/2001 parla di «docenti
  individuati» dal dirigente: il registro ammette di default solo il vicario e, se la scuola lo
  sceglie, i collaboratori del DS. Se una scuola volesse delegare a un altro docente servirebbe un
  valore in più in `DELEGATE_ROLES` (si aggiunge, non si rinomina).
- **`deputy` senza atto datato.** Con la scelta `deputy` di CONF-1 il vicario decide le domande
  instradate a lui anche senza una delega in `principal_delegations` (comportamento di CONF-1
  mantenuto, test `conf-1.e2e.test.ts` verde). Se si vuole che anche lì serva l'atto datato,
  basta togliere il ramo `standing` da `staffDecisionGround` e adeguare `conf-1.e2e.test.ts`.
- **Gruppo del richiedente alla decisione.** Le domande che aspettano il dirigente non salvano se
  il richiedente era docente o ATA: il registro lo ricava dai ruoli in vigore nel giorno della
  decisione. Chi non ha più ruoli vale come docente (quindi decidibile per delega).
- **Altri poteri delegabili** (firma delle circolari, nomine): oggi `DELEGABLE_CAPABILITIES` ha
  solo la decisione delle domande dei docenti; se ne aggiungono altri, vanno allargati anche il
  vincolo `principal_delegations_capability_check` (migrazione) e l'uso nei servizi.

## Altro

- Nell'import di `staff-requests.service.ts` Biome ha tolto tre import inutilizzati già presenti su
  main (`protocolClasses`, `DEFAULT_TITOLARIO`, `parentTitolarioCode`).
- La specifica `pers-5.e2e.test.ts` è cambiata: `describe.skip` → `describe.skipIf(!HAS_TEST_DATABASE)`
  e casi in più (ruoli ammessi, protocollo obbligatorio, coda del delegato, ATA esclusi, registro
  delle azioni, protocollo «per delega», revoca). Il primo caso controlla che la coda del vicario
  senza delega non contenga la domanda invece di aspettarsi 403: con CONF-1 il vicario ha sempre
  la sua coda (le domande che la scuola gli instrada).
