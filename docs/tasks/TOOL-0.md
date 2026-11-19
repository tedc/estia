# TOOL-0 — La base degli strumenti: pacchetto `ui`, modello di app, collegamento al registro

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`)
- Livello: difficile
- Chi: —
- File: i controlli e i blocchi di `apps/web/src/components/fields.tsx` e `apps/web/src/components/ui.tsx` da spostare in un pacchetto nuovo packages/ui (nuovo); il client generato `packages/client`; l'accesso dei client `apps/api/src/client-access/`; `.dependency-cruiser.cjs`, `docs/architecture.md`
- Esempio: la web `apps/web` (Next.js 16, stile in `apps/web/src/app/globals.css`) e il giro OAuth di `apps/api/src/client-access/prv-2.e2e.test.ts`
- Controllo: la web resta uguale (i suoi e2e passano), un'app di prova apps/orario (nuova) vuota si avvia, si collega a un registro di sviluppo e si scollega (e2e), poi `pnpm check` e `pnpm layers`

Fatto quando:

1. **packages/ui (nuovo)**: i controlli dei form (React Aria), i blocchi, lo stile e il tema della web passano
   in un pacchetto che usano la web e gli strumenti; la web non cambia aspetto.
2. **packages/tool-kit (nuovo)** (o dentro `ui`): «Collega il registro» con codice e PKCE dal browser (token solo
   nella scheda, «Scollega», ritorno sicuro alla pagina), il salvataggio nel browser e su file (JSON con
   versione), l'avviso «modifiche non salvate su file». Lo stesso per tutti gli strumenti.
3. **Il modello di app**: `apps/<strumento>` Next.js che si pubblica da solo, senza database né account,
   con la sua pagina d'aiuto e la privacy; livelli L2 registrati come la web.
4. **Dal registro**: gli scope dei client crescono per strumento (`CLIENT_SCOPES`), e la scuola registra
   ogni strumento con il suo indirizzo di ritorno.

5. **Tre modi di salvare**, uguali per tutti gli strumenti: nel browser, su file e nel **Google Drive** del
   docente («Entra con Google», permesso `drive.file`, nessun database nostro), come il compositore di oggi.
6. **Dentro il registro** gli strumenti si aprono dal menu con l'accesso di chi è entrato (docenti e
   amministrativi), senza collegamento OAuth; i dati vengono dall'API come per la web.
7. **Lo stile è dello strumento**, preso dal vecchio (compositore e `teachers-table`): packages/ui (nuovo) dà i
   controlli accessibili, non impone l'aspetto della web.
