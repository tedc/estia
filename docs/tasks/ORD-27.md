# ORD-27 — Disciplina e uscite secondo l'ordine

- Priorità: P2
- Area: Disciplina; Uscite didattiche
- Livello: difficile
- Chi: —
- File: `packages/domain/src/discipline.ts`, `DISCIPLINARY_MEASURE_KINDS` e `DISCIPLINARY_BODIES` in
  `packages/domain/src/vocabulary.ts`, le uscite in `packages/domain/src/trips.ts` e il gruppo `TRIPS` di
  `apps/api/src/school-settings/criteria.ts`, `studentsPerCompanion` in `packages/db/src/schema/schools.ts`
- Esempio: il gruppo `DISCIPLINE_PAPER` di `apps/api/src/school-settings/criteria.ts`
- Controllo: test di dominio per ogni ordine, e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Lo Statuto delle studentesse e degli studenti vale per
le secondarie; primaria e infanzia hanno il regolamento della scuola. Nelle uscite infanzia e primaria
usano spesso meno alunni per accompagnatore. Dopo ORD-3.

Fatto quando:

1. **Le misure disciplinari ammesse** sono per ordine: valore iniziale le misure dello Statuto per
   media e superiori; per primaria e infanzia le misure del regolamento della scuola (valore iniziale
   proposto: senza sospensioni). La norma per primaria e infanzia (lo Statuto non vale lì; resta da
   verificare cosa si applica) si verifica in ORD-30.
2. Le schermate **nascondono** le misure che l'ordine non ammette; i valori enumerati restano.
3. **Studenti per accompagnatore** e altre regole delle uscite sono per ordine, con il valore della
   scuola come predefinito.
4. Le uscite di un comprensivo si possono filtrare per ordine e plesso.
