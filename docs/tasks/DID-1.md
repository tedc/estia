# DID-1 — Materiali per la didattica e chi li ha aperti

- Priorità: P1
- Area: Registro › Didattica (un'area che nel registro non c'è ancora: `apps/api/src/resources` è la
  prenotazione delle aule)
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: `apps/api/src/attachments/` (lo scaricamento finisce già in `audit_log` come `attachment.download`),
  `ATTACHMENT_OWNER_KINDS` in `packages/domain/src/vocabulary.ts`, un modulo nuovo in `apps/api/src/` per i
  materiali, le pagine della classe in `apps/web/src/app/(app)/classi/[id]/` e l'area di studenti e
  famiglie in `apps/web/src/app/(app)/famiglia/[sid]/`
- Esempio: l'antivirus degli allegati `apps/api/src/storage/virus-scanner.ts` (un file non controllato è
  rifiutato, mai «pulito»); gli allegati dei compiti (`homework`) e della verifica (`assessment`, PRV-1)
- Controllo: e2e dell'API (pubblica, apre, conta, non vede chi non deve) e della webapp con
  `expectAccessible`, poi `pnpm check`

Chiesto dall'umano il 14/11: «una cosa che manca in ClasseViva sono i log della sezione didattica: non
si sa mai se gli studenti scaricano o meno la roba».

Oggi ci sono allegati ai compiti e alle verifiche, e ogni scaricamento è già scritto in `audit_log`,
ma non c'è una sezione dei materiali né una vista per il docente. Fatto quando:

1. **Materiali della classe**: il docente pubblica file e collegamenti (video, pagine) per una classe,
   un gruppo o alcuni studenti, per materia e, se vuole, per lezione (REG-17) o argomento; da una data,
   anche programmata. Si ritirano con un motivo, non si cancellano.
2. **Chi li ha aperti**: per ogni materiale il docente vede chi l'ha aperto o scaricato e chi no, con
   la prima e l'ultima volta e quante volte; anche i collegamenti esterni, aperti passando dal registro.
   Una vista per studente («cosa ha aperto Rossi») sta anche nel pannello di UI-3.
3. **Promemoria**: con un tocco il docente manda un avviso a chi non ha ancora aperto il materiale.
4. **Privacy**: è un trattamento dei dati degli studenti. La scuola sceglie se registrare le aperture
   (valore iniziale: sì, solo per i materiali della didattica), quanto tenerle (valore iniziale: fino
   alla fine dell'anno scolastico) e chi le vede (valore iniziale: il docente che ha pubblicato, il
   coordinatore, la presidenza). Studenti e famiglie vedono accanto al materiale che l'apertura viene
   registrata, e vedono le proprie. Il conteggio non entra nella valutazione se la scuola non lo decide;
   voce in `docs/compliance/gdpr.md` e da far rivedere al DPO.
5. **Carta**: l'elenco della classe con le aperture si stampa (forme ibride, `AGENTS.md`).
6. **Dati e regole d'oro** (ripreso dall'umano il 21/11, con la decisione 2026-11-21): i materiali sono una
   tabella con `school_id` e RLS (test in `packages/db/src/rls.test.ts`), i file sono allegati del registro con
   l'antivirus di `apps/api/src/storage/virus-scanner.ts` e i tipi letti dal contenuto; **la visibilità la
   sceglie il docente** per ogni materiale (solo lui, la classe o il gruppo, anche le famiglie, da una data);
   un materiale non si cancella, si ritira con motivo, autore e data, e ogni pubblicazione e ritiro va in
   `audit_log`.
7. È la base di TOOL-55 (importare un PDF o una presentazione e farne una bozza di prova) e il posto dove una
   prova di «Verifica» può diventare materiale per la classe (TOOL-53, TOOL-54).
