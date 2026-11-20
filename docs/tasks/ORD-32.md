# ORD-32 — Esame del primo ciclo: i candidati privatisti

- Priorità: P2
- Area: Esami › Primo ciclo
- Livello: media
- Chi: —
- File: il modulo nuovo apps/api/src/exams (nuovo, nato in ORD-12), gli studenti in
  `packages/db/src/schema/people.ts`, le colonne carta o registro `paperRecordColumns()` in
  `packages/db/src/schema/columns.ts`, i parametri in `apps/api/src/school-settings/criteria.ts`
- Esempio: un atto della segreteria con forma su carta, come le uscite in `packages/db/src/schema/trips.ts`
- Controllo: test di dominio sulla data limite, test RLS, e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Separata da ORD-12 perché è un flusso a sé: chi non
frequenta la scuola chiede di sostenere l'esame del primo ciclo come privatista (D.Lgs. 62/2017, art. 10;
da verificare, ORD-30). Dopo ORD-12.

Fatto quando:

1. **La domanda** del privatista si registra come atto della segreteria, in registro o su carta, con
   data e allegati.
2. **La data limite** delle domande è un parametro della scuola con il valore iniziale della norma (da
   verificare, ORD-30); una domanda fuori termine è segnalata, non rifiutata in silenzio.
3. **L'ammissione** del privatista (requisiti, eventuale prova INVALSI) usa le stesse regole di ORD-12,
   con un codice stabile per ogni requisito mancante.
4. Il privatista compare fra i candidati della sottocommissione assegnata (ORD-13).
5. Una domanda o un'ammissione sbagliata si annulla con motivo, mai cancellata; tutto in `audit_log`.
