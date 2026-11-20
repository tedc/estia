# DOC-9 — Piano di lavoro precompilato

- Priorità: P1
- Area: Documenti › Piano di lavoro
- Livello: media
- Chi: —
- File: cattedre, classi, periodi e plessi in `packages/db/src/schema/structure.ts` (`teachings`, `class_groups`,
  `periods`, `courses`), libri adottati in `packages/db/src/schema/textbooks.ts` (`textbook_adoptions`),
  dipartimenti e verbali in `packages/db/src/schema/bodies.ts`, il servizio
  `apps/api/src/documents/documents.service.ts`
- Esempio: la bozza del programma svolto (`taughtProgrammeDraft` in `packages/domain/src/documents.ts`)
- Controllo: e2e dell'API (bozza con i dati della cattedra; copia dall'anno scorso), poi `pnpm check`

Deciso dall'umano il 20/11: il piano di lavoro è il primo esempio dei documenti da automatizzare. Oggi il docente
scarica un .docx, ricopia classe, materia, ore, libri e obiettivi del dipartimento, e lo manda per email.

Fatto quando:

1. **Bozza dai dati**: classe, materia, ore settimanali, docenti del consiglio, libri adottati, periodi
   dell'anno, numero degli studenti con piano (senza nomi, rimando al PDP o al PEI).
2. **Le scelte comuni del dipartimento**: se il dipartimento ha approvato un suo testo (obiettivi minimi,
   griglie, verifiche comuni), il piano lo riprende come sezione; il docente lo vede ma non lo cambia.
3. **Copia dall'anno scorso** della stessa materia e dello stesso anno di corso, con i dati nuovi rimessi.
4. **Ogni ordine**: per la primaria per ambito o disciplina, per l'infanzia la programmazione di sezione
   (DOC-11). Modelli iniziali diversi per ordine, cambiabili dalla scuola.
5. La relazione finale (DOC-10) riprende gli obiettivi di questo piano.
6. **Carta**: il piano si stampa e si consegna anche su carta, come ogni modello (DOC-6).
