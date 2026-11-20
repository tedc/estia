# Tutti gli ordini di scuola in un registro solo (20/11/2026)

Decisione dell'umano del 20/11, rispondendo alla frase «il primo ambito sono le scuole superiori; la
copertura di ogni ordine non va considerata disponibile»: **«non va bene, va fatto per tutto»**.

Il registro serve quindi ogni ordine:

- scuola dell'infanzia;
- scuola primaria;
- secondaria di primo grado;
- secondaria di secondo grado;
- CPIA e istruzione degli adulti (alfabetizzazione, primo livello, secondo livello);
- istituti comprensivi e omnicomprensivi, con più ordini e più plessi nella stessa scuola.

Nello stesso giorno l'umano ha deciso anche di portare nel registro ogni documento che oggi si compila a
mano fuori (piano di lavoro, programma svolto, relazioni, progetti, richieste e pianificazione delle
uscite, ogni altro modulo) e si manda per email alla segreteria didattica. Quel lavoro ha le sue schede
(DOC-1 … DOC-26); qui si tiene solo il collegamento con gli ordini (ORD-28).

## Il principio

- **Un registro solo.** Nessuna copia del registro per ordine, nessuna «versione primaria».
- **Gli ordini sono dati.** Ogni classe ha il suo ordine; il plesso può dirlo come valore iniziale.
- **Le regole sono per ordine**, con i valori della legge come predefinito. Le funzioni di dominio
  chiedono «le regole di questa classe» invece di controllare `level === 5`.
