# TEST-1 — Test di permesso negato che mancano (moduli del 21/10)

- Priorità: P1
- Area: Sicurezza
- Livello: media
- Chi: —
- File: solo i file `*.e2e.test.ts` dei moduli elencati sotto; **nessun file di produzione**
- Esempio: `apps/api/src/people/grant-roles.e2e.test.ts`, `apps/api/src/statistics/statistics.e2e.test.ts`
  (ultimo test: il supplente del giorno)
- Controllo: `pnpm --filter @registro/api exec vitest run src/<modulo>`, poi `pnpm check`
- Fatto quando: ogni riga dell'elenco ha un test che chiama l'endpoint con chi non deve e si aspetta
  403 o 404 con il codice che l'API restituisce oggi

Regola: se una chiamata che deve essere rifiutata risponde 2xx, è un **bug di sicurezza**: non
correggerlo qui. Scrivi il test con `it.skip` e il commento `// TASK TEST-1: bug, risponde <status>`,
aggiungi una riga in `docs/known-issues.md` e avvisa l'umano. Si può fare un modulo per commit.

«Estraneo» = `s.otherTeacher` (docente senza cattedra nella classe); «altro genitore» = un tutore
creato con `addMember(s, 'guardian', …)` senza tutela sullo studente; «escluso» = tutore con
`POST /guardianships/:id/deny-access`.

| Modulo (`apps/api/src/…`) | Endpoint                                              | Chi deve essere rifiutato        |
|---------------------------|-------------------------------------------------------|----------------------------------|
| calendar                  | `POST /calendar-closures/:id/cancel`                  | docente                          |
| scrutiny                  | `POST /classes/:id/coordinator`                       | docente                          |
| scrutiny                  | `GET /scrutinies/:id/report-cards/:studentId`         | altro genitore, escluso          |
| scrutiny                  | `GET /students/:id/debts`                             | altro genitore, estraneo         |
| scrutiny                  | `POST /scrutinies/:id/completions`                    | docente non coordinatore         |
| scrutiny                  | `POST /deferred-outcomes/:id/cancel`                  | docente                          |
| scrutiny                  | `GET /scrutinies/:id/minutes`                         | estraneo, genitore               |
| support                   | `GET /support-courses/:id/candidates`                 | genitore, studente               |
| support                   | `POST /support-enrollments/:id/outcome`               | docente non del corso            |
| families                  | `POST /guardianships/:id/restore-access`              | docente                          |
| families                  | `GET /students/:id/pickup-delegations`                | altro genitore, escluso          |
| families                  | `POST /pickup-delegations/:id/cancel`                 | altro genitore                   |
| consents                  | `POST /consent-forms/:id/withdraw`                    | docente non autore               |
| consents                  | `POST /consent-responses/:id/revoke`                  | altro genitore                   |
| consents                  | `GET /me/consent-requests`                            | escluso (lista vuota)            |
| trips                     | `POST /trip-participants/:id/cancel`                  | estraneo                         |
| trips                     | `POST /field-trips/:id/companions`                    | estraneo                         |
| trips                     | `POST /field-trips/:id/cancel`                        | estraneo                         |
| trips                     | `GET /classes/:id/field-trips`                        | altro genitore                   |
| cover                     | `GET /staff-absences`, `POST /hour-bank-entries`      | docente                          |
| cover                     | `POST /cover/assign`                                  | docente, segreteria              |
| messages                  | `GET /message-reports`, `POST /message-reports/:id/handle` | docente                     |
| messages                  | `POST /conversations/:id/messages`                    | altro genitore                   |
| notifications             | `GET /me/notifications`                               | escluso: nessuna riga nuova      |
| attachments               | `GET /attachments?ownerKind=student_plan&ownerId=…`   | altro genitore, studente         |
| attachments               | `POST /attachments/:id/withdraw`                      | chi non l'ha caricato            |
| documents                 | `POST /documents/:id/submit`, `/return`               | estraneo                         |
| bodies                    | `GET /body-meetings/:id`, `GET /bodies/:id/members`   | docente non componente           |
| bodies                    | `POST /elections`                                     | docente                          |
| secretariat               | `POST /school-years/:id/rollover/preview`, `POST /imports` | docente                     |
| secretariat               | `GET /exports/students`                               | docente                          |
| statistics                | `GET /statistics/unsigned-hours`                      | docente                          |
| resources                 | `GET /resources/:id/bookings`                         | genitore                         |
| textbooks                 | `POST /textbook-adoptions/:id/withdraw`               | docente non proponente           |
| competences               | `POST /competence-models`, `POST /competence-certificates/:id/cancel` | docente          |
| communications            | `GET /circulars/drafts`, `POST /communications/:id/remind` | docente                     |
| student-plans             | `POST /student-plans/:id/sign`                        | escluso                          |
| student-plans             | `GET /students/:id/pfi-tutors`, `POST /pfi-tutors/:id/cancel` | altro genitore, docente  |
| deliberations             | `GET /deliberations/:id`, `POST /deliberations/:id/cancel` | genitore, docente non presidente |
| protocol                  | `POST /protocol/classes`, `GET /protocol/entries/:id` | docente                          |
| albo                      | `GET /albo/notices/:id`, `POST /transparency/sections` | docente                         |
| payments                  | `POST /payment-notices/:id/cancel`, `/refresh`        | docente, genitore                |
| payments                  | `GET /students/:id/payment-notices`                   | escluso                          |
