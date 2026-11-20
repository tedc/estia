# ORD-13 — Esame del primo ciclo: commissione, prove, colloquio e calendario

- Priorità: P1
- Area: Esami › Primo ciclo
- Livello: difficile
- Chi: —
- File: il modulo nuovo apps/api/src/exams (nuovo, nato in ORD-12), le cattedre delle classi terze in
  `packages/db/src/schema/structure.ts`, gli organi in `apps/api/src/bodies/bodies.service.ts`, la stampa
  `apps/web/src/components/print-sheet.tsx`
- Esempio: i docenti del consiglio di classe presi dalle cattedre (`teachings`) in
  `apps/api/src/bodies/bodies.service.ts`
- Controllo: test di dominio sulla composizione e sulle prove, test RLS, e2e dell'API e della webapp con
  `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. L'esame del primo ciclo (D.Lgs. 62/2017, art. 8, e DM
741/2017) ha prove scritte, colloquio, sottocommissioni e voto finale. Dopo ORD-12. Voto finale,
alunni con PEI o PDP, verbali e tabellone sono in ORD-31.

Fatto quando:

1. **Commissione e sottocommissioni**: le sottocommissioni sono i consigli delle classi terze, presiede
   il dirigente o un delegato; si creano dalle classi in un tocco.
2. **Le prove**: italiano, matematica, lingue, colloquio, e la prova di strumento per l'indirizzo
   musicale. L'elenco viene dalla norma (da verificare in ORD-30) e si vede con la norma accanto; date,
   durata e criteri di correzione li sceglie la scuola.
3. **Calendario** delle prove e presenze dei candidati, in registro o su carta (foglio stampabile).
4. **Il voto di ogni prova** si scrive in registro; un voto sbagliato si annulla con motivo, mai
   cancellato.
