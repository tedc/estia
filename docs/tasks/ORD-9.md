# ORD-9 — Scrutinio con giudizi e comportamento secondo l'ordine

- Priorità: P0
- Area: Scrutinio
- Livello: difficile
- Chi: —
- File: la proposta `proposeGrade` e la media con il comportamento in `packages/domain/src/scrutiny.ts`, le
  tabelle dello scrutinio in `packages/db/src/schema/scrutiny.ts` (voto proposto, comportamento 1–10), i
  contratti in `packages/contracts/src/scrutiny.ts`, la pagina `apps/web/src/app/(app)/classi/[id]/scrutinio/page.tsx`
- Esempio: il giudizio di religione e attività alternativa in `packages/domain/src/scrutiny.ts` (SCR-2)
- Controllo: test di dominio per ogni ordine, e2e dell'API e della webapp con `expectAccessible`, poi
  `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. In primaria lo scrutinio dà giudizi sintetici per
disciplina e per il comportamento (L. 150/2024, OM 3/2025; da verificare in ORD-30); in media il comportamento è in decimi (L. 150/2024);
l'infanzia non ha scrutinio. Il credito vale solo per le superiori. Dopo ORD-8.

Fatto quando:

1. **Il voto di scrutinio può essere un giudizio** della scala dell'ordine, in aggiunta al numero; il
   contratto accetta numero o giudizio e resta compatibile con i client di oggi.
2. **La proposta** del docente è un giudizio quando l'ordine usa i giudizi (dal più frequente o
   dall'ultimo, scelta della scuola), un numero altrimenti.
3. **Il comportamento** è un giudizio in primaria e un voto in decimi in media e superiori, dalle regole
   dell'ordine.
4. **Il credito** si calcola solo se le regole dell'ordine lo prevedono: in un omnicomprensivo una 3ª
   media non riceve mai una fascia di credito.
5. **Chi scrutina**: in primaria i docenti contitolari (il team, ORD-16), presieduti dal dirigente o da
   un delegato; altrove il consiglio di classe.
6. **L'infanzia non ha scrutinio**: la voce non c'è.
7. **Atti**: un giudizio di scrutinio deliberato si annulla con motivo, autore e data, come il voto di
   oggi; le forme su carta che lo scrutinio ha già (per esempio la pagella consegnata su carta, HYB-10,
   con `paperRecordColumns()` in `packages/db/src/schema/scrutiny.ts`) valgono anche con i giudizi.
