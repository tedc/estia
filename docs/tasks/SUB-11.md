# SUB-11 — Uscite dei minorenni: le tre scelte lasciate aperte da SUB-10

- Priorità: P1
- Area: Registro di classe; Personale › Supplenze dell'ultimo minuto
- Livello: umano
- Chi: —
- File: `packages/domain/src/exit-clearance.ts` (`checkIndividualExit`),
  `apps/api/src/register/register.service.ts`, `apps/api/src/class-events/exit-clearance.ts`
- Esempio: SUB-10 (`docs/tasks/SUB-10.md`), la voce «Rilettura» di SUB-10 in `docs/decisions.md`
- Controllo: `apps/api/src/class-events/sub-10.e2e.test.ts`, poi `pnpm check`

La revisione avversaria di SUB-10 (24/11) ha trovato tre casi che il registro oggi lascia passare;
sono regole che c'erano prima di SUB-10, per questo non sono state cambiate senza l'umano:

1. **Uscita del singolo prima dell'ora della classe.** Un'uscita registrata prima dell'ora a cui esce
   la classe è un'uscita normale e non chiede il visto: un docente che scrive 9:59 invece di 10:00 fa
   uscire un minorenne senza visto (resta in `audit_log`, ma non è bloccato).
   Proposta di Claude Code: in un giorno con uscita anticipata della classe, ogni uscita di un
   minorenne senza visto, senza richiesta della famiglia, senza permesso o senza ritiro con delega è
   rifiutata (o avvisata, secondo il parametro di SUB-10).
2. **«Richiesta del genitore» scelta dal docente.** Vale come autorizzazione (il genitore che telefona o
   si presenta); il registro controlla solo che sia un genitore che può agire per lo studente.
3. **Richiesta della famiglia ancora in attesa.** Conta già come visto (come in HYB-5).

Fatto quando l'umano ha deciso i tre punti, la decisione è in `docs/decisions.md` e, se cambia
qualcosa, il dominio e i test la seguono.
