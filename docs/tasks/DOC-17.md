# DOC-17 — Importare un .docx della scuola come punto di partenza di un modello

- Priorità: P2
- Area: Documenti › Catalogo
- Livello: difficile
- Chi: —
- File: i tipi di file ammessi in `packages/domain/src/files.ts` (il .docx si carica già), gli allegati in
  `apps/api/src/storage/storage.ts` e l'antivirus in `apps/api/src/storage/virus-scanner.ts`, le regole sull'AI in `docs/rules/privacy-ai.md`
- Esempio: l'import della segreteria con anteprima prima di salvare (rotta imports/preview in
  `apps/api/src/secretariat/secretariat.controller.ts`): si propone, una persona conferma
- Controllo: test dell'estrazione su .docx di esempio inventati (titoli, tabelle, campi vuoti), e2e dell'API
  (proposta, conferma di una persona, `actorKind: 'agent'` nell'audit), poi `pnpm check`

Deciso dall'umano il 20/11: ridurre all'osso i documenti fatti fuori. Ogni scuola ha già i suoi .docx: rifarli a
mano nell'editor è lento. Si parte dal file della scuola.

Fatto quando:

1. **Estrazione senza AI**: dal .docx si leggono titoli, paragrafi, tabelle e spazi vuoti («______», celle vuote)
   e si propone un modello con sezioni e campi. Libreria con licenza compatibile, scritta in `docs/decisions.md`.
2. **Proposta di fonti**: per ogni campo il registro suggerisce una fonte di DOC-2 quando l'etichetta è chiara
   («Classe», «Materia», «Ore settimanali»).
3. **AI facoltativa**, solo se la scuola l'ha attivata: il modello AI riceve il testo del modulo vuoto, mai dati
   di studenti; propone campi e fonti; è registrato come `actorKind: 'agent'`.
4. **La persona decide**: la proposta si apre nell'editor (DOC-16); niente diventa modello finché una persona non
   lo salva.
5. Il .docx originale resta allegato alla prima versione del modello.
