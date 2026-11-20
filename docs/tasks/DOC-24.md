# DOC-24 — Progetti: presenze, relazione finale, rendiconto e monitoraggio

- Priorità: P1
- Area: Documenti › Progetti
- Livello: media
- Chi: —
- File: i progetti di DOC-12; i corsi e le loro presenze in `packages/db/src/schema/support.ts`
  (`support_courses`, `support_sessions`, `support_attendance`), il rendiconto degli incarichi in
  `apps/api/src/compensation/reports.service.ts` (COMP-4), le campagne di DOC-4
- Esempio: il rendiconto precompilato con le ore che il registro conosce (COMP-4, FUP-74)
- Controllo: e2e dell'API (incontri e presenze del progetto, relazione dal modello con ore e spesa, monitoraggio
  raccolto in campagna, presenza annullata con motivo) e della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: tra i documenti da automatizzare ci sono i progetti. Oggi a giugno il referente manda
via email la relazione con il foglio firme. Viene da DOC-12 (divisa perché troppo grande): si fa dopo DOC-12 e
DOC-4.

Fatto quando:

1. **Presenze e foglio firme** del progetto: incontri, partecipanti presi dalle classi, ore per docente. Se il
   progetto è un corso si appoggia ai corsi di `support` (GRP-1): niente secondo registro. Una presenza
   sbagliata si annulla con motivo, non si cancella.
2. **Carta**: il foglio firme si stampa con il foglio stampabile e si registra come consegnato su carta, con la
   scansione (DOC-6); la scuola sceglie il canale nel modello.
3. **Relazione finale e rendiconto** dal modello della scuola: ore fatte, spesa effettiva, risultati, con i dati
   già messi (DOC-2); va al DSGA e alla presidenza come consegna (DOC-4) e alimenta il rendiconto dell'incarico
   (COMP-4), senza ricopiare le ore.
4. **Monitoraggio** di fine anno: un modello con le domande scelte dalla scuola, raccolto in una campagna (DOC-4).
