# Modello dei dati

> **Approvato il 19/10/2026: versione completa del registro core**, da raffinare con l'uso.
> Schema: `packages/db/src/schema/`. Migrazioni: `packages/db/drizzle/`.
> Riferimento per le regole: giua@school (stesso dominio, licenza AGPL).

## Tre garanzie che valgono per ogni tabella

1. **Isolamento**: ogni tabella con dati di scuola ha `school_id` e la policy `own_school`
   (`packages/db/drizzle/0003_core_rls.sql`). Un test fallisce se una tabella non ha la RLS
   (`packages/db/src/core-model.test.ts`).
2. **Riferimenti nella stessa scuola**: le chiavi esterne includono la scuola
   (`sameSchool()` in `packages/db/src/schema/columns.ts`). Le chiavi esterne normali aggirano
   la RLS: senza questa regola un voto della scuola A potrebbe puntare a uno studente della B.
3. **Gli atti non si cancellano**: voti, eventi di presenza, giustificazioni, lezioni, firme e
   note si **annullano** una sola volta, con autore e motivo (`cancellationColumns()`). Per
   l'applicazione non esistono `DELETE` né modifiche del contenuto: lo impongono i permessi del
   database e un trigger.

**Flussi ibridi, carta e registro (HYB-1).** Ogni atto che una persona fa nel registro (presa
visione, firma, consenso, giustificazione) si può fare anche su carta, se la scuola lo sceglie:
per ogni passo `register`, `paper` o `both` (`ActChannel`, `packages/domain/src/paper-or-register.ts`,
una colonna `text` della scuola con valore iniziale, letta con `actChannelOf`). La carta firmata
la registra la segreteria in una tabella di **registrazioni su carta** per flusso, fatta come
`substitution_paper_signatures`: `tenantColumns()`, l'atto a cui si riferisce, poi
`paperRecordColumns()` (`recorded_by` e l'annullamento) e `standingRecordIndex()` (una sola riga
valida per atto); grant `SELECT, INSERT` e `UPDATE` delle sole colonne di annullamento, con il
trigger `guard_cancellation`. Quello che il flusso scrive in più (la data sul foglio, chi ha
firmato) sono colonne sue. Lo stato di un atto è `actProgress`: fatto nel registro (vince sempre),
su carta (solo dove la scuola usa la carta) o non ancora.

## Struttura della scuola

| Tabella           | Prefisso | Cosa rappresenta                                                       |
|-------------------|----------|------------------------------------------------------------------------|
| `schools`         | `sch`    | l'istituto (il tenant), con codice meccanografico                      |
| `campuses`        | `plx`    | plesso o sede                                                          |
| `school_years`    | `yr`     | anno scolastico con date di inizio e fine                              |
| `periods`         | `prd`    | periodi di valutazione (trimestre, quadrimestre, pentamestre, altro)  |
| `courses`         | `crs`    | indirizzo di studio                                                    |
| `class_groups`    | `cls`    | classe: anno di corso (1–5) + sezione, per anno scolastico, con indirizzo e sede |
| `study_groups`    | `grp`    | gruppi: religione, attività alternativa, articolazioni, lingue, altro  |
| `study_group_members` | —    | iscrizioni che fanno parte di un gruppo (anche da classi diverse)      |
| `subjects`        | `sbj`    | materie, con codice ministeriale                                       |
| `teachings`       | `tch`    | cattedra: docente × classe (o gruppo) × materia; curricolare, ITP in compresenza, sostegno, religione; date per le supplenze |

## Persone e ruoli

| Tabella           | Prefisso | Cosa rappresenta                                                       |
|-------------------|----------|------------------------------------------------------------------------|
| `users`           | `usr`    | chi accede; **globale**: la stessa persona può stare in più scuole. L'app la vede solo se ha un ruolo nella scuola corrente |
| `memberships`     | `mbr`    | utente × scuola × ruolo (dirigente, vicepreside, collaboratore del DS, docente, coordinatore, segreteria, DSGA, assistenti amministrativi delle due aree, assistente tecnico, collaboratore scolastico, animatore digitale, referenti, genitore, studente) |
| `students`        | `stu`    | anagrafica; può avere un utente, se accede                             |
| `enrollments`     | `enr`    | studente × classe, con date di ingresso e uscita (trasferimenti)       |
| `guardianships`   | `gdn`    | genitore o tutore × studente, con i permessi (giustificare, ricevere comunicazioni) |

## Registro

