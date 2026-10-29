# SUB-5 — Il sostegno nelle supplenze

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto (richiesta dell'umano del 29/10)
- Livello: difficile (regole sensibili, dati sullo studente con disabilità)
- Chi: —
- File: `packages/domain/src/cover.ts` (`rankCandidates`, `coverReasons`), `dashboard` e `coTeacherPresent` in `apps/api/src/cover/cover.service.ts`
- Esempio: le ore liberate (`freed`) e i motivi (`reasons`) già nel cruscotto
- Controllo: `pnpm --filter @registro/domain test`, i test di `cover`, poi `pnpm check`
- Fatto quando:
  1. un docente di sostegno (cattedra `support`) in compresenza **non** fa risultare coperta l'ora di
     un collega assente: è in classe per lo studente; l'ora resta scoperta, con lui come candidato
     marcato «sostegno in classe» (la presidenza decide, il registro non lo sposta da solo);
  2. un docente di sostegno è **liberato** quando gli studenti con PEI della classe in cui è in
     compresenza sono tutti assenti in quell'ora: compare come candidato senza costo, motivo
     «studente seguito assente»;
  3. quando è assente un docente di sostegno, tra i candidati vanno prima gli altri docenti di
     sostegno (motivo «docente di sostegno»), poi gli altri;
  4. nei motivi e nel foglio firme non compare mai il nome dello studente né la disabilità: solo
     «studente seguito assente».

**Da verificare** con un DS (e la normativa sull'uso del docente di sostegno per le supplenze): se nel
caso 1 la scuola preferisce escluderlo del tutto, e se nel caso 2 vale anche per assenze di poche ore.
