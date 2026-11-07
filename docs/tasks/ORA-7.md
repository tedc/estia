# ORA-7 — Il generatore per le scuole che usano Argo o Spaggiari

- Priorità: P1 (strategica: entra nelle scuole senza chiedere di cambiare registro)
- Area: Orario › Generatore (`docs/plans/2026-11-04-generatore-orario.md`)
- Livello: difficile, con una parte per l'umano
- Chi: —
- File: il modulo `apps/api/src/timetable-planning/` (rotte `/timetable-generator`); il lettore dei fogli
  `apps/web/src/lib/spreadsheet.ts`; i CSV in `packages/domain/src/csv.ts`
- Esempio: l'importazione degli studenti da CSV ed Excel (`/segreteria/importa`)
- Controllo: test di dominio sui file di esempio inventati, poi `pnpm check`
- Fatto quando: una scuola che resta su Argo o Spaggiari usa solo il generatore: **importa** classi,
  docenti, materie e cattedre con le ore dai fogli che quei registri esportano (CSV o Excel), genera,
  ritocca e **esporta** l'orario in forme che quei registri o i loro strumenti leggono: un foglio
  per classe e per docente, un CSV `classe;giorno;ora;materia;docente` (il nostro
  `TIMETABLE_COLUMNS`), il formato XML di aSc Orari (lo leggono molti strumenti dell'orario)

Il 4/11 nessuno dei due ha un'API pubblica per l'orario. Spaggiari ha un suo strumento dell'orario
(ODIweb) che importa e riporta in ClasseViva, e strumenti di terzi (ODI di Zonabit) che inviano
l'orario a ClasseViva con un codice di esportazione generato nel registro; Argo importa l'orario di
Darwin (un file XML, poi un'integrazione diretta). Sono accordi fra aziende: **l'umano** decide se
chiedere un'integrazione da partner ad Argo e a Spaggiari. **Da procurare** (umano): un'esportazione
vera di classi, docenti e cattedre da Argo e da ClasseViva, con i dati sostituiti da dati inventati,
e la specifica o un esempio del file che ciascuno importa per l'orario.
