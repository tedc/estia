# CONF-6: note per l'integrazione

Branch card/conf-6. Nessuna migrazione generata: va scritta dall'integratore (prossimo numero libero).

## SQL

```sql
-- Participants with a disability (PEI) per extra companion on a trip; null = none added
-- automatically (C.M. 291/1992 art. 8.2 asks for a qualified companion, not a fixed ratio).
-- Default 1 keeps the behaviour of before (one extra companion each).
ALTER TABLE "schools" ADD COLUMN "trip_disability_companion_ratio" smallint DEFAULT 1;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_trip_disability_companion_ratio_check" CHECK ("schools"."trip_disability_companion_ratio" is null or "schools"."trip_disability_companion_ratio" > 0);--> statement-breakpoint
-- The presidenza sets it (POST /school/organisation-settings).
GRANT UPDATE (trip_disability_companion_ratio) ON schools TO registro_app;
```

Nessuna tabella nuova, quindi nessuna RLS nuova (`schools` ha già la sua). Colonna nullable
senza `NOT NULL`: il valore vuoto è una scelta («nessuno in automatico»).

## decisions.md (voce del 2026-11-08)

### 2026-11-08 — Accompagnatori in più per gli studenti con disabilità: scelta della scuola (CONF-6)

Il registro chiedeva un accompagnatore in più per ogni partecipante con PEI, con un «da
verificare» nel codice: la C.M. 291/1992 art. 8.2 chiede di designare un accompagnatore
qualificato, non un rapporto fisso. Ora è `schools.trip_disability_companion_ratio` (studenti con
disabilità per accompagnatore in più; vuoto = nessuno in automatico, la presidenza designa chi
va), nel gruppo `ORGANISATION` (`/school/organisation-settings`, campo
`tripDisabilityCompanionRatio`, facoltativo in scrittura per non rompere i client che non lo
mandano). Predefinito 1, cioè il comportamento di prima. `checkTripApproval` la riceve in
`ApprovalDraft.disabilityCompanionRatio`. La cambia la presidenza da «Parametri della scuola»,
ogni modifica in `audit_log` (`school.organisation_settings`).

## devlog.md

- CONF-6: accompagnatori in più per gli studenti con disabilità nelle uscite scelti dalla scuola (`schools.trip_disability_companion_ratio`, default 1, vuoto = nessuno automatico) in `organisation-settings`, blocco «Uscite didattiche» in `/segreteria/parametri`; test del dominio, e2e dell'API e della web da lanciare con il database; migrazione da scrivere (SQL in INTEGRATION-NOTES.md).

## Aperto

- La deroga per singola uscita decisa dalla presidenza (citata nella scheda: «Poi, se serve»).
- `FieldTrip.requiredCompanions` conta ancora solo gli autorizzati per `studentsPerCompanion`, non
  gli accompagnatori in più (non dice chi ha un PEI): il rifiuto arriva all'approvazione, come prima.
- Da lanciare con il database: `apps/api/src/trips/disability-companion.e2e.test.ts`,
  `apps/api/src/school-settings/criteria.e2e.test.ts`, `apps/web/e2e/admin.e2e.ts` (parametri).
- In `docs/gaps.md` segnare CONF-6 come fatta.
