# DID-1 — Materiali per la didattica e chi li ha aperti

- Priorità: P1
- Area: Registro › Didattica
- Livello: difficile
- Chi: —
- File: `apps/api/src/attachments/` (lo scaricamento finisce già in `audit_log` come `attachment.download`),
  `ATTACHMENT_OWNER_KINDS` in `packages/domain/src/vocabulary.ts`, un modulo nuovo in `apps/api/src/` per i
  materiali, le pagine della classe in `apps/web/src/app/(app)/classi/[id]/` e l'area di studenti e
  famiglie in `apps/web/src/app/(app)/famiglia/[sid]/`
- Esempio: gli allegati dei compiti (`homework`) e della verifica (`assessment`, PRV-1)
- Controllo: e2e dell'API (pubblica, apre, conta, non vede chi non deve) e della webapp con
  `expectAccessible`, poi `pnpm check`

Chiesto dall'umano il 14/11: «una cosa che manca in ClasseViva sono i log della sezione didattica: non
si sa mai se gli studenti scaricano o meno la roba».

Oggi ci sono allegati ai compiti e alle verifiche, e ogni scaricamento è già scritto in `audit_log`,
ma non c'è una sezione dei materiali né una vista per il docente. Fatto quando:

1. **Materiali della classe**: il docente pubblica file e collegamenti (video, pagine) per una classe,
   un gruppo o alcuni studenti, per materia e, se vuole, per lezione (REG-10) o argomento; da una data,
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
