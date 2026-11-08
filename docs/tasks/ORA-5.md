# ORA-5 — Desiderata dei docenti dal registro

- Priorità: P2
- Area: Orario › Generatore (`docs/plans/2026-11-04-generatore-orario.md`)
- Livello: media
- Chi: —
- File: una schermata `apps/web/src/app/(app)/personale/desiderata/page.tsx`, il modulo di ORA-2
- Esempio: lo sportello del personale (`apps/web/src/app/(app)/personale/page.tsx`)
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: se la scuola accoglie i desiderata, il docente li scrive entro la scadenza decisa
  dalla presidenza (giorno libero fra alcuni, ingresso dalla 2ª ora, uscita entro un'ora), li vede
  accolti o no nella bozza pubblicata, con il motivo quando non è stato possibile; la presidenza vede
  quanti desiderata la bozza accoglie

Fatto il 8/11: il docente scrive i desiderata da `/personale/desiderata` (`GET`/`POST timetable-generator/my-wishes`) finché la scuola li accoglie ed entro la sua scadenza; la scuola sceglie anche i tipi accolti e fra quanti giorni si sceglie il giorno libero (`timetable_settings`, nella «Settimana» del generatore); nell'orario pubblicato ogni desiderata è accolto o no con il motivo (`wishOutcomes` in `packages/domain/src/timetable-wishes.ts`); la bozza dice quanti ne accoglie. Migrazione da generare all'integrazione (vedi le note).
