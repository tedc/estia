# DOC-19 — Richieste e segnalazioni ordinarie come modelli: acquisti, guasti, esperti esterni

- Priorità: P2
- Area: Documenti › Istanze all'ufficio
- Livello: media
- Chi: —
- File: le richieste del personale in `packages/db/src/schema/staff-requests.ts` e `STAFF_REQUEST_KINDS` in
  `packages/domain/src/vocabulary.ts`, chi decide in `apps/api/src/staff-requests/decider.ts`, i plessi in
  `packages/db/src/schema/structure.ts` (`campuses`)
- Esempio: la richiesta del personale con decisore scelto dalla scuola (`STAFF_DECIDERS`)
- Controllo: e2e dell'API (richiesta dal modello, decisione con motivo, notifica) e della webapp con
  `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: «ogni forma di documento che si fa». Oltre alla didattica, docenti e ATA mandano
all'ufficio richieste su moduli scaricati: materiale di facile consumo o acquisti, guasti e manutenzione,
ingresso di un esperto esterno in classe, autorizzazione a incarichi esterni, formazione o missione.

Fatto quando:

1. **Queste richieste sono modelli** del motore (DOC-1) di ambito «persona» o «plesso», con un decisore scelto
   dalla scuola (DOC-5). Non si aggiungono tipi fissi a `STAFF_REQUEST_KINDS` per ognuna.
2. **Modelli iniziali** (in DOC-18): richiesta di acquisto, segnalazione di guasto con plesso e aula, ingresso di
   un esperto (date prese dall'orario della classe), incarico esterno, formazione.
3. **Esito con motivo**, avviso a chi ha chiesto, protocollo se il modello lo chiede.
4. Restano richieste del personale (`staff-requests`) quelle che toccano assenze e presenze (ferie, permessi):
   il piano delle ferie estive, se serve, è una scheda a parte del personale, non un modello qui.
5. **Carta e annullamento**: la richiesta si presenta anche su carta e la segreteria la registra (DOC-6, come
   HYB-9 per le richieste del personale); chi chiede la ritira con motivo, nessuna richiesta si cancella.
