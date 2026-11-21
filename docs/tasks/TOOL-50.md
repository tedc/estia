# TOOL-50 — «Verifica» dentro il registro: le immagini come allegati del registro

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Verifica (registro: allegati)
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: gli allegati `packages/db/src/schema/attachments.ts`, `apps/api/src/attachments/attachments.service.ts` e
  `apps/api/src/attachments/owner-access.ts` (chi legge un allegato è chi legge l'atto), `ATTACHMENT_OWNER_KINDS`
  in `packages/domain/src/vocabulary.ts`, l'archivio di TOOL-48, il campo immagine di TOOL-22 in
  `packages/test-paper/src/model.ts`, `apps/verifica/src/register-gateway.ts`
- Esempio: gli allegati di oggi (mai cancellati, ritirati con l'annullamento; i tipi ammessi in
  `packages/domain/src/files.ts`); la galleria del vecchio `tools/verifiche/apps/web/src/lib/galleria.ts`
- Controllo: e2e dell'API in `apps/api/src/attachments/` (un'immagine della prova la legge solo il docente della
  prova; un altro docente no; uno studente no), test RLS se serve una tabella nuova, test di `apps/verifica`
  (prova con immagine salvata e riaperta dal registro), poi `pnpm check`

Dalla decisione 2026-11-21. TOOL-22 mette le immagini nel modello della prova e nel foglio; da solo stanno nel
file. Dentro il registro un'immagine dentro il JSON di ogni versione (TOOL-48) moltiplica il peso a ogni
salvataggio e non passa dai controlli dei file del registro (tipo letto dal contenuto, antivirus). Va dopo
TOOL-22 e TOOL-48.

Fatto quando:

1. Dentro il registro un'immagine aggiunta a un esercizio si carica come allegato del registro (un tipo di
   proprietario nuovo aggiunto in fondo a `ATTACHMENT_OWNER_KINDS`, migrazione additiva dell'enum) e la prova
   tiene solo il riferimento all'allegato; le versioni della prova lo condividono senza copiarlo.
2. **Chi legge**: chi legge la prova (TOOL-48 punto 3); quando una versione diventa la prova di una verifica
   (PRV-1) le sue immagini seguono le regole di rilascio di `packages/domain/src/assessment-papers.ts`.
3. **Galleria** del docente dentro il registro: le sue immagini già caricate, con nome e ricerca, da riusare in
   un'altra prova (la vista è quella di TOOL-22 punto 4).
4. «Scarica» (il `.json` per lo strumento da solo) mette dentro il file le immagini, così il file si apre anche
   fuori; caricare quel file nel registro (TOOL-51) le rimette come allegati.
5. Un'immagine non si cancella: si ritira con motivo, e le prove che la usano lo dicono.
