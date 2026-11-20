# SUB-9 — Le supplenze del giorno per i collaboratori scolastici

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: media
- Chi: Claude (20/11), da integrare
- File: il cruscotto `apps/api/src/cover/cover.service.ts`, il foglio firme e l'elenco per la portineria
  `apps/web/src/app/(app)/segreteria/supplenze/signature-sheet.ts`, i ruoli in `packages/domain/src/vocabulary.ts`
  (`school_assistant`, collaboratore scolastico), i gruppi di `apps/api/src/school-settings/criteria.ts`
- Esempio: l'elenco delle classi che entrano dopo o escono prima per la portineria (SUB-6)
- Controllo: e2e dell'API (il collaboratore vede il foglio del giorno del suo plesso, senza motivi delle
  assenze, e non può assegnare niente) e della webapp sul telefono con `expectAccessible`, poi `pnpm check`

Chiesto dall'umano il 19/11: «il personale ATA lato custodi solitamente non ha accesso al registro ma lo
strumento delle supplenze gli tornerebbe utile». È così: i collaboratori scolastici vigilano le classi
scoperte, aprono e chiudono la portineria per le entrate posticipate e le uscite anticipate, e oggi lo
sanno dal foglio appeso o a voce.

Fatto quando:

1. **Il foglio del giorno**, in sola lettura, per i collaboratori scolastici (`school_assistant`) del
   plesso: ore scoperte adesso e più tardi (classe, aula, ora), chi arriva a coprirle, classi da
   vigilare finché arriva qualcuno, classi che entrano dopo o escono prima con l'ora, aggiornato da solo.
   Pensato per il telefono, con una schermata sola.
2. **Mai i motivi delle assenze** dei docenti né altri dati del personale: solo chi copre cosa.
3. **Chi lo vede lo sceglie la scuola**: quali profili ATA (valore iniziale: collaboratori scolastici e
   DSGA), e se anche per tutto l'istituto o solo per il proprio plesso (valore iniziale: il plesso).
4. **Anche senza account personale**: se la scuola lo vuole, un indirizzo per plesso con un codice che la
   presidenza cambia quando vuole, da aprire sul telefono della portineria; ogni apertura in `audit_log`.
   E il foglio stampato di sempre (forme ibride).
5. Il collaboratore può segnare «classe vigilata da me» per un'ora scoperta, se la scuola lo sceglie, e
   la presidenza lo vede nel cruscotto.
6. Lo stesso foglio esce dallo strumento «Supplenze» quando vive da solo (TOOL-2): esportato o condiviso.

Stato (20/11): punti 1-5 nel codice. API `apps/api/src/cover-sheet/` sopra il cruscotto, parametri
`COVER_SHEET`, tabelle `cover_sheet_links` e `cover_supervisions`, schermate
`apps/web/src/app/(app)/supplenze-oggi/page.tsx` e `apps/web/src/app/scuole/[codice]/supplenze/page.tsx`,
blocco della presidenza in `apps/web/src/app/(app)/segreteria/supplenze/cover-sheet-block.tsx`. Resta
il punto 6 (TOOL-2, strumento a sé) e la prova e2e con il database. Decisione del 20/11 in
`docs/decisions.md`.
