# CONF-4 — note per chi integra (branch card/conf-4)

Da cancellare dopo l'integrazione.

## Migrazione (da generare con `pnpm --filter @registro/db db:generate`, poi rivedere)

Solo colonne nuove su `schools`, con valore predefinito = la regola di oggi. Nessuna tabella
nuova, quindi niente RLS nuova (`schools` ha già la sua). Lo schema Drizzle è già in
`packages/db/src/schema/schools.ts`; l'SQL atteso (numero dopo l'ultima migrazione unita, oggi
`0143`):

```sql
-- CONF-4: who may publish communications to each scope besides the administration.
-- Defaults are the rule before 8/11: school and plesso from the administration, a class from
-- its teachers, named people from any member of the staff.
ALTER TABLE "schools" ADD COLUMN "publish_school_rule" text DEFAULT 'admin' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "publish_campus_rule" text DEFAULT 'admin' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "publish_class_rule" text DEFAULT 'class_teachers' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "publish_people_rule" text DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_publish_rules_check" CHECK ("schools"."publish_school_rule" in ('admin', 'staff') and "schools"."publish_campus_rule" in ('admin', 'site_head', 'staff') and "schools"."publish_class_rule" in ('admin', 'coordinator', 'class_teachers') and "schools"."publish_people_rule" in ('admin', 'staff'));--> statement-breakpoint
GRANT UPDATE (publish_school_rule, publish_campus_rule, publish_class_rule, publish_people_rule) ON schools TO registro_app;
```

`registro_app` legge già tutto `schools` (`SELECT`) e già legge `staff_assignments` (organigramma):
nessun altro grant.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Chi pubblica le comunicazioni lo sceglie la scuola (CONF-4)

`mayPublish(scope, publisher, policy)` riceve la `PublishPolicy` della scuola, una regola per
ambito: scuola `admin` | `staff`; plesso `admin` | `site_head` (il referente di quel plesso,
incarico `site_head` dell'organigramma in vigore oggi) | `staff`; classe `admin` | `coordinator`
(il coordinatore della classe, come `isClassCoordinator`) | `class_teachers`; persone `admin` |
`staff`. Presidenza e segreteria possono sempre, le famiglie e gli studenti mai, qualunque sia la
regola. Il predefinito è la regola di prima (scuola e plesso solo l'amministrazione, classe i suoi
docenti, persone il personale). Quattro colonne `publish_*_rule` su `schools` (gruppo
`COMMUNICATIONS` di `criteria.ts`, `GET`/`POST school/communication-settings`), cambiate dalla
presidenza nei Parametri; ogni modifica in `audit_log` (`school.communication_settings`). Un valore
che il registro non conosce più si legge come `admin`: la regola più stretta, mai una più larga.
Nuovi codici di rifiuto, solo aggiunti: `site_head_required`, `class_coordinator_required`.
```

## Riga per `docs/devlog.md`

```md
- 8/11 — CONF-4: chi pubblica le comunicazioni per ambito è una scelta della scuola (`PublishPolicy`
  in `mayPublish`, colonne `publish_*_rule` su `schools`, `GET`/`POST school/communication-settings`, blocco
  in Parametri). Il referente di plesso può scrivere al suo plesso, la classe si può riservare al
  coordinatore. Predefinito come prima. Test del dominio verdi; e2e API
  (`publish-policy.e2e.test.ts`) e Playwright (parametri in `admin.e2e.ts`) da lanciare con il
  database dopo la migrazione.
```

## Ancora aperto

- La migrazione sopra va generata e applicata; poi lanciare
  `apps/api/src/communications/publish-policy.e2e.test.ts`, `communications.e2e.test.ts`,
  `circulars.e2e.test.ts` (il messaggio di `admin_required` è cambiato in «Queste comunicazioni le
  pubblica la presidenza o la segreteria.», il codice è lo stesso) e l'e2e Playwright
  «calendario e parametri» di `apps/web/e2e/admin.e2e.ts`.
- Le circolari protocollate (`circulars.service.ts`, bozza → firma del DS) restano della
  presidenza e della segreteria: non passano da `mayPublish`, la scheda riguardava le
  comunicazioni.
- La schermata «Nuova comunicazione» della web mostra ancora gli ambiti secondo i ruoli: se un
  docente non può scrivere a un ambito, l'API risponde con il messaggio. Mostrare solo gli ambiti
  permessi richiederebbe un endpoint «che cosa posso pubblicare» (scheda possibile).
- `docs/gaps.md`: togliere CONF-4 dall'indice.
