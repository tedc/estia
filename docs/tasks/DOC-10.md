# DOC-10 — Relazione finale, relazione del coordinatore e documento del 15 maggio a parti

- Priorità: P1
- Area: Documenti › Fine anno
- Livello: media
- Chi: —
- File: `apps/api/src/documents/documents.service.ts` (oggi il 15 maggio rifiutato se `level !== 5`),
  `may15Template` e `MAY_15_SECTIONS` in `packages/domain/src/documents.ts`, voti e assenze in
  `packages/db/src/schema/register.ts`, esiti in `packages/domain/src/outcomes.ts`
- Esempio: il modello del documento del 15 maggio di oggi
- Controllo: e2e dell'API (parti dei docenti, stato «manca la parte di …», statistiche senza nomi), poi `pnpm check`

Deciso dall'umano il 20/11: automatizzare relazioni e documenti di fine anno, per ogni ordine di scuola.

Fatto quando:

1. **Relazione finale disciplinare**: riprende gli obiettivi del piano di lavoro (DOC-9) e mette accanto i dati:
   distribuzione di voti o livelli, assenze, ore svolte, verifiche, uscite e progetti della classe.
2. **Documento composto da parti**: un modello può chiedere una parte a ogni docente del consiglio. Il
   coordinatore vede «manca la parte di …», sollecita (DOC-4) e unisce. Vale per la relazione coordinata e per
   il documento del 15 maggio (D.Lgs. 62/2017, art. 17, comma 1), che riprende anche i programmi svolti (DOC-8).
3. **Ultimo anno dal corso, non dal numero 5**: lo fa ORD-28 (il documento del 15 maggio dipende dal modello e
   dall'ordine); questa scheda lo usa e non lo rifà. Se valga anche per i percorsi serali e di secondo livello
   dell'istruzione degli adulti è da verificare (DOC-22).
4. **Privacy**: niente nomi di studenti con piano nel documento pubblicato; la versione per l'albo esce dalla
   regola di DOC-5.
5. I modelli iniziali sono diversi per ordine (relazione finale della primaria, della secondaria di primo e di
   secondo grado), e la scuola li cambia.
6. **Carta**: le relazioni si stampano e si consegnano anche su carta, come ogni modello (DOC-6).
