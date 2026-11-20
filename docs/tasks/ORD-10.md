# ORD-10 — Esiti di fine anno per ordine: ammissione, non ammissione, sospensione

- Priorità: P0
- Area: Scrutinio › Esiti
- Livello: difficile
- Chi: —
- File: `packages/domain/src/outcomes.ts` (oggi: 5ª → esame di Stato, sospensione del giudizio,
  elaborato di cittadinanza), `apps/api/src/scrutiny/outcomes.service.ts`, le tabelle di debiti, recuperi
  ed elaborati in `packages/db/src/schema/scrutiny.ts`, `apps/web/src/components/scrutiny-outcomes.tsx`
- Esempio: i test degli esiti in `packages/domain/src/outcomes.test.ts`
- Controllo: test di dominio per ogni ordine e per ogni caso qui sotto, e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Le regole degli esiti cambiano molto fra gli ordini
(D.Lgs. 62/2017, artt. 3 e 6). Dopo ORD-9.

Fatto quando:

1. Le regole degli esiti vengono dal **profilo dell'ordine** (ORD-3): sospensione del giudizio sì o no,
   anno finale, esito dell'ultimo anno, ammissione con insufficienze, elaborato di cittadinanza.
2. **Primaria**: ammissione anche con apprendimenti in via di acquisizione; la non ammissione è
   eccezionale, motivata e all'unanimità dei contitolari (D.Lgs. 62/2017, art. 3). Il registro chiede la
   motivazione e controlla l'unanimità.
3. **Media**: niente sospensione né debiti; ammissione anche con insufficienze per delibera motivata;
   con comportamento sotto 6 nessuna ammissione (L. 150/2024); in 3ª ammissione all'esame con voto
   (ORD-12).
4. **Superiori**: come oggi.
5. **Infanzia**: nessun esito. **CPIA**: esito per periodo didattico (ORD-23).
6. Debiti, recuperi, elaborati ed esiti rinviati **si nascondono** dove la sospensione non c'è; i valori
   enumerati degli esiti si aggiungono solo in coda.
