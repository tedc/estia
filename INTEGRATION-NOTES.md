# CONF-1 — note per l'integrazione

Branch card/conf-1. Nessuna migrazione generata (vincolo del compito): va scritta dall'integratore
come le due successive alla 0142 (per esempio `0143_staff_deciders.sql` e `0144_staff_deciders_grants.sql`),
con lo snapshot di drizzle-kit `generate` sul database di sviluppo.

## SQL necessario

```sql
-- 0143: who decides the requests of the personnel desk is the school's choice (CONF-1).
-- Defaults = the behaviour before: DSGA for every ATA role, principal for teachers and the DSGA.
ALTER TABLE "schools" ADD COLUMN "staff_ata_decider" text DEFAULT 'dsga' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_teacher_decider" text DEFAULT 'principal' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_dsga_roles" "role"[] DEFAULT '{secretary,admin_assistant_students,admin_assistant_staff,technical_assistant,school_assistant}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_ata_decider_check" CHECK ("schools"."staff_ata_decider" in ('dsga', 'principal'));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_teacher_decider_check" CHECK ("schools"."staff_teacher_decider" in ('principal', 'deputy'));--> statement-breakpoint
-- The vicario on delegation: the check is widened (every existing row still satisfies it).
ALTER TABLE "staff_requests" DROP CONSTRAINT "staff_requests_decider_check";--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decider_check" CHECK ("staff_requests"."decider_role" in ('principal', 'dsga', 'vice_principal'));

-- 0144: grants (no new table, so no registro_enable_tenant_rls: schools already has its RLS).
GRANT UPDATE (staff_ata_decider, staff_teacher_decider, staff_dsga_roles) ON schools TO registro_app;
```

`SELECT` su `schools` e `SELECT, INSERT` su `staff_requests` ci sono già. Il cambio del vincolo
di `staff_requests` non è puramente additivo ma allarga soltanto i valori ammessi: nessuna riga
esistente lo viola. Se drizzle-kit genera il drop/add del vincolo in un ordine diverso va bene
lo stesso.

## Voce per `docs/decisions.md` (2026-11-08)

```markdown
### 2026-11-08 — Chi decide ferie e permessi lo sceglie la scuola (CONF-1)

Fino a oggi le domande dello sportello del personale andavano sempre al DSGA per gli ATA e al
dirigente per docenti e DSGA. Il CCNL 2006-09 (art. 13, c. 11) fa però concedere le ferie ATA
al dirigente sentito il DSGA, e la delega del dirigente al vicario (D.Lgs. 165/2001, art. 25,
c. 5) è una scelta della scuola. Ora sono parametri della scuola (`schools.staff_ata_decider`
`dsga`|`principal`, `staff_teacher_decider` `principal`|`deputy`, `staff_dsga_roles`), con
predefinito il comportamento di prima; li cambia la presidenza da «Parametri», ogni modifica
va in `audit_log` (`school.staff_decider_settings`). `staffRequestDecider(roles, policy)` li
riceve come parametro. Chi decide resta fissato sulla domanda alla presentazione: cambiare la
scelta non sposta le domande già presentate. Con la delega le domande dei docenti aspettano il
vicario (`decider_role = vice_principal`, deciso da chi ha il ruolo effettivo di vicario); il
dirigente può sempre deciderle (la delega non gli toglie il potere) e il vicario non decide le
proprie, che vanno al dirigente. La delega datata e protocollata di PERS-5 resta da fare e potrà
sostituire o affiancare questa scelta permanente.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — CONF-1: chi decide ferie e permessi è una scelta della scuola (ATA: DSGA o dirigente; docenti: dirigente o vicario su delega; profili ATA che passano dal DSGA). `staffRequestDecider(roles, policy)`, gruppo `STAFF_DECIDERS` e `GET`/`POST school/staff-decider-settings`, il vicario decide per ruolo effettivo, blocco in Parametri. Test di dominio (+5), e2e API `conf-1.e2e.test.ts` e test db (da lanciare con il database), e2e web in `admin.e2e.ts`. Migrazione da scrivere (SQL in INTEGRATION-NOTES.md).
```

## Aperto

- **Migrazione** 0143/0144 sopra, da generare e lanciare (`db:migrate`) sul database di sviluppo;
  poi lanciare `apps/api/src/staff-requests/conf-1.e2e.test.ts`, `staff-requests.e2e.test.ts`,
  `apps/api/src/me/staff-roles.e2e.test.ts`, `packages/db/src/staff-requests.test.ts` e l'e2e web
  `parametri: la presidenza sceglie chi decide…` di `apps/web/e2e/admin.e2e.ts`.
- **Nessuna capacità nuova**: il vicario decide le domande delegate per il suo ruolo effettivo
  `vice_principal` (`hasAnyRole` nell'API, `can.roles` nel menu), perché `permissions.test.ts` vuole
  che `ds_collaborator` abbia le stesse capacità del vicario e la delega riguarda il solo vicario.
  Il vicario vede «Ferie e permessi da decidere» nel menu anche se la scuola non ha delegato (la coda
  resta vuota). Se PERS-5 introduce una capacità o la delega datata, sostituire il controllo di
  ruolo in `mayDecide` (`apps/api/src/staff-requests/staff-requests.service.ts`).
- **«Sentito il DSGA»**: con `ata = principal` il dirigente decide da solo; il parere del DSGA non è
  registrato. Se serve, è una scheda nuova (parere del DSGA sulla domanda prima della decisione).
- **PERS-5** (delega datata, `describe.skip`): resta compatibile — senza la scelta `deputy` il
  vicario riceve ancora `403 not_your_decision`. Quando PERS-5 entra, decidere se la delega datata
  sostituisce `staff_teacher_decider = deputy` o la affianca.
- Il ruolo `ds_collaborator` non è previsto come delegato: la card parla del vicario.
- Aggiornare `docs/gaps.md` (CONF-1 fatto) e `memory/current-task.md`.
