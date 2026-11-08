# API pubblica

Un'unica API per tutti: la nostra webapp, l'app, le integrazioni, gli agenti AI e chi sviluppa
su di noi. Regole di forma, errori e versioni: `docs/rules/api-conventions.md`.

## Oggi

Tutte le rotte sotto la scuola vogliono la sessione e l'header `X-School-Id`; i permessi
dipendono dai **ruoli effettivi** (`docs/auth.md`). Elenco completo e schemi: `/docs`.

| Area        | Rotte                                                                                   | Chi scrive                       |
|-------------|-----------------------------------------------------------------------------------------|----------------------------------|
| Stato       | `GET /health`, `GET /docs`, `GET /docs-json`                                            | —                                |
| Accesso     | `POST /api/auth/sign-in/email`, `/api/auth/sign-in/social`, `/api/auth/callback/{spid,cie}`, `GET /me`, `GET /me/school` (con nome e codice meccanografico) | —      |
| Struttura   | `school-years` (+ `/:id/periods`), `courses`, `campuses`, `subjects`, `classes` (+ `POST /:id/course`: indirizzo e plesso), `study-groups` (+ `GET`/`POST /:id/members`, `POST /:id/members/remove`), `teachings` | presidenza e segreteria |
| Persone     | `members`, `GET staff-members` (solo il personale), `students`, `classes/:id/enrollments`, `enrollments` (+ `/:id/end`), `guardianships` | presidenza e segreteria   |
| Lezioni     | `classes/:id/lessons` (firme con ruolo, compiti), `POST lessons` (anche `assignments` con consegna), `lessons/:id/sign`, `lessons/:id/cancel`, `homework-assignments/:id/cancel` | docenti della classe; il supplente solo per l'ora autorizzata |
| Cruscotto delle supplenze | `GET cover/dashboard?date=&campusId=` (presidenza; con il plesso: le sue ore e i docenti che ci hanno una classe o nessuna; `availableType` con il nome del tipo; motivo `check_campus`), `POST cover/assign`, `GET staff-availability?on=` e `POST staff-availability` con `typeId` e `note`; `GET/POST availability-types`, `POST availability-types/suggested`, `POST availability-types/order`, `POST availability-types/:id`, `POST availability-types/:id/archive`; `GET/POST school/cover-settings` (`criteria` in ordine) | niente è fisso: la scuola sceglie i criteri e il loro ordine, e i suoi tipi di ora a disposizione in ordine (presidenza); il registro suggerisce solo un punto di partenza |
| Supplenze   | `POST substitutions`, `substitutions/:id/cancel`, `GET classes/:id/substitutions`, `GET /me/substitutions` (con `seenAt`), `POST substitutions/:id/seen` (solo il supplente, presa visione) | dirigente o vicepreside; il supplente riceve subito la notifica `substitution` (anche email, salvo sua scelta) e il cruscotto mostra chi l'ha vista; il supplente firma l'ora e tiene il registro della classe quel giorno (non i voti) |
| Voti        | `classes/:id/grades`, `POST grades`, `grades/:id/cancel`                                | docente con la cattedra della materia |
| Presenze    | `classes/:id/attendance`, `POST attendance-events` (ritardi e uscite con `clockTime` e `authorisation`; minuti e ora ricavati dall'orario), `attendance-events/:id/cancel` | docenti della classe; autorizzano docente, presidenza o genitore |
| Appello     | `GET classes/:id/roll-call?slot=&date=` (dove sta ogni studente in quell'ora), `POST out-of-class`, `out-of-class/:id/cancel`, `GET classes/:id/out-of-class` | docenti della classe (e il supplente del giorno), presidenza |
| Religione, esoneri, permessi | `POST religion-choices`, `religion-choices/:id/cancel`, `GET classes/:id/religion-choices`, `POST exemptions`, `exemptions/:id/cancel`, `GET students/:id/exemptions`, `POST standing-permissions`, `standing-permissions/:id/cancel`, `GET students/:id/standing-permissions`; `POST attendance-events` con `standingPermissionId` | scelte ed esoneri: presidenza e segreteria; permessi: dirigente o vicepreside; lettura delle scelte: personale della classe; esoneri e permessi: anche famiglia e studente |
| Annotazioni | `POST class-events`, `class-events/:id/cancel`, `GET classes/:id/class-events`; `GET communications/:id/receipts` riporta anche `readInClass` | docenti della classe (e il supplente del giorno), presidenza; lettura anche famiglie e studenti della classe |
| Provvedimenti | `POST disciplinary-measures`, `disciplinary-measures/:id/cancel`, `GET students/:id/disciplinary-measures` | registrano presidenza, segreteria e coordinatore della classe; annulla l'amministrazione; leggono presidenza, docenti della classe, genitori e studente |
| Ore obbligatorie | `GET pcto-overview` (ore PCTO di tutte le classi: referente PCTO e presidenza), `GET classes/:id/mandatory-hours` (Educazione civica e orientamento: fatte, richieste, per docente); `POST lessons` con `tags`; `POST pcto-activities`, `pcto-activities/:id/cancel`, `GET students/:id/pcto` | lezioni: docenti della classe; resoconto: personale della classe; PCTO: docenti della classe e presidenza, lettura anche famiglia e studente |
| Sicurezza   | `GET classes/:id/evacuation-list` (adesso, o `date` con `time` o `slot`), `GET campuses/:id/evacuation-list` e `GET evacuation-list` (plesso o scuola, una lista per classe; amministrazione e presidenza), `POST students/:id/health-notes`, `GET students/:id/health-notes`, `health-notes/:id/cancel` | lista: docenti della classe (e il supplente del giorno), presidenza; note sanitarie: scrive e annulla l'amministrazione, leggono amministrazione e docenti della classe, ogni lettura in `audit_log` |
| Giustificazioni | `POST justifications`, `justifications/:id/accept`                                  | genitore, studente maggiorenne, docenti; deroga: coordinatore o presidenza |
| Note        | `classes/:id/notes`, `POST notes`, `notes/:id/cancel`                                   | docenti della classe             |
| Studente    | `GET students/:id/overview`                                                             | lettura: famiglia, studente, docenti, presidenza |
| Cruscotto   | `GET /me/today`: ore da firmare (dall'orario, se c'è), giustificazioni da accettare, studenti a rischio | lettura: personale, sulle proprie cattedre |
| Comunicazioni | `POST communications`, `GET /me/communications`, `GET /me/communications/page?limit=&cursor=` (a pagine, `{ items, nextCursor }`), `GET communications/:id`, `communications/:id/read` (presa visione), `communications/:id/receipts`, `communications/:id/cancel` | scuola: presidenza e segreteria; classe: i suoi docenti; persone: personale. Prese visione: autore e presidenza |
| Colloqui    | `POST meeting-slots`, `POST meeting-slots/recurring` (ogni settimana a blocchi fino a una data, senza i giorni di chiusura), `POST meeting-days` (colloqui generali, presidenza e segreteria), `meeting-slots/:id/cancel`, `GET /me/meeting-slots`, `GET students/:id/meeting-slots`, `POST meeting-bookings`, `meeting-bookings/:id/cancel` | orari: docenti; prenotazioni: genitore o tutore, per i propri figli, con i docenti della loro classe |
| Orario      | `POST timetable-entries`, `timetable-entries/:id/end`, `GET classes/:id/timetable` (con monte ore annuale), `POST timetable-imports/preview` e `POST timetable-imports` (file CSV, anteprima e poi tutto o niente), `POST slot-times`, `slot-times/:id/end`, `GET slot-times` (orario delle ore) | presidenza e segreteria; lettura anche famiglie e studenti della classe |
| Scrutini    | `POST scrutinies`, `GET students/:id/report-cards` (pagelle dello studente, scrutini chiusi), `GET scrutinies/:id/report-cards/:studentId/pdf` (pagella in PDF), `GET classes/:id/scrutinies`, `GET scrutinies/:id`, `scrutinies/:id/grades`, `scrutinies/:id/behaviour`, `scrutinies/:id/close` | apre, comportamento e chiusura: coordinatore della classe o presidenza; proposte: docente della materia; lettura: docenti della classe |
| PEI e PDP   | `GET student-plan-templates`, `GET plan-measure-vocabulary` (misure comuni con codice stabile, per il personale), `GET students/:id/plans`, `POST students/:id/plans` (nuova versione, con `measures`), `GET student-plans/:id`, `GET students/:id/plan-measures?subjectId=` (misure in vigore, solo amministrazione e docenti della classe); PFI: `students/:id/pfi-tutors` (nomina, `pfi-tutors/:id/cancel`), `GET /me/pfi-tutees?schoolYearId=` (i miei tutorati, con la classe), `GET pfi-tutors?schoolYearId=` (tutti i tutor dell'anno, per chi tratta i dati particolari) | scrivono presidenza, segreteria e docenti della classe; leggono i genitori; ogni lettura in `audit_log` |
| Agenda      | `GET classes/:id/agenda` (verifiche e compiti), `POST assessments`, `POST assessments/check`, `assessments/:id/cancel` | docente con la cattedra della materia; lettura anche famiglie e studenti della classe |
| Organi collegiali | `GET body-meetings/:id` (verbali con `points` se scritti per punto), `POST body-meetings/:id/minutes` (nuova versione: `body` in testo unico o `points: [{ agendaItemId, text }]`), `body-meetings/:id/minutes/:version/approve` | verbale: chi presiede o il segretario; approva chi presiede |
| Moduli e consensi | `POST consent-forms`, `GET consent-forms` (con le risposte: tutti per l'amministrazione, i propri per un docente), `consent-forms/:id/withdraw`, `GET consent-forms/:id/status`, `GET /me/consent-requests`, `GET students/:id/consent-requests` (moduli di uno studente con chi ha risposto e quando, per l'amministrazione), `consent-requests/:id/answer`, `consent-responses/:id/revoke` | inviano amministrazione e docenti delle classi; rispondono genitori e studenti maggiorenni |
| Organigramma | `GET organigram?schoolYearId=` (dirigenza dai ruoli, incarichi in corso per tipo, coordinatori delle classi, dipartimenti e commissioni con i componenti), `POST staff-assignments`, `staff-assignments/:id/cancel` | scrive e annulla la presidenza; legge tutto il personale, non le famiglie |
| Dati del generatore dell'orario | `GET timetable-generator?schoolYearId=` (settimana, cattedre da collocare senza il sostegno con le ore, docenti con ore in cui non ci sono e desiderata, aule, ore per classe), `POST timetable-generator/settings`, `loads/:teachingId`, `teachers/:userId`; si riscrivono sul posto (sono piani, non atti); solo segreteria e presidenza; `support_not_generated`, `settings_required`, `not_a_teacher` e i problemi della settimana (`afternoon_outside_week`, `unavailable_outside_week`, …) |
| Bozze dell'orario | `POST timetable-generator/drafts` (solo `presidenza`; seme e mosse facoltativi; `settings_required`, `data_incomplete`), `GET timetable-generator/drafts?schoolYearId=` (stato `queued`/`running`/`done`/`failed`, costi, regole violate), `GET timetable-generator/drafts/:id` (ore collocate con classe, materia, docenti e aula; problemi e violazioni in italiano); le genera il worker; `POST timetable-generator/drafts/:id/publish` (`validFrom`; solo `presidenza`) la rende l'orario in vigore delle sue classi: le ore aperte si chiudono il giorno prima, le nuove valgono fino alla fine dell'anno (`draft_not_ready`, `draft_not_valid`, `already_published`, `timetable_starts_later`, `teacher_busy_elsewhere`); `GET timetable-generator` ha anche `problems`, cosa impedisce oggi una bozza |
| Fondo d'istituto (MOF) | `GET compensation?schoolYearId=` (assegnazioni con budget, lordo Stato, ripartito e disponibile; tariffe del CCNL), `POST compensation/funds`, `funds/:id/variations`, `funds/:id/lines`, e i rispettivi `…/:id/cancel`; solo `compensation.manage` (DS e DSGA); `over_budget` e `negative_budget` quando non c'è spazio |
| Nomine | `POST appointments` (il DS, una per persona, protocollate e notificate; `over_line` oltre la voce), `GET appointments?schoolYearId=` (DS e DSGA), `GET appointments/mine`, `POST appointments/:id/accept`, `…/decline` (con motivo), `…/cancel` (revoca del DS) |
| Rendiconti e liquidazione | `POST appointments/:id/report` (la persona nominata), `POST appointments/reports/:id/withdraw`, `…/:id/review` (il DS: `approve` fino a quanto spetta o `reject` con nota), `POST appointments/reports/pay` (il DSGA, più rendiconti insieme), `GET appointments/payroll` e `payroll.csv` (prospetto per persona e voce, con il lordo Stato) |
| Fascicolo del personale | `GET staff-records/:userId` (la segreteria del personale o la persona: stato giuridico in vigore e storia, titoli, documenti del fascicolo personale), `POST staff-records/:userId/file` (apre il fascicolo nel protocollo, VII), `…/degrees`, `POST staff-degrees/:id/cancel`, `POST staff-contracts/:id/cancel`; `POST staff-requests/contracts` accetta anche qualifica, rapporto, classe di concorso, plesso e cessazione |
| Parametri della scuola | `GET`/`POST school/{grade,sign-in,scrutiny,organisation,risk,hours,grade-scale,deliberation,staff-leave,textbook-caps}-settings`, `GET`/`POST /school/plan-deadlines`; `GET`/`POST school/assessment-limits` (in lettura con la delibera che li ha fissati), `GET`/`POST school/guardian-settings` (maggiorenni), `GET`/`POST school/messaging-settings` (orari dei messaggi, in lettura per tutta la scuola), `POST school/calendar-settings` (in lettura in `GET school-years/:id/calendar`) | scrive la presidenza; leggono il personale |
| Notifiche | `GET`/`POST /me/notification-preferences` (le mie scelte per tipo e canale), `GET /me/notifications`; `GET school/notification-defaults` (ogni tipo × canale con `mode` della scuola e `registerMode` suggerito), `POST school/notification-defaults` (`defaults`: uno o più tipi e canali, gli altri restano; mai `invitation`) | vale la scelta della persona, poi quella della scuola, poi il suggerimento del registro; la scuola la cambia la presidenza, ogni modifica in `audit_log` |

Errori sempre nella forma di `ApiErrorSchema`; le regole del database diventano codici stabili:
`invalid_reference` (400), `already_exists` (409), `rule_violated` (422).

Codici delle regole dei moduli: `assessment_limit_exceeded` (422, troppe verifiche nel giorno o
nella settimana; `POST assessments/check` risponde prima con gli stessi conflitti);
`admin_required`, `class_teacher_required`, `staff_required` (403, chi può pubblicare a chi),
`no_recipients` (422), `unknown_recipient` (400); colloqui: `slot_overlaps`, `slot_in_past`,
`slot_cancelled`, `slot_full`, `already_booked`, `booking_overlaps` (422), `not_your_teacher` (403);
orario: `teacher_double_booked`, `timetable_entry_exists` (422), `outside_school_year` (400);
scrutini: `council_chair_required` (403), `scrutiny_closed`, `scrutiny_incomplete`,
`credit_upper_band_not_allowed`, `no_students` (422), `period_not_of_class_year` (400);
PEI e PDP: `plan_access_denied`, `plan_read_only` (403), `unknown_section`, `unknown_subject`,
`empty_measure`, `duplicate_measure`, `too_many_measures` (400);
lezioni e supplenze: `substitution_subject_mismatch`, `due_before_assigned`,
`substitute_not_teacher`, `teaching_not_valid_on_date` (400), `substitute_is_absent_teacher`,
`substitute_busy`, `substitution_signed` (422), `not_your_assignment` (403); presenze:
`clock_time_not_allowed`, `authorisation_not_allowed`, `authoriser_required`, `authoriser_mismatch`,
`authoriser_not_admin`, `not_a_guardian` (400), `student_out_of_class` (422); orario delle ore:
`slot_time_exists` (422); fuori classe: `student_absent` (422); permessi: `invalid_weekdays`,
`permission_not_applicable` (400), `justification_not_required` (422); annotazioni:
`communication_required`, `communication_not_allowed`, `note_required`, `invalid_slots`,
`communication_not_for_class` (400); provvedimenti: `recorder_required` (403), `days_required`,
`days_not_allowed`, `start_required`, `dates_out_of_order`, `body_not_competent`,
`note_not_linkable` (400); PCTO: `invalid_hours` (400); sicurezza: `slot_required` (400), `outside_school_hours` (422),
`health_access_denied` (403).

## Previsto

- Autenticazione per applicazioni di terzi (token con ambiti limitati, revocabili, legati a una
  scuola). Quella per le persone c'è già: `docs/auth.md`.
- Un client TypeScript generato dall'OpenAPI e pubblicato su npm.
- Webhook per gli eventi (voto inserito, assenza da giustificare), firmati.
