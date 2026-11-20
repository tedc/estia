# ORD-23 — CPIA: periodi didattici, gruppi di livello e iscrizioni durante l'anno

- Priorità: P2
- Area: Struttura › Istruzione degli adulti
- Livello: difficile
- Chi: —
- File: classi, periodi e gruppi `study_groups` in `packages/db/src/schema/structure.ts`, le iscrizioni
  in `packages/db/src/schema/people.ts`, il monte ore personale in `packages/db/src/schema/student-annual-minutes.ts`
- Esempio: il monte ore annuo personale in `packages/domain/src/attendance.ts` (`effectiveAnnualMinutes`)
- Controllo: test di dominio, test RLS, e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Il CPIA (DPR 263/2012) non ha classi annuali: ha
percorsi di alfabetizzazione, primo e secondo livello divisi in periodi didattici, gruppi di livello,
unità di apprendimento, iscrizioni durante tutto l'anno. Dopo ORD-1 e ORD-3.

Fatto quando:

1. **Percorsi e periodi**: una classe del CPIA è un gruppo di un percorso e di un periodo, come deciso
   in ORD-1, con le ore del percorso (valori indicativi da verificare, ORD-30).
2. **Gruppi di livello** di alfabetizzazione (A1, A2), anche fra sedi.
3. **Iscrizioni in ogni momento** dell'anno, con data d'ingresso: le ore si contano da lì. Anche su
   carta (modulo stampabile registrato dalla segreteria); un ritiro chiude l'iscrizione con data e
   motivo, non la cancella.
4. **Unità di apprendimento**: elenco per percorso, ore e quota a distanza come parametri.
5. **Sedi**: le sedi sono plessi; per le sedi carcerarie l'accesso ai dati è più stretto, scelta da
   verificare con un CPIA (ORD-30).
