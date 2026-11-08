# PRV-2 — note per l'integrazione

Branch card/prv-2. Primo passo della scheda: accesso del client (OAuth 2 con codice e PKCE,
client pubblico registrato dalla scuola, permessi stretti, revocabile, in `audit_log`) e proposte
di voto con conferma del docente. `tools/verifiche` non è toccato: il bottone «Manda al registro»
in `Correggi.tsx` è il secondo passo, nel suo repository.

Nessun file in `packages/db/drizzle/`: lo schema Drizzle è in `packages/db/src/schema/client-access.ts`
e in `packages/db/src/schema/schools.ts` (due colonne). Le migrazioni vanno generate dall'integratore
(`pnpm --filter @registro/db db:generate`, poi rivedere l'SQL) e affiancate da quella RLS qui sotto.

## SQL atteso

### Migrazione di schema (generata da drizzle-kit, da confrontare)

```sql
CREATE TABLE "api_clients" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"redirect_uris" text[] NOT NULL,
	"scopes" text[] NOT NULL,
	"created_by" text NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "api_clients_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "api_clients_name_check" CHECK (length("api_clients"."name") between 1 and 80),
	CONSTRAINT "api_clients_redirect_uris_check" CHECK (cardinality("api_clients"."redirect_uris") between 1 and 10),
	CONSTRAINT "api_clients_scopes_check" CHECK (cardinality("api_clients"."scopes") > 0 and "api_clients"."scopes" <@ '{assessments.read,grade_proposals.write}'::text[])
);
--> statement-breakpoint
CREATE TABLE "client_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"client_id" text NOT NULL,
	"user_id" text NOT NULL,
	"scopes" text[] NOT NULL,
	"sign_in_method" text NOT NULL,
	"redirect_uri" text NOT NULL,
	"code_hash" text NOT NULL,
	"code_challenge" text NOT NULL,
	"code_expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"token_hash" text,
	"token_expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	CONSTRAINT "client_grants_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "client_grants_token_check" CHECK (("client_grants"."token_hash" is null) = ("client_grants"."used_at" is null) and ("client_grants"."token_hash" is null) = ("client_grants"."token_expires_at" is null)),
	CONSTRAINT "client_grants_revoked_check" CHECK (("client_grants"."revoked_at" is null) = ("client_grants"."revoked_by" is null))
);
--> statement-breakpoint
CREATE TABLE "grade_proposals" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assessment_id" text NOT NULL,
	"student_id" text NOT NULL,
	"grant_id" text NOT NULL,
	"proposed_by" text NOT NULL,
	"written" text NOT NULL,
	"value" numeric(4, 2) NOT NULL,
	"comment" text,
	"points" numeric(6, 2),
	"max_points" numeric(6, 2),
	"grade_id" text,
	"confirmed_at" timestamp with time zone,
	"confirmed_by" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "grade_proposals_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "grade_proposals_value_check" CHECK ("grade_proposals"."value" > 0),
	CONSTRAINT "grade_proposals_points_check" CHECK (("grade_proposals"."points" is null or ("grade_proposals"."max_points" is not null and "grade_proposals"."points" >= 0 and "grade_proposals"."points" <= "grade_proposals"."max_points")) and ("grade_proposals"."max_points" is null or "grade_proposals"."max_points" > 0)),
	CONSTRAINT "grade_proposals_confirmed_check" CHECK (("grade_proposals"."confirmed_at" is null) = ("grade_proposals"."grade_id" is null) and ("grade_proposals"."confirmed_at" is null) = ("grade_proposals"."confirmed_by" is null) and ("grade_proposals"."confirmed_at" is null or "grade_proposals"."cancelled_at" is null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "client_token_minutes" smallint DEFAULT 480 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "client_keep_points" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_client_token_minutes_check" CHECK ("schools"."client_token_minutes" between 15 and 1440);--> statement-breakpoint
-- Foreign keys: school_id → schools; created_by, user_id, revoked_by, proposed_by, confirmed_by → users;
-- and the same-school ones:
ALTER TABLE "client_grants" ADD CONSTRAINT "client_grants_client_fk" FOREIGN KEY ("school_id","client_id") REFERENCES "public"."api_clients"("school_id","id");--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_assessment_fk" FOREIGN KEY ("school_id","assessment_id") REFERENCES "public"."assessments"("school_id","id");--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id");--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_grant_fk" FOREIGN KEY ("school_id","grant_id") REFERENCES "public"."client_grants"("school_id","id");--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_grade_fk" FOREIGN KEY ("school_id","grade_id") REFERENCES "public"."grades"("school_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "client_grants_code_hash_unique" ON "client_grants" USING btree ("code_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "client_grants_token_hash_unique" ON "client_grants" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "client_grants_user_idx" ON "client_grants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "grade_proposals_assessment_idx" ON "grade_proposals" USING btree ("assessment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "grade_proposals_pending_unique" ON "grade_proposals" USING btree ("school_id","assessment_id","student_id") WHERE "grade_proposals"."confirmed_at" is null and "grade_proposals"."cancelled_at" is null;
```

### Migrazione RLS e grant (a mano, sul modello di `0142_availability_types_rls.sql`)

```sql
-- RLS and grants for external tools and grade proposals (PRV-2). A tool is renamed or archived,
-- never deleted; a grant is exchanged once and revoked, never rewritten; a proposal is confirmed
-- once (it becomes a grade) or discarded with a reason, never deleted or edited.
SELECT registro_enable_tenant_rls('api_clients'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('client_grants'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('grade_proposals'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON api_clients, client_grants, grade_proposals TO registro_app;--> statement-breakpoint
GRANT UPDATE (name, redirect_uris, scopes, archived_at) ON api_clients TO registro_app;--> statement-breakpoint
GRANT UPDATE (used_at, token_hash, token_expires_at, last_used_at, revoked_at, revoked_by) ON client_grants TO registro_app;--> statement-breakpoint
GRANT UPDATE (grade_id, confirmed_at, confirmed_by, cancelled_at, cancelled_by, cancellation_reason) ON grade_proposals TO registro_app;--> statement-breakpoint
GRANT UPDATE (client_token_minutes, client_keep_points) ON schools TO registro_app;--> statement-breakpoint
-- A discard happens once, with author and reason (the trigger of 0003).
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON grade_proposals
FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- A confirmation happens once: a proposal that is a grade does not change.
CREATE FUNCTION registro_guard_proposal_confirmation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.confirmed_at IS NOT NULL THEN
    RAISE EXCEPTION 'grade proposal already confirmed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_confirmation BEFORE UPDATE OF grade_id, confirmed_at, confirmed_by ON grade_proposals
FOR EACH ROW EXECUTE FUNCTION registro_guard_proposal_confirmation();
```

Dopo le migrazioni: `packages/db/src/client-access.test.ts` (RLS, grant, vincoli) e
`apps/api/src/client-access/prv-2.e2e.test.ts` (giro completo e «mai i punti a studenti e
famiglie») girano con il database di test; `packages/db/src/core-model.test.ts` controlla che le tre tabelle
abbiano la RLS. La Playwright nuova è in `apps/web/e2e/admin.e2e.ts` («strumenti: …»).

## Voce per `docs/decisions.md`

```markdown
### 2026-11-08 — Strumenti esterni: OAuth 2 con PKCE, proposte di voto, mai i punti alle famiglie (PRV-2)

Il compositore di `tools/verifiche` (e ogni altro strumento della scuola che lavora nel browser) entra
nel registro con l'accesso del docente: **OAuth 2 con codice e PKCE S256**, client pubblico senza
segreto registrato dalla presidenza (`api_clients`, indirizzi di ritorno esatti, https o http solo
su localhost). Il consenso è la pagina `/collega` della webapp (il docente vede lo strumento e i
permessi); il codice vale un minuto e una volta, il token Bearer (solo l'hash nel database, con la
scuola davanti per aprire la sua transazione) apre solo `/client/…` e non è una sessione. Due
permessi soli: `assessments.read` (le verifiche del docente e i nomi dei loro studenti) e
`grade_proposals.write`. Niente refresh token: finito il tempo il docente ricollega lo strumento.
Ogni chiamata dello strumento è in `audit_log` con il docente come attore (`actorKind: 'human'`:
decide lui, lo strumento non è un agente AI) e `clientId`/`grantId` nei dettagli.
Quello che arriva è una **proposta** (`grade_proposals`): diventa voto solo con la conferma del
docente della verifica, una per una o tutte insieme, e da lì è un atto come gli altri. Punti e
massimo restano nella proposta, letti solo dal docente e dalla presidenza; il voto non li ha e
studenti e famiglie non hanno rotte verso le proposte (il test e2e lo controlla).
Scelte della scuola, con il comportamento iniziale come default: durata dell'accesso
(`client_token_minutes`, 480) e conservazione dei punti (`client_keep_points`, sì).
Gli errori del token endpoint sono nella forma `ApiErrorSchema` (`invalid_grant`), non in quella
di RFC 6749 § 5.2: il compositore è nostro e legge la forma del registro.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — PRV-2 (primo passo): strumenti esterni con OAuth 2 + PKCE (`api_clients`, `client_grants`, `POST /oauth/token`, rotte Bearer `/client/…`: verifiche del docente, studenti, voti proposti), proposte di voto confermate dal docente (`grade_proposals`, `/strumenti`), consenso `/collega`, parametri `client-access-settings` (durata 480 min, punti conservati) in «Parametri della scuola»; ogni chiamata in `audit_log` con il client; e2e «mai i punti a studenti e famiglie». Test di dominio 12; RLS e e2e da far girare dopo le migrazioni. Aperto: «Manda al registro» in `tools/verifiche`.
```

## Da verificare

- **Durata dell'accesso** (8 ore all'inizio, 15 minuti–24 ore): è una scelta di sicurezza della
  scuola; con il DPO e il referente della sicurezza (ISO 27001) va decisa una durata. Niente
  refresh token per ora.
