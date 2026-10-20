# API pubblica

Un'unica API per tutti: la nostra webapp, l'app, le integrazioni, gli agenti AI e chi sviluppa
su di noi. Regole di forma, errori e versioni: `docs/rules/api-conventions.md`.

## Oggi

Tutte le rotte sotto la scuola vogliono la sessione e l'header `X-School-Id`; i permessi
dipendono dai **ruoli effettivi** (`docs/auth.md`). Elenco completo e schemi: `/docs`.

| Area        | Rotte                                                                                   | Chi scrive                       |
|-------------|-----------------------------------------------------------------------------------------|----------------------------------|
| Stato       | `GET /health`, `GET /docs`, `GET /docs-json`                                            | —                                |
| Accesso     | `POST /api/auth/sign-in/email`, `/api/auth/sign-in/social`, `/api/auth/callback/{spid,cie}`, `GET /me`, `GET /me/school` | —      |
| Struttura   | `school-years` (+ `/:id/periods`), `courses`, `campuses`, `subjects`, `classes`, `study-groups` (+ `/:id/members`), `teachings` | presidenza e segreteria |
| Persone     | `members`, `students`, `classes/:id/enrollments`, `enrollments` (+ `/:id/end`), `guardianships` | presidenza e segreteria   |
| Lezioni     | `classes/:id/lessons`, `POST lessons`, `lessons/:id/sign`, `lessons/:id/cancel`         | docenti della classe             |
| Voti        | `classes/:id/grades`, `POST grades`, `grades/:id/cancel`                                | docente con la cattedra della materia |
| Presenze    | `classes/:id/attendance`, `POST attendance-events`, `attendance-events/:id/cancel`      | docenti della classe             |
| Giustificazioni | `POST justifications`, `justifications/:id/accept`                                  | genitore, studente maggiorenne, docenti; deroga: coordinatore o presidenza |
| Note        | `classes/:id/notes`, `POST notes`, `notes/:id/cancel`                                   | docenti della classe             |
| Studente    | `GET students/:id/overview`                                                             | lettura: famiglia, studente, docenti, presidenza |
| Cruscotto   | `GET /me/today`: ore da firmare, giustificazioni da accettare, studenti a rischio        | lettura: personale, sulle proprie cattedre |
| Comunicazioni | `POST communications`, `GET /me/communications`, `GET communications/:id`, `communications/:id/read` (presa visione), `communications/:id/receipts`, `communications/:id/cancel` | scuola: presidenza e segreteria; classe: i suoi docenti; persone: personale. Prese visione: autore e presidenza |
| Agenda      | `GET classes/:id/agenda` (verifiche e compiti), `POST assessments`, `POST assessments/check`, `assessments/:id/cancel` | docente con la cattedra della materia; lettura anche famiglie e studenti della classe |

Errori sempre nella forma di `ApiErrorSchema`; le regole del database diventano codici stabili:
`invalid_reference` (400), `already_exists` (409), `rule_violated` (422).

Codici delle regole dei moduli: `assessment_limit_exceeded` (422, troppe verifiche nel giorno o
nella settimana; `POST assessments/check` risponde prima con gli stessi conflitti);
`admin_required`, `class_teacher_required`, `staff_required` (403, chi può pubblicare a chi),
`no_recipients` (422), `unknown_recipient` (400).

## Previsto

- Autenticazione per applicazioni di terzi (token con ambiti limitati, revocabili, legati a una
  scuola). Quella per le persone c'è già: `docs/auth.md`.
- Un client TypeScript generato dall'OpenAPI e pubblicato su npm.
- Webhook per gli eventi (voto inserito, assenza da giustificare), firmati.
