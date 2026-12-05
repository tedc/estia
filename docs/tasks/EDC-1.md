# EDC-1 — Minuti di Educazione civica (e Orientamento) dentro un'ora di lezione

- Priorità: P1
- Area: Registro di classe; Educazione civica
- Livello: media
- Chi: —
- File: `packages/domain/src/mandatory-hours.ts` (`TaggedLesson`, conteggio), la tabella delle lezioni
  in `packages/db/src/schema/`, il modulo della firma in `apps/api/src/register/`, il modulo della
  lezione in `apps/web/src/components/register/`, il cruscotto del referente
- Esempio: i parametri delle ore obbligatorie (`HOURS_REQUIREMENTS` in
  `apps/api/src/school-settings/criteria.ts`)
- Controllo: test del dominio sul conteggio, e2e dell'API sulla firma, poi `pnpm check`

Richiesta dell'umano (24/11): fare mezz'ora di Arte e mezz'ora di Educazione civica nella stessa ora,
cosa che Spaggiari non permette. Nessuna norma nota lo vieta (L. 92/2019: almeno 33 ore l'anno
dentro l'orario, senza un'unità minima; da verificare con le Linee guida in vigore). Oggi l'etichetta
`civic_education` di una lezione conta tutta la sua durata.

Fatto quando:

1. Una lezione con l'etichetta di Educazione civica o di Orientamento può dire quanti minuti ne sono
   dedicati (valore iniziale: tutta la lezione); il conteggio delle 33 ore e il cruscotto del
   referente sommano quei minuti.
2. Firma, materia, ore del docente e assenze restano quelle dell'ora intera (validità dell'anno invariata).
3. La scuola sceglie un'unità minima (per esempio 15 minuti) o solo ore intere, se il collegio ha
   deciso così: parametro con valore iniziale «qualsiasi», schermata in `/segreteria/parametri`.
4. Migrazione solo in aggiunta, con il numero successivo all'ultima.