- **Conservare i punti** (sì all'inizio): la scheda dice «se salvati»; se la scuola o il DPO
  preferiscono minimizzare, la presidenza li spegne in «Parametri della scuola» e i punti non
  arrivano mai nel database. Va scritto nel registro dei trattamenti (punti visibili solo a docente
  e presidenza; conservazione come i voti?).
- **Forma degli errori del token endpoint**: se un giorno servirà un client OAuth generico,
  `POST /oauth/token` dovrà rispondere anche `{"error":"invalid_grant"}` (RFC 6749 § 5.2).
- **CORS**: `/client/…` e `/oauth/token` rispondono a ogni origine senza credenziali (token Bearer,
  nessun cookie). Se si vuole stringere alle origini degli indirizzi registrati serve una lettura
  per scuola nel delegatore CORS.
- **Fornitore del compositore**: `tools/verifiche` è nostro e lavora nel browser del docente; se un
  giorno un altro strumento tratta dati fuori dal browser, va dichiarato come fornitore
  (`docs/compliance/`).
- Il peso del voto confermato è 1 e la data è quella della verifica: se la scuola vuole pesi per
  tipo di verifica è una scelta da aggiungere (oggi anche il voto scritto a mano parte da 1).

## Rimasto aperto

- Secondo passo nel repository di `tools/verifiche`: «Collega al registro» (apre
  `/collega?response_type=code&client_id=…&redirect_uri=…&scope=…&state=…&code_challenge=…&code_challenge_method=S256`,
  scambia il codice in `POST /oauth/token`), scelta della verifica (`GET /client/assessments`),
  nomi presi al momento (`GET /client/assessments/:id/students`, tenuti solo nella pagina) e
  «Manda al registro» (`POST /client/assessments/:id/grade-proposals`).
- Le proposte si vedono in `/strumenti`; nella scheda «Voti» della classe non c'è ancora un
  richiamo alle proposte in attesa (scheda piccola possibile).
- Scheda `docs/tasks/PRV-2.md` segnata fatta per il primo passo; in `docs/gaps.md` l'integratore
  può lasciare la voce aperta per il secondo passo (fuori da questo repository).
