# ORG-2 — note per l'integrazione

Ramo card/org-2. Organigramma pubblico in Amministrazione trasparente, con la scelta della
presidenza (gruppo `PUBLIC_ORGANIGRAM` di `apps/api/src/school-settings/criteria.ts`).

## Migrazione da generare

Nessuna tabella nuova: quattro colonne su `schools` (schema già in
`packages/db/src/schema/schools.ts`). Generare con `pnpm --filter @registro/db db:generate` (due
file, la colonna e poi il SQL a mano per i permessi), numerati dopo l'ultima (0185 al momento del
ramo). SQL atteso:

```sql
-- 0186_school_public_organigram.sql (generato da drizzle-kit, da rivedere)
ALTER TABLE "schools" ADD COLUMN "public_organigram" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "public_organigram_leadership" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "public_organigram_kinds" "staff_assignment_kind"[] DEFAULT '{deputy,site_head,strategic_function,referent,digital_animator,safety}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "public_organigram_section" text DEFAULT 'organizzazione/articolazione-uffici' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_public_organigram_section_check" CHECK ("schools"."public_organigram_section" ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*){0,2}$');
```

```sql
-- 0187_school_public_organigram_rls.sql (custom)
-- The presidenza chooses what of the organigram Amministrazione trasparente shows (ORG-2), only
-- through SchoolSettingsService (group PUBLIC_ORGANIGRAM).
GRANT UPDATE (public_organigram, public_organigram_leadership, public_organigram_kinds, public_organigram_section) ON schools TO registro_app;
```

`schools` ha già RLS e `GRANT SELECT` per `registro_app`: niente `registro_enable_tenant_rls`.
La pagina pubblica legge sotto `withTenant()` della scuola trovata con `registro_public_school`,
come l'albo: `memberships`, `users`, `staff_assignments`, `class_groups`, `campuses`,
`school_years` sono già leggibili da `registro_app` nella scuola corrente.

Poi: e2e dell'API `apps/api/src/organization/org-2.e2e.test.ts` (e quelli già esistenti di
`organization.e2e.test.ts`, `transparency-expiry.e2e.test.ts`, `public-access.e2e.test.ts`) e
il Playwright `organigramma: la presidenza lo pubblica…` in `apps/web/e2e/admin.e2e.ts`.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Organigramma pubblico: lo decide la scuola, spento all'inizio (ORG-2)

La versione pubblica dell'organigramma esce in Amministrazione trasparente (D.Lgs. 33/2013,
art. 13, «Organizzazione › Articolazione degli uffici») dentro la risposta di
`GET public/schools/:codice/transparency` (`organigram`), senza accesso. Escono solo nome, tipo e
titolo dell'incarico, classe e plesso: mai id, recapiti o date (minimizzazione, GDPR art. 5).
Cosa pubblicare è una scelta della scuola (`schools.public_organigram*`, gruppo
`PUBLIC_ORGANIGRAM`, `GET`/`POST school/public-organigram-settings`, blocco «Organigramma
pubblico» in `/organigramma`): se pubblicarlo (spento all'inizio, come prima del 8/11), se con
dirigente, vicario e DSGA (sì), quali tipi di incarico (collaboratori, responsabili di plesso,
funzioni strumentali, referenti, animatore digitale, sicurezza; i tutor delle classi e «altro»
restano interni) e in quale sezione («organizzazione/articolazione-uffici»). Se la sezione non è
tra quelle della scuola, la pagina mostra l'organigramma in un blocco a sé. L'anno è quello in
corso (o l'ultimo cominciato), con gli incarichi in vigore oggi, come per il personale.
```

## Riga per `docs/devlog.md`

```md
- 8/11 — ORG-2: organigramma pubblico in Amministrazione trasparente (`organigram` di
  `GET public/schools/:codice/transparency`, solo nomi e incarichi), scelto dalla presidenza
  (`GET`/`POST school/public-organigram-settings`: pubblicato sì/no, dirigenza, tipi di incarico, sezione;
  spento all'inizio), blocco «Organigramma pubblico» in `/organigramma`; dominio
  `publicOrganigram`, `schoolYearOn` (+5 test); e2e `org-2.e2e.test.ts` e Playwright da far girare;
  migrazione da generare (4 colonne su `schools`, `GRANT UPDATE`).
```

## Da verificare

- **Sezione giusta**: «Organizzazione › Articolazione degli uffici» (D.Lgs. 33/2013, art. 13 e
  allegato della delibera ANAC 430/2016 per le scuole). Il percorso è un parametro della scuola.
- **Tipi pubblicati all'inizio**: proposta del registro. Le figure della sicurezza (RSPP, addetti)
  e i referenti sono spesso pubblicati dalle scuole, ma ogni scuola può toglierli. I tutor PCTO e
  di stage restano interni (legano una persona a una classe di studenti).
- **Dirigenza**: si pubblica dai ruoli (`principal`, `vice_principal`, `dsga`); i recapiti
  istituzionali (art. 13, c. 1, lett. d) restano un contenuto a mano della sezione «Telefono e
  posta elettronica», non escono dall'organigramma.

## Rimasto aperto

- Coordinatori di classe, dipartimenti e commissioni non escono: se una scuola li vuole pubblici
  serve un'altra scelta (scheda da aprire, livello media).
- Il collegamento di ogni incarico alla sua nomina arriva con COMP-2 (dalla scheda).
- Da aggiornare in `docs/gaps.md`: ORG-2 fatta.