- **La scuola cambia ciò che la legge lascia a lei** (scale dei giudizi, nomi delle classi, fasce
  dell'infanzia, tetti, accompagnatori) dalla schermata dei parametri; ciò che fissa la legge si vede
  con la norma accanto e non si cambia.
- **Le regole di sempre restano**: dati di una scuola solo dentro `withTenant()`, atti annullati con
  motivo e mai cancellati, forme ibride carta e registro (`packages/domain/src/paper-or-register.ts`,
  `packages/db/src/schema/columns.ts`, `apps/api/src/common/paper-records.ts`, `apps/web/src/components/print-sheet.tsx`), l'AI propone e la
  persona decide, l'API pubblica cresce solo in aggiunta.
- **Le norme si verificano.** Ciò che è stato raccolto da fonti secondarie è segnato «da verificare» e si
  controlla con il testo ufficiale e con una scuola di quell'ordine (ORD-30).

## Cosa vale solo per le superiori oggi

| Dove                                          | Cosa dà per scontato                                                |
|-----------------------------------------------|---------------------------------------------------------------------|
| `packages/db/src/schema/structure.ts`         | classi 1–5, unicità senza ordine: conflitto nei comprensivi         |
| `packages/contracts/src/structure.ts`         | `level` 1–5 senza ordine                                            |
| `packages/domain/src/secretariat.ts`          | 5ª ammessa → diplomato; import che legge solo «1–5 + lettera»       |
| `apps/api/src/structure/structure.service.ts` | nome della classe sempre «4ª B»                                     |
| `packages/domain/src/grades.ts`               | solo voti numerici, nessun giudizio                                 |
| `packages/db/src/schema/register.ts`          | valore del voto numerico e obbligatorio                             |
| `packages/domain/src/scrutiny.ts`             | proposta intera 1–10, credito per 3ª, 4ª e 5ª                       |
| `packages/db/src/schema/scrutiny.ts`          | comportamento 1–10; debiti, recuperi, elaborati                     |
| `packages/domain/src/outcomes.ts`             | 5ª → esame di Stato, sospensione, elaborato di cittadinanza         |
| `packages/domain/src/attendance.ts`           | validità a tre quarti per tutti                                     |
| `packages/domain/src/mandatory-hours.ts`      | orientamento ed educazione civica uguali per ogni ordine            |
| `packages/domain/src/vocabulary.ts`           | documenti chiusi, solo consiglio di classe, `pfi` dei professionali |
| `packages/domain/src/competences.ts`          | solo il modello del DM 9/2010                                       |
| `packages/domain/src/sign-in.ts`              | ogni studente può avere un account                                  |
| `packages/db/src/schema/schools.ts`           | soglie, tetti dei libri e accompagnatori uno per scuola             |
| `apps/api/src/school-settings/criteria.ts`    | parametri per scuola, non per ordine                                |
| `apps/web/src/lib/format.ts`                  | PCTO, «studente», «classe» in ogni schermata                        |

Già pronti per ogni ordine: plessi con codice meccanografico e campanelle, orario con durate libere,
monte ore per classe, periodi generici, gruppi e cattedre, PEI e PDP, modelli di certificazione come
dati, ciclo bozza → inviato → approvato dei documenti, famiglie, consensi, uscite, colloqui, circolari,
organi e delibere, protocollo, albo, pagamenti, personale e supplenze.

## Le schede, in ordine

| Scheda | Titolo                                                      | Livello   | Dopo             |
|--------|-------------------------------------------------------------|-----------|------------------|
| ORD-1  | Dove sta l'ordine e come cambia l'unicità delle classi      | umano     | —                |
| ORD-30 | Verificare le norme di ogni ordine con una scuola vera      | umano     | — (in parallelo) |
| ORD-2  | Gli ordini come dati: classi, plessi, contratti             | difficile | ORD-1            |
| ORD-3  | Le regole di ogni ordine: profilo con i valori di legge     | difficile | ORD-2            |
| ORD-33 | La schermata dei parametri per ordine                       | media     | ORD-3            |
| ORD-4  | Nome della classe e import secondo l'ordine                 | media     | ORD-2            |
| ORD-5  | Togliere dalle schermate ciò che vale solo per le superiori | media     | ORD-3            |
| ORD-6  | Validità dell'anno e ore obbligatorie per ordine            | difficile | ORD-3            |
| ORD-7  | Passaggio d'anno e continuità fra ordini                    | difficile | ORD-3            |
| ORD-8  | Giudizi al posto dei voti nelle prove di ogni giorno        | difficile | ORD-3            |
| ORD-9  | Scrutinio con giudizi e comportamento per ordine            | difficile | ORD-8            |
| ORD-10 | Esiti di fine anno per ordine                               | difficile | ORD-9            |
| ORD-11 | Il documento di valutazione di ogni ordine                  | media     | ORD-10           |
| ORD-12 | Esame del primo ciclo: ammissione e voto di ammissione      | difficile | ORD-10           |
| ORD-13 | Esame del primo ciclo: commissione, prove, calendario       | difficile | ORD-12           |
| ORD-31 | Esame del primo ciclo: voto finale, PEI e PDP, verbali      | difficile | ORD-13           |
| ORD-32 | Esame del primo ciclo: i candidati privatisti               | media     | ORD-12           |
| ORD-14 | Consiglio di orientamento della terza media                 | media     | ORD-2            |
| ORD-15 | Certificazione delle competenze di primaria e primo ciclo   | media     | ORD-2            |
| ORD-16 | Organi di ogni ordine: interclasse, intersezione, team      | difficile | ORD-2            |
| ORD-17 | Account degli alunni per età e ordine; uscita autonoma      | difficile | ORD-3            |
| ORD-18 | Primaria: team, tempo scuola, compresenze                   | difficile | ORD-2            |
| ORD-19 | Mensa: presenze al pasto, conteggio, diete                  | difficile | ORD-2            |
| ORD-20 | Registro di sezione dell'infanzia                           | difficile | ORD-2            |
| ORD-21 | Infanzia: osservazioni e scheda di passaggio                | media     | ORD-20           |
| ORD-22 | Infanzia: obbligo vaccinale come requisito d'accesso        | difficile | ORD-2            |
| ORD-23 | CPIA: periodi, gruppi di livello, iscrizioni durante l'anno | difficile | ORD-1, ORD-3     |
| ORD-24 | CPIA: il Patto formativo individuale                        | difficile | ORD-23           |
| ORD-25 | Calendario e giorni di lezione per ordine o plesso          | difficile | ORD-2            |
| ORD-26 | Libri di testo per ordine                                   | media     | ORD-3            |
| ORD-27 | Disciplina e uscite secondo l'ordine                        | difficile | ORD-3            |
| ORD-28 | I modelli di documento seguono l'ordine della classe        | media     | DOC-1, ORD-2     |
| ORD-29 | Istituto comprensivo: un registro, più ordini               | media     | ORD-2, ORD-3     |

Priorità: prima la fondazione (ORD-1, ORD-2, ORD-3) e la valutazione della primaria (ORD-8, ORD-9,
ORD-10), che è la differenza più grande e tocca ogni comprensivo; poi media (esame e orientamento),
infanzia, CPIA. Schede che esistono e si richiamano, senza duplicarle: REG-17 (compresenze, per
ORD-18), DOC-1, DOC-4, DOC-10, DOC-11, DOC-18 (modelli di documento, per ORD-14, ORD-21, ORD-28). ORD-30 corre in parallelo: nessun valore «da verificare» va in produzione prima.
