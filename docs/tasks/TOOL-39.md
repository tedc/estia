# TOOL-39 — «Supplenze»: compresenze e lezioni su più classi nell'orario dello strumento

- Priorità: P1
- Area: Strumenti separati › Supplenze
- Modo: entrambi (dentro il registro le compresenze ci sono già: prima il motore, poi l'import dello strumento)
- Livello: difficile
- Chi: —
- File: dentro il registro, il motore `packages/domain/src/cover-day.ts` (`teacherHourState`, `coTeacherCovers`)
  e `CoverService.dashboardIn` in `apps/api/src/cover/cover.service.ts` (`coTeacherPresent`, riga 887: legge le
  altre cattedre della classe nell'ora), le cattedre `TEACHING_KINDS` in `packages/domain/src/vocabulary.ts`
  (`lab_codocent`, `support`), `packages/domain/src/timetable-drafts.ts`; da solo, `apps/supplenze/src/school.ts`
  (righe 98-105: `timetableClashes` sulle righe non di sostegno rifiuta «La classe ha già quell'ora» e un
  docente in due classi), `packages/domain/src/timetable.ts` (`timetableClashes`), `apps/supplenze/src/work.ts`
  (versione del file)
- Esempio: nel registro le compresenze ci sono già (cattedre `lab_codocent` e `support` nell'orario, posti
  `lab_codocent` delle bozze d'orario in `packages/domain/src/timetable-workbook.ts`); nel vecchio strumento,
  teachers-table: src/griglia.js (prefisso «C»), src/pdf.js e src/model.js (`c.classi`, `tuttaFuori`), solo il
  codice
- Controllo: prima le suite e2e delle supplenze in `apps/api/src/cover/` e
  `packages/domain/src/cover-day.test.ts` (compresenza del registro, classe fuori per metà lezione articolata),
  poi i test di `apps/supplenze` (import con compresenza e con «4D-4A»), poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Le lezioni contemporanee nel generatore del registro sono
un'altra scheda (FUP-41).

**Dentro il registro** (decisione 2026-11-21, prima): le compresenze non vanno importate, ci sono già. Il
cruscotto le usa solo per togliere un'ora quando un compresente tiene la classe (`coTeacherPresent`,
`coTeacherCovers`); per il resto un docente in compresenza in un'altra classe è «occupato» come in una lezione
sua (`teacherHourState`). Quello che manca è il motore che le usa per i candidati: è TOOL-40, nel dominio, e lo
strumento lo riceve da `coverDay()` (un solo giro, TOOL-12).

**Da solo** (dopo): oggi due docenti curricolari nella stessa classe e ora non si possono importare, e nemmeno
una lezione per più classi insieme: l'orario di molte scuole non entra.

Fatto quando:

1. **Registro**: un test di `packages/domain/src/cover-day.test.ts` e uno e2e in `apps/api/src/cover/` mostrano
   che il cruscotto legge le compresenze dell'orario del registro (`lab_codocent` e `support`) nei due giri
   allo stesso modo; se l'orario del registro ha lezioni per più classi insieme (gruppi di studio, FUP-41),
   l'ora è fuori solo quando tutte le classi sono fuori, come `tuttaFuori` del vecchio.
2. **Da solo**: il CSV, la griglia (TOOL-37) e il PDF (TOOL-36) portano la **compresenza curricolare**: più
   docenti nella stessa classe e ora, segnati come compresenti; l'import non li rifiuta più.
3. **Da solo**: una **lezione su più classi** («4D-4A») si importa come una lezione con più classi; è fuori
   solo quando tutte le classi sono fuori.
4. `timetableClashes` continua a rifiutare gli scontri veri (un docente in due lezioni diverse alla stessa ora).
5. Il file dello strumento passa a una versione nuova con la migrazione; i file di oggi si rileggono uguali.
6. Che cosa fa il cruscotto con queste ore è in TOOL-40.
