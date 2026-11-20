# DOC-5 — Il percorso del documento lo sceglie la scuola: approvazione, delibera, protocollo, albo

- Priorità: P1
- Area: Documenti › Percorso
- Livello: difficile
- Chi: —
- File: chi decide nelle richieste del personale in `apps/api/src/staff-requests/decider.ts` e `STAFF_DECIDERS`
  in `apps/api/src/school-settings/criteria.ts`; il protocollo in `apps/api/src/protocol/register.ts`
  (`registerProtocolEntry`); le delibere in `packages/db/src/schema/deliberations.ts` e `DELIBERATION_LINK_KINDS`
  in `packages/domain/src/vocabulary.ts`; l'albo in `apps/api/src/albo/albo.service.ts`
- Esempio: la richiesta del personale con protocollo della richiesta e della decisione (HYB-9, PERS-1)
- Controllo: e2e dell'API (protocollo senza buchi nella stessa transazione, delibera collegata, pubblicazione
  all'albo), poi `pnpm check`

Deciso dall'umano il 20/11: automatizzare l'invio alla segreteria. Ogni scuola ha un percorso diverso: il piano
di lavoro spesso non va a protocollo, il documento del 15 maggio va all'albo, un progetto lo delibera il collegio.

Fatto quando:

1. **Chi approva** è scelto dal modello (DOC-1): nessuno (basta consegnare), coordinatore, presidenza,
   dipartimento, funzione strumentale, DSGA. Valori iniziali per i tipi di oggi, come oggi
   (`requireDocumentAccess` in `apps/api/src/documents/documents.service.ts`): la presidenza per i documenti
   della cattedra, chi presiede il consiglio di classe per il documento del 15 maggio.
2. **Protocollo facoltativo**: se il modello lo chiede, la consegna va a protocollo in entrata (o interno) con
   `registerProtocolEntry`, nella stessa transazione, con la classifica del titolario scelta nel modello.
3. **Delibera facoltativa**: un tipo nuovo in fondo a `DELIBERATION_LINK_KINDS` per collegare il documento alla
   delibera del consiglio di classe, del collegio o del consiglio d'istituto.
4. **Albo facoltativo**: un documento approvato e protocollato si pubblica all'albo come oggi (ALBO-4: l'atto
   prende il documento protocollato con la stessa impronta), con i dati personali tolti dove il modello lo
   indica.
5. **Firma**: firme richieste dal modello (docente, rappresentanti degli studenti, presidenza); ognuna in
   registro o su carta (DOC-6). La firma digitale qualificata non è qui: resta nella gestione documentale.
