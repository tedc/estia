# LEZ-18 — «Lezioni»: «Segna l'argomento» dalla Regia, e dove siamo arrivati

- Priorità: P2
- Area: Strumenti separati › Lezioni (registro)
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: la Regia in apps/lezioni; le rotte dell'argomento e dei compiti in `apps/api/src/register/`; il modulo della
  presentazione dell'API (LEZ-6); `lessons.topic` e `lesson_topic_revisions` in `packages/db/src/schema/register.ts`
- Esempio: la proposta con la conferma di `docs/tasks/TOOL-53.md`; la firma completa `docs/tasks/REG-17.md`
- Controllo: e2e (la proposta non scrive niente senza la conferma; la conferma scrive l'argomento e i compiti con
  le rotte di sempre e in `audit_log`; la versione usata resta legata all'ora), `pnpm check`

Il registro è l'atto: argomento e compiti li scrive il registro, dopo la conferma del docente. Niente tabella
delle sessioni e niente diario (piano `docs/plans/2026-11-21-lezioni.md` §5). Dipende da LEZ-10, REG-17 e LEZ-30.

Fatto quando:

1. Dall'ultima slide, «Segna l'argomento» propone titolo e filo rosso come argomento e la frase dei compiti per
   l'ora firmata di quella cattedra; il docente corregge e conferma.
2. Con la conferma si salva la versione usata in quell'ora (un collegamento, non un atto).
3. «Dove siamo arrivati»: un segnalibro solo del docente (presentazione, cattedra, slide), sovrascrivibile, che la
   Regia propone alla riapertura.
4. Il programma svolto resta quello di DOC-8, dagli argomenti firmati.
