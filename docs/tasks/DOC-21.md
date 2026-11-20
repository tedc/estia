# DOC-21 — Bozza delle parti descrittive proposta dall'AI, senza nomi

- Priorità: P2
- Area: Documenti › AI
- Livello: difficile
- Chi: —
- File: le regole in `docs/rules/privacy-ai.md` e `docs/compliance`, il riempimento delle fonti di DOC-2, il
  servizio `apps/api/src/documents/documents.service.ts`
- Esempio: nessuno ancora nel registro: è il primo uso dell'AI sui documenti
- Controllo: test che provano che nessun nome, codice fiscale o dato sanitario arriva al fornitore; e2e dell'API
  (bozza proposta, persona che conferma, `actorKind: 'agent'` nell'audit), poi `pnpm check`

Deciso dall'umano il 20/11: ridurre all'osso il lavoro a mano. Le parti descrittive (andamento della classe nella
relazione finale, sintesi del programma svolto) partono dai numeri che il registro ha già. Regola d'oro 4: l'AI
propone, la persona decide.

Fatto quando:

1. **Solo se la scuola lo attiva** (valore iniziale: spento), per modello e per sezione, con il fornitore
   dichiarato e il luogo dove tratta i dati.
2. **Al modello vanno solo dati aggregati senza nomi**: numeri, medie, argomenti delle lezioni. Mai i modelli
   riservati (DOC-20).
3. **La bozza è una proposta**: compare segnata come proposta, la persona la cambia o la scarta; una versione
   nasce solo quando la persona salva. Nell'audit `actorKind: 'agent'`, modello usato e chi ha confermato.
4. Senza AI il documento funziona uguale: la bozza dai dati (DOC-2) resta la base.
