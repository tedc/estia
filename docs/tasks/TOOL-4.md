# TOOL-4 — «Verifica»: compositore e correttore nuovi, da soli o con il registro

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`)
- Livello: difficile
- Chi: —
- File: un pacchetto nuovo packages/test-paper (nuovo) (regole pure: domande, punti, voto, fila B, versione semplificata) e l'app apps/verifica (nuova); nel registro le rotte `/client/…` di `apps/api/src/client-access/` e la prova allegata alla verifica (PRV-1)
- Esempio: le proposte di voto di PRV-2 (`docs/tasks/PRV-2.md`) e le verifiche dell'agenda; i bisogni dei docenti scritti nel compositore dell'umano (`tools/verifiche`, solo come elenco di cosa serve: il codice non si riusa)
- Controllo: test del pacchetto (punti, voto, fila B, semplificata, formule), e2e dell'app da sola (scrive, stampa, esporta, reimporta) e collegata (sceglie la verifica, abbina a mano, manda le proposte), poi `pnpm check`

Indicazione dell'umano del 19/11: non si usa il compositore che esiste, se ne fa uno nuovo collegato al
registro che può vivere da solo.

Fatto quando:

1. **Da solo**: si scrive una prova (sezioni, scelta multipla anche «solo le lettere», vero o falso,
   completa, collega, ordina, aperte, formule con un editor visuale), si stampa leggibile per DSA, si fa la
   fila B e la versione semplificata, si esporta e reimporta il file, si corregge con le risposte e il voto
   proposto dalle fasce. Niente nomi salvati.
2. **Con il registro**: «Collega il registro», poi la prova si allega alla verifica in agenda (PRV-1) e da
   «Correggi» si mandano i voti proposti alla verifica (PRV-2): solo il voto, i punti se il docente lo
   spunta, abbinamento degli elaborati sempre a mano; diventano voti quando il docente li conferma.
3. Le scelte della scuola (fasce del voto, scala) arrivano dal registro quando è collegato, altrimenti le
   sceglie il docente.

4. **Aspetto e gesti del compositore di oggi** (`~/Sites/verifiche`): foglio al centro come sarà stampato,
   pannello dell'esercizio, intestazione scritta sul foglio, caratteri e spaziature per DSA, uso dal
   telefono e dall'iPad. Si guarda come riferimento, il codice è nuovo.
5. Da solo salva nel browser, su file e nel Google Drive del docente (TOOL-0).

Fatto il 20/11/2026 (da integrare): `packages/test-paper` e `apps/verifica` con «Componi» e
«Correggi», `GET /client/grading`; e2e da solo e collegato (registro finto nel test) con axe.
Restano: fasce del voto della scuola nel registro, l'allegato da fuori, l'e2e con il registro di
sviluppo vero (serve il database).