| Tabella             | Prefisso | Cosa rappresenta                                                     |
|---------------------|----------|----------------------------------------------------------------------|
| `lessons`           | `lsn`    | ora di lezione: data, ora, durata, classe o gruppo, materia, argomento, compiti. Si annulla; solo `topic` si corregge, e solo con la versione precedente in `lesson_topic_revisions` (REG-3) |
| `lesson_topic_revisions` | `ltr` | correzione dell'argomento di una lezione: il testo sostituito, chi l'ha sostituito e quando; solo in aggiunta. Corregge chi ha firmato l'ora, entro i giorni scelti dalla scuola (`schools.topic_correction_days`, 0 = solo il giorno della lezione) |
| `lesson_signatures` | —        | firma di un docente sulla lezione (più firme in compresenza)         |
| `grades`            | `grd`    | voto come scritto («6+») e come numero (6,25 con la scala della scuola), tipo, peso, visibilità alle famiglie |
| `attendance_events` | `abs`    | assenza, ritardo, uscita anticipata, assenza oraria (con minuti)    |
| `justifications`    | `jst`    | giustificazione; accettata una volta; può rientrare nelle deroghe    |
| `notes`             | `nte`    | nota disciplinare o didattica (`kind`), con la categoria della scuola (`category_id`, vuota per le note dell'8/11 e prima); senza studenti collegati vale per la classe |
| `note_categories`   | `nct`    | categoria di nota decisa dalla scuola (merito, compiti o materiale mancanti, solo informativa, …): tipo di base, se conta come disciplinare, se è visibile alle famiglie in partenza, posto nell'ordine; si cambia, si riordina, si mette fuori uso, non si cancella |
| `note_students`     | —        | studenti a cui si riferisce una nota                                 |
| `audit_log`         | `aud`    | chi ha fatto cosa, persona, agente o sistema; solo in aggiunta      |

## Moduli del 20/10/2026

| Tabella             | Prefisso | Cosa rappresenta                                                     |
|---------------------|----------|----------------------------------------------------------------------|
| `assessments`       | `asm`    | verifica programmata: classe, materia, data, tipo, `study_group_id` (vuoto = tutta la classe; di un gruppo conta solo per i suoi studenti); si annulla, non si cancella. Limiti al giorno e alla settimana in `schools`, con i tipi che contano (`counted_assessment_kinds`, default tutti). La prova (allegati `assessment`) si mostra alla classe una volta: `papers_released_at` e `papers_released_by`, insieme o nessuno; da quando lo sceglie la scuola (`schools.assessment_paper_release`, default `day_after`; `assessment_paper_class_teachers_read`, default no) |
| `api_clients`       | `apc`    | strumento esterno registrato dalla scuola (PRV-2), client pubblico OAuth 2 senza segreto: nome, indirizzi di ritorno esatti, permessi (`assessments.read`, `grade_proposals.write`); si archivia, non si cancella. Durata dell'accesso e conservazione dei punti in `schools` (`client_token_minutes`, 480; `client_keep_points`, vero) |
| `client_grants`     | `cgr`    | consenso di un docente a uno strumento: permessi, metodo d'accesso del docente, indirizzo di ritorno, hash del codice (un minuto, una volta, con la sfida PKCE S256) e poi del token, scadenza, ultimo uso; si revoca (docente o presidenza), non si cancella. Codice e token portano davanti la scuola, per aprire la sua transazione prima di cercarli |
| `grade_proposals`   | `gpr`    | voto proposto da uno strumento per uno studente di una verifica: voto scritto e numero, commento, punti e massimo (solo se la scuola li conserva, mai nel voto, mai a studenti e famiglie); una sola in attesa per studente e verifica; diventa voto con la conferma del docente (`grade_id`, `confirmed_at`), si scarta con motivo |
| `communications`    | `com`    | comunicazione o circolare: ambito (scuola, classe, persone), selezione dell'autore, testo; si ritira, non si modifica |
| `communication_recipients` | — | destinatario risolto alla pubblicazione, con la presa visione (`read_at`, scritta una volta) |
| `meeting_slots`     | `mts`    | orario di ricevimento di un docente: inizio, durata, capienza, luogo, `meeting_day_id` (vuoto = ricevimento ordinario), `online_url` (colloquio online, solo https: lo vedono il docente e chi ha prenotato); si annulla |
| `meeting_days`      | `mtd`    | pomeriggio di colloqui generali: giorno, dalle–alle, minuti del blocco, luogo, classi (vuoto = tutte), `blocks_per_teacher` (dalla scelta della scuola, `schools.meeting_day_blocks_per_teacher`, 1 all'inizio, fissato alla pubblicazione); solo in aggiunta |
| `meeting_bookings`  | `mtb`    | prenotazione di un genitore per un figlio; una sola valida per studente e orario; capienza imposta da un trigger |
| `timetable_entries` | `tte`    | ora dell'orario settimanale: cattedra della classe, giorno (1 = lunedì), ora, durata, validità; si chiude, non si modifica |
| `scrutinies`        | `scr`    | scrutinio di una classe per un periodo; finale se è l'ultimo periodo; chiuso una volta, poi congelato; `published_at` e `published_by`: il tabellone pubblicato alle famiglie (dopo la chiusura, una volta, SCR-3) |
| `scrutiny_grades`   | —        | studente × materia: media del periodo all'apertura (o all'ultimo ricalcolo, `recomputed_at`) e proposta del docente (1–10) |
| `scrutiny_students` | —        | studente: voto di comportamento, media finale e credito scolastico alla chiusura |
| `student_plans`     | `pln`    | versione di un PEI o PDP: sezioni del modello in JSON e, dal 20/10, `measures` (strumenti compensativi e misure dispensative strutturati, per materia o per tutte); solo aggiunta, ogni lettura registrata |

## Registro di classe completo (20/10/2026)

| Tabella                | Prefisso | Cosa rappresenta                                                  |
|------------------------|----------|-------------------------------------------------------------------|
| `lesson_signatures`    | —        | in più: `role` della firma (curricolare, ITP in compresenza, sostegno, religione, supplente) e, per il supplente, la supplenza che la autorizza |
| `substitutions`        | `sub`    | supplenza: un'ora (data, ora) della cattedra di un docente assente coperta da un collega, autorizzata da dirigente o vicepreside; si annulla finché non è firmata; `seen_at` = presa visione del supplente (una volta); `kind` = `cover` o `anticipation` (SUB-6: il supplente fa ora la sua ora `moved_slot`, l'ultima della classe, e la classe esce prima: l'uscita è `class_event_id`, annullata con la supplenza; SUB-8: nell'ora anticipata chi anticipa firma la propria materia, o come supplente se la scuola sceglie `schools.cover_anticipation_signature = 'substitute'`) |
| `substitution_paper_signatures` | `sbp` | «firmato sul foglio» (SUB-7): segreteria o presidenza segnano che il supplente ha firmato il foglio in portineria; chi (`recorded_by`) e quando (`created_at`); una sola riga valida per supplenza, si annulla con motivo e non si cancella; conta come presa visione e firma dell'ora dove la scuola usa la carta (`schools.substitution_acknowledgement`, `schools.substitution_lesson_signature`: `register`, `paper` o `both`, all'inizio `both`) |
| `substitution_sheets`  | `sbs`    | il foglio firme di un giorno (SUB-7), uno per scuola e giorno, solo per allegarne la scansione firmata (allegati `substitution_sheet`, per segreteria e presidenza) |
| `lesson_paper_signatures` | `lps` | «firmata sul foglio» (HYB-11): segreteria o vicepresidenza riportano nel registro che un docente ha firmato un'ora della classe sul foglio del giorno (classe, giorno, ora, docente, materia; anche senza una lezione nel registro); chi (`recorded_by`) e quando (`created_at`); una sola riga valida per ora e docente, si annulla con motivo; conta come ora firmata dove la scuola firma su carta (`schools.lesson_signature_channel`: `register`, `paper` o `both`, all'inizio `register`), senza diventare la firma del docente in `lesson_signatures` |
| `class_day_sheets`     | `cds`    | il foglio del giorno di una classe (HYB-11), uno per classe e giorno, solo per allegarne la scansione firmata (allegati `class_day_sheet`: la segreteria allega, leggono i docenti della classe) |
| `evacuation_roll_calls` | `evr`   | l'appello al punto di raccolta (HYB-11): classe, giorno, ora dell'elenco, ora dell'appello, attesi, presenti, mancanti e non attesi (id degli studenti della classe), da dove (`register`: il docente; `paper`: la segreteria dal foglio spuntato, scansione negli allegati `evacuation_roll_call`), la prova di evacuazione della classe quel giorno (`class_event_id`, se annotata); una sola riga valida per classe, giorno e ora; si annulla con motivo. Chi lo salva lo sceglie la scuola (`schools.evacuation_roll_call_channel`, all'inizio `both`) |
| `homework_assignments` | `hwk`    | compito assegnato con una lezione, con data di consegna; si annulla, non si modifica |
| `attendance_events`    | `abs`    | in più `standing_permission_id` (evento coperto da un permesso permanente) e, per ritardi e uscite: `clock_time` (ora effettiva) e chi ha autorizzato (`authorisation`: docente, presidenza, richiesta del genitore; `authorised_by`). Le righe di prima restano valide |
| `out_of_class_activities` | `ooc` | studente fuori dall'aula per un'attività della scuola (PCTO, orientamento, sportello, gara, assemblea, altro) dalla ora alla ora: presente per il registro e per la validità, mostrato nell'appello dell'ora; si annulla |
| `religion_choices`     | `rlc`    | scelta sull'insegnamento della religione cattolica per l'anno: religione, attività alternativa, studio assistito, studio libero, uscita da scuola; una valida per studente e anno. Dato di categoria particolare (GDPR art. 9) |
| `exemptions`           | `exm`    | esonero con date (es. dalle esercitazioni pratiche di scienze motorie): compare nell'appello |
| `standing_permissions` | `prm`    | permesso permanente della presidenza: uscita anticipata o ingresso posticipato a un'ora fissa in certi giorni, con date; precompila l'appello, gli eventi coperti non si giustificano e, se indicato, rientrano nelle deroghe |
| `class_events`         | `cev`    | annotazione del registro di classe per un giorno o alcune ore: assemblea di classe, sciopero, uscita didattica, prova di evacuazione, comunicazione letta in classe (collegata, così la lettura risulta), stage, entrata posticipata e uscita anticipata della classe decise la mattina per un'assenza (SUB-6: sempre con le ore; `notice_id` = la comunicazione che ha avvisato famiglie e studenti, ritirata con l'annotazione; SUB-8: anche quando la scrive un docente con `POST class-events`, e se si annulla l'ultima del giorno le famiglie ricevono un avviso che lo dice), altro; si annulla |
| `disciplinary_measures` | `dsc`   | provvedimento disciplinare su uno studente: organo (consiglio di classe o d'istituto), tipo (ammonizione, sospensione, sospensione con obbligo di frequenza, attività a favore della comunità, altro), date, giorni; visibile solo a presidenza, docenti della classe, genitori e studente; si annulla |
| `disciplinary_appeals` | `dap`    | ricorso all'organo di garanzia contro un provvedimento: chi lo presenta, quando, motivi; decisione (accolto, respinto) una volta sola, l'accolto annulla il provvedimento (dal 21/10, REG-9) |
| `disciplinary_measure_notes` | — | note disciplinari a cui il provvedimento fa seguito                |
| `lesson_tags`          | —        | la lezione conta per Educazione civica e/o orientamento; scritta con la lezione, mai modificata |
| `pcto_activities`      | `pct`    | ore di PCTO di uno studente: attività, date, tutor, ore (in minuti); si annulla |
| `extracurricular_activities` | `xca` | attività della classe fuori orario che conta per un monte annuo (orientamento nelle classi I e II, DM 328/2022): data, minuti, descrizione; conta solo dove non valgono le sole ore curricolari; si annulla (dal 21/10, REG-12) |
| `student_health_notes` | `hln`    | nota sanitaria per la sicurezza (farmaco salvavita, allergia grave, altro): la scrive l'amministrazione, la leggono solo amministrazione e docenti della classe, ogni lettura in `audit_log` senza il testo; si annulla |
| `slot_times`           | `slt`    | orario delle ore della scuola (1ª ora 8:00–8:55…), con validità; si chiude, non si modifica. Con l'orario della classe dà i minuti persi da un ritardo o un'uscita |

## Oltre il registro di classe (21/10/2026)

| Tabella                | Prefisso | Cosa rappresenta                                                  |
|------------------------|----------|-------------------------------------------------------------------|
| `calendar_closures`    | `cld`    | giorni senza lezione inseriti dalla scuola (festa del patrono, vacanze del calendario regionale, chiusura deliberata, sospensione straordinaria) per tutta la scuola, un plesso o una classe; si annulla. Le festività nazionali si calcolano, non si salvano. In più: `school_years.lessons_start_on`/`lessons_end_on` (primo e ultimo giorno di lezione) e, in `schools`, `lesson_weekdays` e `annual_minutes_basis` |
| `calendar_extra_days`  | `cxd`    | giorno di lezione aggiuntivo (sabato di recupero) per scuola, plesso o classe: giorno di lezione anche fuori dai giorni della settimana, con un orario datato per quel giorno; festività e chiusure prevalgono; si annulla (dal 21/10, CAL-1) |
| `scrutiny_students`    | —        | in più `outcome` (ammesso, non ammesso, giudizio sospeso, anno non valido) e `outcome_motivation`, decisi a scrutinio finale aperto; `religion_kind` (`catholic_religion` o `alternative_activity`, la scelta dell'anno quando è stato scritto) e `religion_judgement`: il giudizio di religione o dell'attività alternativa, fuori dalla media, congelato con lo scrutinio (SCR-2) |
| `scrutiny_debts`       | `dbt`    | carenza di un giudizio sospeso: materia, voto dello scrutinio, cosa recuperare; cambia solo a scrutinio aperto |
| `recovery_results`     | `rcv`    | esito della prova di recupero di una carenza (data, voto); uno valido per carenza; si annulla |
| `recovery_opt_outs`    | `rop`    | dichiarazione di non avvalersi del corso di recupero di una carenza (O.M. 92/2007, art. 7): data, chi (`declarer`: `guardian`, `student` maggiorenne, `office` per una su carta), `declared_by`; una valida per carenza; si annulla. Regole in `schools.recovery_opt_out_by_adult_student` (sì) e `schools.recovery_opt_out_deadline_days` (nessun termine) |
| `deferred_outcomes`    | `dfo`    | completamento dello scrutinio a settembre: ammesso o non ammesso (con motivazione), nuova media e credito (III e IV); uno valido per studente; si annulla |
| `scrutiny_minutes`     | `vrb`    | verbale dello scrutinio, una riga per versione; una versione si approva una volta, poi niente più versioni |
| `class_groups`         | —        | in più `coordinator_id`: il coordinatore della classe (presiede il consiglio su delega) |
| `schools`              | —        | in più `max_debt_subjects`: oltre quante insufficienze la proposta è la non ammissione (criterio del collegio); `scrutiny_minutes_template` e `scrutiny_minutes_labels`: il modello del verbale con i segnaposto e le parole degli esiti (vuoto = proposta del registro, CONF-10); `scrutiny_recompute_keeps_edited`: al ricalcolo delle proposte quelle scritte dal docente restano (vero, all'inizio) o sono sostituite (SCR-1); `religion_judgement_scale`: la scala dei giudizi di religione e attività alternativa, dal più basso (vuoto = proposta del registro, SCR-2); `tabellone_suspension` (`shown` \| `pending`) e `tabellone_visible_days` (vuoto = senza limite): come il tabellone alle famiglie mostra il giudizio sospeso e per quanti giorni resta visibile (SCR-3) |
| `support_courses`      | `spc`    | corso di recupero, sportello didattico o potenziamento: materia (obbligatoria per recupero e sportello), docente, date, capienza; si annulla |
| `support_enrollments`  | `spe`    | studente iscritto a un corso, eventualmente per una carenza dello scrutinio (`debt_id`); esito del corso scritto una volta; il ritiro è un annullamento |
| `support_sessions`     | `sps`    | incontro del corso: data, durata, argomento; si annulla |
| `support_attendance`   | —        | presenza di ogni iscritto a un incontro, scritta con l'incontro |
| `guardianships`        | —        | in più `access_denied` e `access_denied_reason`: tutore escluso da un provvedimento del giudice, non vede nulla e non compare (solo l'amministrazione lo vede) |
| `pickup_delegations`   | `dlg`    | persona delegata da un genitore a ritirare uno studente minorenne: nome, documento, validità; si annulla |
| `schools`              | —        | in più `adult_guardian_access` (tutto, solo comunicazioni, niente) e `adult_guardians_can_justify` per gli studenti maggiorenni; `adult_students_choose`: se lo studente maggiorenne sceglie da sé (FAM-1, sì all'inizio) |
| `adult_student_consents` | `acs`  | scelta dello studente maggiorenne su che cosa vedono i genitori, per area (`record`: voti, assenze, note, documenti, colloqui; `communications`); vale l'ultima, le precedenti restano; mai modificata né cancellata |
| `consent_forms`        | `cnf`    | modulo da accettare o rifiutare (autorizzazione, liberatoria foto, adesione, altro): testo in una versione, scadenza; una nuova versione punta alla precedente, che viene ritirata; si ritira, non si modifica |
| `consent_requests`     | `cnr`    | studente a cui il modulo si riferisce, con la classe alla pubblicazione |
| `consent_responses`    | `cns`    | risposta (accetta, rifiuta), chi ha risposto (genitore o studente maggiorenne) e quando; la revoca è un annullamento, poi si può rispondere di nuovo |
| `communications`       | —        | in più `consent_form_id`: la comunicazione chiede una risposta, oltre alla presa visione |
| `field_trips`          | `trp`    | uscita didattica (un giorno, eventualmente alcune ore) o viaggio d'istruzione di più giorni: meta, date, organizzatore, modulo di autorizzazione, approvazione della presidenza (una volta); si annulla |
| `field_trip_classes`   | —        | classi per cui è l'uscita: le loro ore non si firmano mentre dura |
| `trip_participants`    | `tpp`    | studente che partecipa: fuori classe ma presente mentre l'uscita dura; il ritiro è un annullamento |
| `trip_companions`      | `tpc`    | docente accompagnatore; il ritiro è un annullamento |
| `trip_companion_hours` | `tcm`  | ore di un accompagnatore fuori orario in un giorno dell'uscita approvata (il compenso resta fuori): le registra il docente o la presidenza; si annullano (dal 21/10, TRIP-2) |
| `schools`              | —        | in più `students_per_companion` (default 15) e `trip_disability_companion_ratio` (studenti con disabilità per accompagnatore in più; default 1, vuoto = nessuno in automatico) |
| `schools`              | —        | in più `attendance_warning_share` (default 0,80, fra 0 escluso e 1): da quale quota delle assenze consentite lo studente è «vicino al limite» per docente, famiglia e statistiche; i 3/4 di frequenza restano di legge |
| `student_annual_minutes` | `sam`  | monte ore personale di uno studente in un anno (TT-2: orario ridotto, religione non svolta, esonero, altro atto) con motivo, atto (`reference`) e chi l'ha registrato; mai oltre quello della classe; il limite delle assenze si calcola sull'ultimo non annullato; si annulla, un cambio è una riga nuova |
| `schools`              | —        | in più `personal_minutes_reasons` (motivi ammessi per il monte ore personale, all'inizio tutti e quattro) e `personal_minutes_reference_required` (se l'atto è obbligatorio, vero all'inizio) |
| `staff_absences`       | `sab`    | assenza del personale per giorni o per alcune ore di un giorno, con il tipo (ristretto all'amministrazione, può rivelare la salute); si annulla |
| `staff_availability`   | `avl`    | «ora a disposizione» settimanale di un docente, con validità, nota e il tipo della scuola (`type_id`, vuoto = senza tipo; la colonna `kind` resta solo per le righe del 7/11); si annulla |
| `availability_types`   | `avt`    | tipo di ora a disposizione deciso dalla scuola (potenziamento, progetto, «D» del sostegno, …) con il suo posto nell'ordine; si rinomina, si riordina, si mette fuori uso, non si cancella |
| `hour_bank_entries`    | `hbk`    | movimento della banca delle ore: minuti dovuti (permesso breve), recuperati (con la supplenza collegata), rettifica; si annulla |
| `conversations`        | `cnv`    | conversazione tra un membro del personale e la famiglia di uno studente (o lo studente maggiorenne), con l'oggetto |
| `messages`             | `msg`    | messaggio: scritto una volta, mai modificato né cancellato |
| `message_reads`        | —        | presa visione di un messaggio da parte di un lettore, una volta |
| `message_reports`      | `mrp`    | messaggio segnalato alla presidenza, con l'esito della gestione (una volta) |
| `schools`              | —        | in più `messaging_weekdays`, `messaging_from`, `messaging_to`: quando si può scrivere |
| `notification_outbox`  | `ntf`    | notifica da consegnare a una persona su un canale (email, push), subito o nel riepilogo di un giorno; porta il tipo e l'id dell'atto, non il contenuto; `scheduled_for` = non prima di quell'istante (promemoria di un colloquio); si aggiorna solo lo stato di consegna, mai cancellata |
| `notification_preferences` | —    | scelta di una persona per tipo e canale (subito, riepilogo, niente); senza riga vale la scelta della scuola |
| `school_notification_defaults` | — | scelta della scuola per tipo e canale, per chi non ha scelto (CONF-3); la cambia la presidenza, ogni modifica in `audit_log`; senza riga vale il suggerimento del registro (push subito, email nel riepilogo, supplenza subito su entrambi) |
| `schools`              | —        | in più `digest_time` (ora del riepilogo giornaliero, default 18:00), `meeting_reminder_days` e `meeting_reminder_time` (promemoria dei colloqui: giorni prima, null = nessuno, default 1 alle 18:00) |
| `schools`              | —        | in più `publish_school_rule`, `publish_campus_rule`, `publish_class_rule`, `publish_people_rule`: chi pubblica comunicazioni per ambito oltre alla presidenza (default `admin`, `admin`, `class_teachers`, `staff`; `site_head` = il referente di quel plesso nell'organigramma, CONF-4) |
| `attachments`          | `att`    | file allegato a un atto (comunicazione, compito, modulo, PEI/PDP, verbale dello scrutinio, domanda del personale `staff_request`): nome pulito, tipo letto dal contenuto, dimensione, SHA-256, chiave di storage fatta dal server; si ritira, mai cancellato |
| `school_documents`     | `doc`    | documento di una cattedra (piano di lavoro, programma svolto, relazione finale) o di una classe quinta (documento del 15 maggio), con lo stato bozza → consegnato → approvato; approvato è definitivo |
| `document_versions`    | `dov`    | versione del testo di un documento: solo aggiunta, e solo in bozza |
| `collegial_bodies`     | `bod`    | organo collegiale dell'anno: consiglio di classe (uno per classe), collegio dei docenti, dipartimento, consiglio d'istituto, giunta, organo di garanzia, commissione; si annulla |
| `body_members`         | `bmb`    | componente nominato (presidente, segretario, membri di un dipartimento o del consiglio d'istituto) con date; i docenti della classe, i rappresentanti eletti e, per il collegio, tutti i docenti sono componenti di diritto senza riga |
| `body_meetings`        | `bmt`    | convocazione: data e ora, luogo, motivo dell'urgenza se il preavviso è breve; si annulla |
| `agenda_items`         | `agi`    | punto dell'ordine del giorno, in ordine |
| `meeting_attendance`   | `mat`    | convocato (fissato alla convocazione) e presenza, con assenza giustificata; bloccata quando il verbale è approvato |
| `meeting_minutes`      | `mmn`    | verbale della riunione in versioni, approvato una volta, poi niente più versioni |
| `elections`            | `elc`    | risultati di un'elezione di rappresentanti (organo, classe, componente, seggi, data); niente voto online; si annulla |
| `election_candidates`  | `ecd`    | candidato con i voti e se eletto (deciso dal dominio, sorteggio in caso di parità) |
| `schools`              | —        | in più `convocation_notice_days` (giorni di preavviso, default 5) e `convocation_notice_by_kind` (preavviso per tipo di organo, `{"school_council": 7}`; un tipo assente usa quello della scuola) |
| `enrollments`          | —        | in più `end_reason` (trasferimento, ritiro, cambio di classe, fine anno, altro), `destination` e `end_note`; un cambio di classe chiude l'iscrizione il giorno prima e ne apre una nuova: lo storico resta e appelli, validità e scrutini seguono le date |
| `resources`            | `res`    | aula o risorsa prenotabile (laboratorio, palestra, dispositivi), con plesso e capienza; si ritira con un annullamento |
| `resource_bookings`    | `rbk`    | prenotazione [inizio, fine) con scopo e classe; due prenotazioni valide della stessa risorsa non si sovrappongono (exclusion constraint con `btree_gist`); si annulla |
| `textbook_adoptions`   | `tba`    | libro di testo per una classe dell'anno d'uso (anno, livello, sezione, indirizzo) e una materia: nuova adozione o conferma, ISBN-13, prezzo, obbligatorio o consigliato; proposto dai docenti, deciso una volta dal collegio (con il riferimento della delibera); si ritira prima della decisione |
| `competence_models`    | `cpm`    | modello della certificazione delle competenze come dato (assi, competenze, livelli, livello «non raggiunto», anni di corso): il default del dominio o quello della scuola; si ritira |
| `competence_certificates` | `ccr` | certificato di uno studente per un anno: livello per asse e motivazioni, deciso dal consiglio, rilasciato una volta dal dirigente; uno valido per studente e anno; si annulla |
| `communications`       | —        | in più le circolari: `status` (bozza → pubblicata, una volta), `number` e `school_year_id` (numero progressivo per anno, assegnato alla pubblicazione), `published_by` e `published_at` (firma del DS), `ack_due_on` (scadenza della presa visione), `adhesion_kind` e `adhesion_due_on` (adesione richiesta), `campus_id` (destinatari di un plesso) |
| `communication_adhesions` | `cad` | risposta di un destinatario all'adesione (aderisco, non aderisco, non ho ancora deciso): solo aggiunte, vale l'ultima |
| `student_plans`        | —        | in più il tipo `pfi` (Progetto Formativo Individuale degli istituti professionali); la versione in vigore di un tipo è l'ultima approvata (l'ultima in assoluto se nessuna è approvata) |
| `student_plan_needs`   | `pnd`    | che uno studente deve un PEI (certificazione L. 104/1992) o un PDP (diagnosi DSA, altri BES), prima di ogni versione: solo il fondamento, mai il documento; dalle scadenze in poi conta; si annulla con motivo (dal 21/10, PLAN-3) |
| `student_plan_approvals` | `pap`  | approvazione di una versione (PEI dal GLO, PDP e PFI dal consiglio di classe): fase (iniziale, verifica intermedia, verifica finale), data della delibera, riunione facoltativa, chi la registra; una per versione, si annulla con motivo |
| `student_plan_signatures` | `psg` | presa visione o sottoscrizione di una versione approvata da parte di un genitore (o dello studente per il suo PFI): chi e quando, una volta per persona |
| `pfi_tutors`           | `ptr`    | docente tutor del PFI di uno studente per l'anno, tra i docenti della classe, nominato dalla presidenza; uno alla volta, si annulla |
| `collegial_bodies`     | —        | in più il tipo `glo` (gruppo di lavoro per l'inclusione di uno studente) con `student_id`: componenti di diritto i docenti della classe e i genitori; uno per studente e anno |
| `courses`              | —        | in più `vocational`: indirizzo professionale, i cui studenti hanno il PFI |
| `schools`              | —        | in più `pei_initial_due_on`, `pei_interim_due_on`, `pei_final_due_on`, `pdp_initial_due_on`, `pfi_initial_due_on`, `pfi_final_due_on` (MM-DD; vuoto = default del dominio); `public_register_body_kinds` (`body_kind[]`): organi il cui registro delle delibere legge tutto il personale, mai `glo` (gli altri li leggono i componenti e la segreteria; predefinito: collegio dei docenti, consiglio d'istituto, giunta esecutiva) |
| `deliberations`        | `dlb`    | delibera di un organo collegiale su un punto dell'ordine del giorno di una riunione: titolo, testo, componenti in carica e presenti (numero legale), votazione palese (favorevoli, contrari, astenuti, voto del presidente), esito approvata/respinta; numero progressivo per organo (quindi per anno) senza buchi; si annulla con motivo e tiene il numero, mai modificata |
| `deliberation_links`   | `dll`    | atto autorizzato da una delibera (tipo e id): giustificazione o permesso permanente in deroga alla validità dell'anno, adozione di un libro di testo, limiti delle verifiche della scuola; scritto con l'atto, mai modificato |
| `protocol_classes`     | `tit`    | voce del titolario (piano di classificazione) della scuola: codice gerarchico («I», «I.3», fino a tre livelli) con la voce superiore, titolo; un solo codice attivo per scuola; non si modifica, si ritira con motivo e resta per le registrazioni che la citano |
| `protocol_entries`     | `prt`    | registrazione di protocollo in entrata, in uscita o interna: numero progressivo per anno solare e per scuola senza buchi (lock + indice unico + trigger che vuole il successivo), data e ora, mittente o destinatario, oggetto, classificazione, protocollo e data del mittente (solo in entrata), impronta SHA-256 del documento (dichiarata o presa da un allegato), circolare collegata; mai modificata, si annulla una volta con motivo e riferimento dell'autorizzazione e tiene il numero |
| `protocol_files`       | `pfl`    | fascicolo su una classe del titolario, numerato per classe e anno («VII.4/2026/3»), chiuso una volta (dal 21/10, PROT-4) |
| `protocol_file_entries` | `pfe`   | registrazione inserita in un fascicolo; un collegamento si annulla con motivo; un fascicolo chiuso non prende altro |
| `public_notices`       | `alb`    | atto pubblicato all'albo online: numero progressivo per anno solare e per scuola senza buchi (lock + indice unico + trigger), tipo, oggetto, periodo di pubblicazione (dal giorno indicato o da oggi, giorni indicati da chi pubblica, altrimenti quelli della scuola per il tipo in `schools.albo_publication_days`), registrazione di protocollo, delibera o circolare collegata, impronta SHA-256 del documento (un solo allegato `public_notice` con quell'impronta, mai ritirato); in pubblicazione o in archivio storico si ricava dalle date; mai modificato, si annulla una volta con motivo e l'annullamento resta visibile |
| `schools`              | —        | in più `albo_publication_days` (jsonb, giorni di pubblicazione per tipo di atto dal regolamento dell'albo; un tipo assente vale 15) |
| `transparency_sections` | `ats`    | sezione di Amministrazione trasparente: percorso gerarchico («bilanci/bilancio-preventivo-consuntivo», fino a tre livelli) con la sezione superiore, titolo, ordine; un solo percorso attivo per scuola; si ritira (dopo le sottosezioni), non si modifica |
| `transparency_items`   | `atc`    | contenuto pubblicato in una sezione: titolo, testo, link http(s), allegati `transparency_item`, data di pubblicazione come data di aggiornamento; non si modifica: un contenuto nuovo lo sostituisce (`replaces_id`) o si ritira con motivo |
| `staff_requests`       | `srq`    | domanda dello sportello del personale: ferie, permessi (retribuiti, per motivi personali o familiari, brevi da recuperare con ore e minuti, L. 104/1992, sindacali), congedi, avviso di malattia (al più il numero del certificato telematico, mai motivo né diagnosi), adesione a uno sciopero (con la circolare che la chiedeva); chi decide (`decider_role`: `principal`, `dsga` o `vice_principal`) fissato alla presentazione secondo la scelta della scuola in `schools.staff_ata_decider` (`dsga` o `principal`), `staff_teacher_decider` (`principal` o `deputy` = il vicario su delega) e `staff_dsga_roles` (profili ATA che passano dal DSGA; default: tutti, cioè DSGA per gli ATA e dirigente per docenti e DSGA, dall'8/11, CONF-1); alla presentazione la notifica `staff_request` va a chi decide (il vicario e, se la scuola lo sceglie con `schools.staff_principal_told_of_delegated`, anche il dirigente per le domande delegate; default no), alla decisione al richiedente: solo l'id, mai il tipo né l'esito (PERS-1); registrazione di protocollo in entrata alla presentazione e in uscita alla decisione; decisa una volta (rigetto con motivo), ritirata dal richiedente solo prima della decisione; l'approvazione (o subito, per malattia e sciopero) crea l'assenza del personale e, per un permesso breve, i minuti dovuti nella banca delle ore; il tipo resta al richiedente e all'amministrazione; allegati `staff_request` (un'autocertificazione, un certificato) messi dal richiedente finché attende la decisione, letti solo da lui e da chi la decide (PERS-2) |
| `staff_contracts`      | `sct`    | riga dello stato giuridico di una persona del personale da una data: presa di servizio, ore settimanali, part time (per ferie e permessi), qualifica, rapporto, classe di concorso, plesso, cessazione con motivo; una variazione è una riga nuova, una sbagliata si annulla; il fascicolo personale è un `protocol_files` con `staff_user_id` |
| `principal_delegations` | `pdl`    | delega datata del dirigente (D.Lgs. 165/2001, art. 25, c. 5; PERS-5): chi la dà, a chi (un ruolo ammesso dalla scuola in `schools.delegate_roles`, all'inizio il vicario), per che cosa (`capability`, oggi `staff_requests.decide_teachers`), dal–al, numero di protocollo dell'atto (obbligatorio se `schools.delegation_protocol_required`); un atto: si revoca annullandolo, non si modifica; la domanda decisa per delega tiene `decision_ground` e `decision_delegation_id` |
| `payment_notices`      | `pay`    | avviso di pagamento pagoPA: una posizione debitoria presso il partner per studente (debitore per codice fiscale, obbligatorio; pagatore il genitore sul canale pagoPA), classe dello studente all'emissione, uscita o viaggio facoltativo, finalità (contributo, viaggio, assicurazione, altro), causale di al più 140 caratteri, importo in centesimi, scadenza non passata, driver, IUV e codice avviso restituiti dal partner; pagato una volta con data e identificativo riportati dal partner, annullato con motivo anche presso il partner e mai dopo il pagamento; stato «scaduto» calcolato; lo vedono la famiglia (genitori non esclusi), lo studente maggiorenne e chi ha `payments.manage` |
| `staff_assignments`    | `sas`    | incarico dell'organigramma di un anno: collaboratore del DS, responsabile di plesso (con il plesso), funzione strumentale, referente, tutor PCTO (con la classe), tutor di stage, animatore digitale, figura della sicurezza, altro; con un titolo («Area 2 – Inclusione») e le date; lo registra la presidenza, a una persona del personale; si annulla con motivo. Commissioni e gruppi di lavoro sono organi collegiali di tipo `committee`, i coordinatori stanno sulla classe |
| `compensation_funds`   | `cfd`    | assegnazione del MOF di un anno (FIS, funzioni strumentali, incarichi specifici ATA, ore eccedenti, educazione fisica, aree a rischio, valorizzazione, altro) in centesimi di lordo dipendente, con il riferimento alla nota; l'importo non si modifica, cambia con le variazioni; si annulla solo se non ha voci |
| `compensation_variations` | `cvr` | variazione motivata di un'assegnazione, in più o in meno; mai sotto il già ripartito né sotto zero |
| `compensation_lines`   | `cln`    | voce della contrattazione d'istituto su un'assegnazione: attività o figura, a ore (ore × tariffa, controllato dal database) o forfait; la somma non supera mai il budget |
| `staff_appointments`   | `apn`    | nomina del dirigente su una voce della contrattazione: incarico, compiti, periodo, compenso previsto (a ore o forfait), scadenza per rispondere, protocollo in uscita riservato alla persona; `issued`, poi `accepted` o `declined` (con motivo) una volta sola; accettata impegna il budget e, con un tipo, crea l'incarico dell'organigramma; si revoca con motivo |
| `appointment_reports`  | `apr`    | rendiconto di una nomina accettata: ore svolte (a ore) e attività, con quanto spetta (mai oltre le ore della nomina); il DS approva un importo fino a quello o lo rimanda con una nota (si rendiconta di nuovo); il DSGA registra il pagamento con data e riferimento; un solo rendiconto vivo per nomina; ritirabile prima della verifica |
| `timetable_settings`   | `tts`    | settimana dell'anno per il generatore dell'orario: giorni, ore del mattino, giorni e ore del pomeriggio, profilo (liceo, tecnico, professionale, artistico), se accoglie i desiderata e le sue regole (ultimo giorno per scriverli, tipi accolti, fra almeno quanti giorni si sceglie il giorno libero: ORA-5), pesi della scuola; una per anno, si riscrive sul posto |
| `teaching_loads`       | `tld`    | ore settimanali di una cattedra per il generatore, con il blocco preferito (1-3), il massimo al giorno e le aule ammesse (`resources` di tipo laboratorio, palestra o aula); per la compresenza `lab_codocent` le ore insieme al curricolare; mai per il sostegno |
| `teacher_timetable_terms` | `ttt` | per anno e docente: ore in cui non c'è (rigide), massimo di ore al giorno, desiderata (giorno libero fra alcuni, ingresso dalla 2ª, uscita entro un'ora) e quando sono stati inviati; i desiderata li scrive anche il docente stesso, entro la scadenza della scuola |
| `timetable_parallel_sets` | `tps` | lezioni contemporanee di un anno (ORA-6): un nome e due o più cattedre (`teaching_ids`) che il generatore mette alla stessa ora in tutte le loro classi (religione e attività alternativa, lingue a classi aperte, materie delle articolazioni); nella stessa classe diventano una lezione sola con tutti i docenti, un docente in più classi del gruppo conta una volta; una cattedra in un gruppo solo; le cattedre dello stesso gruppo di studio e materia stanno insieme anche senza; si cambia sul posto e si archivia (`archived_at`), mai cancellata |
| `timetable_drafts`     | `ttd`    | bozza dell'orario: ingresso del generatore preso dai dati al momento della richiesta (stesso seme, stesso orario), cattedre dietro ogni lezione, poi il risultato scritto dal worker (collocazioni, problemi, violazioni, costi); stato in coda, in corso, fatta, fallita; non tocca l'orario in vigore finché non si pubblica (`published_from`, `published_by`): allora le sue ore entrano in `timetable_entries`; ritocchi a mano (ORA-4): due ore della stessa classe scambiate riscrivono `result` con le regole e i costi contati di nuovo (`edited_at`, `edited_by`, il resto in `audit_log`), `locked` sono le ore bloccate (`[{classId, day, slot}]`), `based_on` la bozza da cui è stata rigenerata con quelle ore ferme (`fixed` nell'ingresso) |
| `staff_degrees`        | `sdg`    | titolo di studio di una persona del personale (titolo, istituto, anno), per il fascicolo; si annulla con motivo |

## Regole di dominio già implementate

| Regola                                                       | Dove                                  |
|--------------------------------------------------------------|---------------------------------------|
| Lettura dei voti («6+», «6½», «5/6», «7-») con la scala della scuola | `packages/domain/src/grades.ts`  |
| Incarichi dell'organigramma: plesso del responsabile, classe del tutor PCTO, date nell'anno | `packages/domain/src/organization.ts` |
| Media ponderata; `null` se nessun voto conta                 | `packages/domain/src/grades.ts`       |
| Flussi ibridi: dove si fa un passo (registro, carta, entrambi), a che punto è un atto, quando la segreteria può registrare la carta firmata (HYB-1) | `packages/domain/src/paper-or-register.ts` |
| Registro su carta: a che punto è un'ora (registro, foglio), quando si registra «firmata sul foglio», l'appello al punto di raccolta e il riepilogo delle prove (HYB-11) | `packages/domain/src/paper-register.ts` |
| Strumenti esterni: indirizzi di ritorno ammessi (https, http solo su localhost) e uguali a quelli registrati, permessi chiesti fra quelli dati dalla scuola, PKCE S256 (RFC 7636), codice di un minuto usato una volta, token che scade dopo i minuti della scuola, punti tenuti solo se la scuola li conserva | `packages/domain/src/client-access.ts` |
| Validità dell'anno: almeno ¾ del monte ore personalizzato, deroghe escluse, soglia di attenzione configurabile (DPR 122/2009, art. 14, c. 7) | `packages/domain/src/attendance.ts` |
| Cruscotto del docente: ore non firmate, motivi di rischio di uno studente (frequenza, media sotto la sufficienza) | `packages/domain/src/today.ts` |
| Prova della verifica: chi la legge prima e dopo che il docente la mostra alla classe, da quando si può mostrare (scelta della scuola), il `.json` del compositore tra i tipi ammessi | `packages/domain/src/assessment-papers.ts` |
| Limite di verifiche al giorno e alla settimana (lunedì–domenica), configurabile per scuola, solo per i tipi che la scuola conta e per studente (le verifiche di gruppo pesano solo sui membri) | `packages/domain/src/assessments.ts` |
| Chi pubblica a chi (scuola, classe, persone); conteggio delle prese visione | `packages/domain/src/communications.ts` |
| Prenotazione di un colloquio: orario annullato o passato, capienza, doppia prenotazione, sovrapposizioni; nei colloqui generali al più `blocksPerTeacher` colloqui per figlio con lo stesso docente | `packages/domain/src/meetings.ts` |
| Orario: ore di un giorno, minuti settimanali (compresenza contata una volta), monte ore annuale = settimanale × 33 | `packages/domain/src/timetable.ts` |
| Scrutini: proposta dalla media con soglia della scuola, media M con il comportamento, credito scolastico (D.Lgs. 62/2017, Allegato A; massimo della fascia con comportamento ≥ 9) | `packages/domain/src/scrutiny.ts` |
| PEI e PDP: sezioni dei modelli, versione successiva, chi scrive e chi legge | `packages/domain/src/student-plans.ts` |
| Minuti persi e ora di un ritardo o di un'uscita dall'ora effettiva, con le ore della classe alle ore della campanella (intervalli esclusi) | `packages/domain/src/clock.ts` |
| Dove si trova uno studente in un'ora: assente, non ancora entrato, uscito (per ora o per orario esatto), non in aula nell'ora di religione, fuori classe, presente; giorni di un permesso permanente | `packages/domain/src/presence.ts` |
| Annotazioni di classe: comunicazione solo per «letta in classe», nota per «altro», ore in ordine; si legge in classe una comunicazione alla classe o a tutta la scuola | `packages/domain/src/class-events.ts` |
| Provvedimenti disciplinari: giorni e inizio per le sospensioni, date in ordine, oltre 15 giorni solo il consiglio d'istituto (DPR 249/1998, art. 4; limite come parametro) | `packages/domain/src/discipline.ts` |
| Ore obbligatorie trasversali: Educazione civica 33 h l'anno (L. 92/2019, art. 2, c. 3), orientamento 30 h (DM 328/2022), soglie per anno di corso come parametro; contributo per docente; totale PCTO | `packages/domain/src/mandatory-hours.ts` |
| Lista di evacuazione: chi è atteso in aula in un momento (iscritti meno assenti, non ancora entrati, usciti, fuori classe, non in aula nell'ora di religione); ora di lezione in corso dall'orario delle ore, intervallo compreso | `packages/domain/src/presence.ts`, `packages/domain/src/clock.ts` |
| Misure compensative e dispensative: elenco controllato, misure in vigore dall'ultima versione dell'ultimo anno di ciascun piano, filtro per materia | `packages/domain/src/student-plans.ts` |
| Calendario: festività nazionali (Pasqua e Lunedì dell'Angelo calcolati, 4 ottobre dal 2026), giorno di lezione o motivo per cui non lo è, chiusure per scuola, plesso o classe, monte ore dai giorni di lezione | `packages/domain/src/calendar.ts` |
| Esito dello scrutinio finale: proposta dai voti (insufficienze, comportamento, validità), controllo della decisione del consiglio (motivazione, carenze, niente sospensione in quinta, ammissione all'esame con insufficienza motivata), completamento di settembre, bozza del verbale | `packages/domain/src/outcomes.ts` |
| Recupero e potenziamento: materia per recupero e sportello, date nell'anno, capienza, carenza della stessa materia del corso e non dichiarata, frequenza in minuti; dichiarazione di non avvalersi del corso (una per carenza, dopo lo scrutinio, non futura, entro il termine della scuola, lo studente solo se maggiorenne e la scuola lo ammette) | `packages/domain/src/support.ts` |
| Famiglie: data della maggiore età (29 febbraio → 1° marzo), cosa può fare un tutore (registro, colloqui, comunicazioni, giustificazioni, deleghe) secondo esclusione del giudice, maggiore età e scelta della scuola; deleghe solo per minorenni | `packages/domain/src/guardianship.ts` |
| Moduli e consensi: chi risponde (genitore del minorenne, studente maggiorenne), una risposta valida, scadenza, modulo ritirato, conteggio per classe | `packages/domain/src/consents.ts` |
| Uscite e viaggi: ore solo per un'uscita di un giorno, date nell'anno, accompagnatori minimi (uno ogni N studenti, almeno uno), approvazione con partecipanti autorizzati, ore occupate in un giorno | `packages/domain/src/trips.ts` |
| Ore scoperte: assenza per giorni o ore, ore coperte da un'assenza, ordine dei candidati (a disposizione, chi deve recuperare ore, chi ha fatto meno supplenze nel mese), saldo della banca delle ore | `packages/domain/src/cover.ts` |
| Messaggi: finestra oraria della scuola, conversazione possibile solo se docente e famiglia riguardano lo studente | `packages/domain/src/messages.ts` |
| Notifiche: modo per tipo e canale (la persona, poi la scuola, poi il suggerimento del registro: push subito, email nel riepilogo), matrice delle preferenze, giorno del riepilogo | `packages/domain/src/notifications.ts` |
| Allegati: tipo dal contenuto (PDF, PNG, JPEG, WebP, documenti Office e OpenDocument dentro uno ZIP), dimensione massima, tipi ammessi, nome senza percorsi né caratteri di controllo | `packages/domain/src/files.ts` |
| Documenti: passaggi di stato (bozza, consegnato, restituito, approvato), ambito per tipo, programma svolto dagli argomenti delle lezioni firmate, titoli del documento del 15 maggio | `packages/domain/src/documents.ts` |
| Organi collegiali: preavviso e ordine del giorno della convocazione (urgenza motivata), chi presiede e chi verbalizza, eletti dai voti con sorteggio per la parità sull'ultimo seggio, bozza del verbale | `packages/domain/src/bodies.ts` |
| Segreteria: fine di un'iscrizione (aperta, non prima dell'inizio, destinazione per un trasferimento), passaggio al nuovo anno dagli esiti (promossi alla classe successiva della stessa sezione, ripetenti, uscita dalla quinta, in sospeso chi non ha esito), lettura delle righe CSV (date italiane, classi «4ª B», codice fiscale), CSV per i fogli di calcolo (separatore `;`, BOM, formule disinnescate) | `packages/domain/src/secretariat.ts`, `packages/domain/src/csv.ts` |
| Statistiche: distribuzione dei voti, andamento (seconda metà contro prima), segnali di rischio di dispersione (assenze, voti in calo, note disciplinari, insufficienze) con soglie come parametro | `packages/domain/src/statistics.ts` |
| Prenotazioni: intervallo in ordine, nel futuro, al massimo una giornata; intervalli che si toccano non si sovrappongono | `packages/domain/src/bookings.ts` |
| Libri di testo: ISBN-10 e ISBN-13 con la cifra di controllo, conservati come ISBN-13; decisione una volta con riferimento; costo dei libri obbligatori rispetto a un tetto | `packages/domain/src/textbooks.ts` |
| Certificazione delle competenze: modello di default (assi e livelli del DM 9/2010, da verificare), controllo di un modello della scuola, livello per ogni asse, motivazione per il livello base non raggiunto, anni di corso del modello | `packages/domain/src/competences.ts` |
| Capacità per ruolo (minimo privilegio): amministrazione del registro, area del personale, presidenza, docenza, personale, vista di Educazione civica; ruoli ATA e referenti; `can()`, `rolesWith()`, `capabilitiesOf()` | `packages/domain/src/permissions.ts` |
| Circolari: risposte ammesse per tipo di adesione, termine di 4 giorni per lo sciopero (parametro), scadenze non passate, riepilogo delle adesioni dall'ultima risposta di ciascuno | `packages/domain/src/circulars.ts` |
| Piani: sezioni del PFI, organo che approva per tipo, versione in vigore dall'ultima approvata, scadenze di legge (default e parametri della scuola), scadenze dovute per studente e loro stato | `packages/domain/src/student-plans.ts` |
| Numero legale (metà più uno dei componenti in carica, o tutti, per tipo di organo) ed esito della votazione palese (maggioranza dei voti validamente espressi, parità con prevalenza del voto del presidente), riferimento «Delibera n. X del gg/mm/aaaa» e riga del verbale; registri letti da tutto il personale (`isPublicRegister`, con la scelta della scuola) | `packages/domain/src/deliberations.ts` |
| Protocollo: codici del titolario gerarchici e voce superiore, titolario predefinito per le istituzioni scolastiche (da verificare), anno solare della numerazione, numero a sette cifre «0000012/2026», registro giornaliero in CSV con le voci annullate | `packages/domain/src/protocol.ts` |
| Albo e trasparenza: giorni di pubblicazione per tipo di atto come parametro della scuola (`publicationDaysByKind`, valore iniziale 15, da verificare), periodo con gli estremi inclusi, stato (programmato, in pubblicazione, in archivio, annullato) calcolato dalle date senza job, numero «12/2026», sezioni predefinite di Amministrazione trasparente per le scuole (da verificare) | `packages/domain/src/albo.ts` |
| Sportello del personale: chi decide per ruolo (DS per docenti e DSGA, DSGA per gli ATA, nessuno per il DS), malattia e sciopero senza approvazione, tipo di assenza per domanda, limiti come parametri (ferie 32 giorni per anno scolastico, 3 giorni per motivi personali, 3 giorni al mese di L. 104, permesso breve fino a 120 minuti e 18 ore l'anno, preavviso; da verificare), giorni lavorativi da lunedì a sabato, oggetto di protocollo senza dati sanitari | `packages/domain/src/staff-requests.ts` |
| Deleghe del dirigente: poteri delegabili, ruoli ammessi e protocollo come scelta della scuola, delega in vigore tra le date se non revocata e se il delegato ha ancora il ruolo; fondamento della decisione di una domanda (`own`, `standing`, `delegation`), la delega vale solo per le domande dei docenti | `packages/domain/src/delegations.ts`, `packages/domain/src/staff-requests.ts` |
| Pagamenti pagoPA: debitore con codice fiscale valido, stato (da pagare, pagato, scaduto dal giorno dopo la scadenza, annullato), annullamento vietato dopo il pagamento, riepilogo per classe (conteggi, incassato, da incassare), IUV a 17 cifre con cifre di controllo modulo 93 per il codice avviso con cifra ausiliaria 3 | `packages/domain/src/payments.ts` |
| Ruolo della firma dalla cattedra (prima quella della materia), supplente libero e diverso dall'assente, consegna dei compiti non prima della lezione, correzione dell'argomento (chi ha firmato, entro la finestra della scuola, solo con un testo diverso) | `packages/domain/src/lessons.ts` |

## Scelte da raffinare con l'uso

- **Argomenti e compiti**: l'argomento si corregge con traccia (REG-3: la versione precedente
  resta in `lesson_topic_revisions`), entro i giorni scelti dalla scuola; i compiti e il resto
  della lezione no: si annullano e si riscrivono.
- **Comportamento**: il voto lo attribuisce il consiglio di classe in sede di scrutinio
  (D.Lgs. 62/2017 e successive modifiche): è in `scrutiny_students`. Nel registro di tutti i
  giorni ci sono le note.
- **Orario settimanale**: c'è dal 20/10/2026 (`timetable_entries`); il monte ore annuale si
  calcola dall'orario, e `class_groups.annual_minutes` vale solo per le classi senza orario.
- **Conservazione**: durata per ogni tabella da definire con il DPO della scuola pilota.

## Fuori da questa versione

Pagelle e documenti stampabili: fasi successive (`docs/roadmap.md`). I moduli del 20/10/2026
(verifiche, comunicazioni, colloqui, orario, scrutini, PEI/PDP) sono nella sezione sopra.
