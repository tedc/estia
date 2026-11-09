# REG-9 — Le assenze di uno studente nelle mie ore

- Priorità: P1
- Area: Registro di classe › Presenze
- Livello: difficile
- Chi: Claude (card/reg-9)
- File: `packages/domain/src/attendance.ts`, `apps/api/src/students/` (overview), le lezioni firmate di
  `apps/api/src/register/register.service.ts`, la scheda `apps/web/src/app/(app)/studenti/[id]/page.tsx`,
  l'appello in `apps/web/src/components/register/`, i voti `apps/web/src/app/(app)/classi/[id]/voti`
- Esempio: il conteggio delle assenze per la validità dell'anno (`packages/domain/src/attendance.ts`)
- Controllo: test del dominio sui casi (assenza del giorno, entrata dopo, uscita prima, assenza
  oraria, ora annullata, studente fuori classe), e2e dell'API e della webapp, poi `pnpm check`

Chiesto dall'umano il 9/11: «sarà possibile, per un docente, vedere con semplicità le assenze di dato
studente nelle proprie ore».

Oggi la scheda dello studente elenca le assenze del giorno, le entrate e le uscite, e l'appello mostra
le assenze degli ultimi 30 giorni, ma niente dice quante **ore della mia materia** lo studente ha perso.
Fatto quando:

1. **Il calcolo** (dominio, funzione pura): per ogni lezione firmata di una cattedra, lo studente è
   assente se manca tutto il giorno, se entra dopo la fine dell'ora o esce prima dell'inizio, o se ha
   un'assenza oraria in quell'ora; un'entrata o un'uscita a metà dell'ora conta i minuti persi. Non
   conta se lo studente era fuori classe per un'attività della scuola (PCTO, uscita) o se la lezione
   non era per il suo gruppo. Le ore annullate non contano.
2. **L'API** dà, per uno studente e una cattedra (o una materia), le ore e i minuti persi, le lezioni
   fatte, la quota, e l'elenco delle lezioni perse (giorno, ora, motivo, giustificata o no), in un
   periodo (anno, periodo dello scrutinio, date). Il docente vede le sue cattedre; il coordinatore,
   la presidenza e la segreteria tutte quelle della classe.
3. **La webapp**: nella scheda dello studente il docente trova subito «Nelle mie ore» (numero, quota e
   l'elenco), con la scelta della materia se ne ha più d'una nella classe; nell'appello e nei voti, sul
   nome dello studente, il numero delle ore perse nella mia materia. Il coordinatore vede la tabella
   per materia.
4. **Lo scrutinio e la pagella** possono usare lo stesso numero (ore di assenza per disciplina); se la
   pagella le mostra lo sceglie la scuola (valore iniziale: sì, come nelle pagelle d'uso).
5. **Quando una lezione conta** è una scelta della scuola con un valore iniziale: per esempio da quanti
   minuti un'entrata a metà ora diventa un'ora persa (valore iniziale: si contano i minuti).

Fatto il 8/11: `subjectAbsences` nel dominio, `GET students/:id/subject-absences` e `GET classes/:id/subject-absences`, «Nelle mie ore» nella scheda con elenco stampabile, le ore sul nome nell'appello e nei voti, la tabella per materia per coordinatore e scuola, le ore per materia nella pagella e la scelta della scuola in `/segreteria/parametri` (manca la migrazione: `INTEGRATION-NOTES.md`).
