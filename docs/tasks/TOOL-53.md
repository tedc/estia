# TOOL-53 — «Verifica» dentro il registro: la prova legata al programma, su proposta e con la conferma del docente

- Priorità: P2 (dopo l'archivio TOOL-48 e TOOL-49)
- Area: Strumenti separati › Verifica (registro: programma svolto, piano di lavoro, agenda)
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: gli argomenti delle lezioni (`lessons.topic` in `packages/db/src/schema/register.ts`, con
  `lesson_topic_revisions`), il programma svolto e il piano di lavoro (`taughtProgrammeDraft` in
  `packages/domain/src/documents.ts`, `apps/api/src/documents/documents.service.ts`, schede DOC-8 e DOC-9), le
  verifiche in agenda `packages/db/src/schema/agenda.ts`, l'archivio di TOOL-48, `apps/verifica/src/app/workspace.tsx`
- Esempio: la bozza del programma svolto dagli argomenti firmati (DOC-8): il registro propone, il docente cambia
  e conferma
- Controllo: test del dominio (proposta degli argomenti da lezioni, piano e verifica in agenda; nessun legame
  senza conferma), e2e dell'API (conferma in `audit_log`, il programma svolto mostra la prova solo dopo la
  conferma), e2e di `apps/verifica` in modalità sessione, poi `pnpm check`

Chiesto dall'umano il 21/11: «Verifica» lega la prova al programma. Dentro il registro gli argomenti ci sono
già: le lezioni firmate, il piano di lavoro, la verifica in agenda con il suo argomento. Il docente non deve
riscriverli, ma **niente succede senza un suo comando**: il registro propone, lui conferma.

Fatto quando:

1. **Proponi gli argomenti**: un pulsante nella prova (dentro il registro) mostra gli argomenti proposti per
   quella classe e materia: quelli delle lezioni dall'ultima verifica, quelli del piano di lavoro (DOC-9) e
   quello della verifica in agenda scelta; il docente spunta, toglie, aggiunge, e conferma. Senza conferma la
   prova non è legata a niente.
2. Gli argomenti confermati si salvano con la versione della prova (TOOL-48), con autore e data; si cambiano
   con una versione nuova, non si riscrivono.
3. **Nel programma**: nella bozza del programma svolto (DOC-8) e nel piano di lavoro, dove ci sono, la prova
   compare accanto ai suoi argomenti («Verifica del 12/11: …»), di nuovo come proposta che il docente tiene o
   toglie quando compila il documento.
4. La proposta è una regola del dominio, senza AI. Se un giorno l'abbinamento si fa con un modello, valgono
   `docs/rules/privacy-ai.md`: spento per iniziale, nessun nome, `actorKind: 'agent'` e conferma della persona.
5. Le regole di chi vede la prova prima della verifica (`packages/domain/src/assessment-papers.ts`) valgono anche
   nel programma: il titolo e gli argomenti si vedono, il testo della prova no, finché non è rilasciata.
