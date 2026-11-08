# SUB-7 — Supplenze ibride: firma nel registro e firma sul foglio, la scuola sceglie

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: difficile
- Chi: —
- File: `apps/api/src/substitutions/substitutions.service.ts` (presa visione), la firma del supplente in
  `apps/api/src/register/register.service.ts` (ruolo `substitute`), il cruscotto
  `apps/api/src/cover/cover.service.ts`, il foglio firme
  `apps/web/src/app/(app)/segreteria/supplenze/signature-sheet.ts`, la pagina `/segreteria/supplenze`,
  `/oggi` del docente
- Esempio: i gruppi di `apps/api/src/school-settings/criteria.ts` (per esempio `COVER_OPTIONS`)
- Controllo: test del dominio, e2e dell'API sul giro (avviso, presa visione nel registro o su carta,
  firma della lezione), e2e della webapp, poi `pnpm check`

Chiesto dall'umano l'8/11: «si può fare anche la firma su registro direttamente per le sostituzioni,
pensiamo sempre a forme ibride cartaceo/digitali».

Oggi il supplente può già prendere visione (SUB-1) e firmare la lezione nel registro come
`substitute`, ma il foglio firme di carta e il registro non si parlano. Fatto quando:

1. **La scuola sceglie** per la presa visione della supplenza e per la firma della lezione: solo nel
   registro, solo su carta, oppure tutte e due (valore iniziale: tutte e due). Le scelte stanno in un
   gruppo dei parametri, con un blocco nella pagina delle supplenze.
2. **Firma nel registro**: il supplente vede la supplenza in `/oggi` e nella notifica, prende visione
   con un tocco e firma l'ora dal registro di classe, come oggi.
3. **Firma su carta**: la segreteria o la vicepresidenza segna nel registro «firmato sul foglio» per
   una supplenza (chi, quando, con l'atto in `audit_log`; si annulla con motivo, non si cancella).
   Un foglio firmato si può allegare scansionato alla giornata (facoltativo).
4. **Il cruscotto e il foglio mostrano lo stato** di ogni supplenza: avvisato, presa visione (nel
   registro o su carta), lezione firmata nel registro. Il foglio stampato segna già le firme fatte nel
   registro, così sulla carta firma solo chi non l'ha fatto; la colonna per la firma resta.
5. Se la scuola usa solo il registro, il foglio diventa un elenco per la portineria senza colonna firma;
   se usa solo la carta, il registro non chiede la presa visione al docente.

Riguarda anche gli altri flussi con un foglio (uscite, permessi, circolari): stessa idea, schede a parte.

**Fatto il 8/11:** scelta della scuola `GET`/`POST /school/substitution-signature-settings` (presa visione e firma dell'ora: `register`, `paper`, `both`, all'inizio `both`) con il blocco «Firme delle supplenze» in `/segreteria/supplenze`; «firmato sul foglio» (`POST /substitutions/:id/paper-signature`, annullabile con motivo, tabella `substitution_paper_signatures`); `progress` di ogni supplenza in `/me/substitutions`, nelle supplenze della classe e nel cruscotto (avvisato, vista nel registro o sul foglio, firmata); il foglio stampato segna le firme già fatte e con il solo registro diventa l'elenco per la portineria; scansione del foglio del giorno allegata (`substitution_sheets`, allegati `substitution_sheet`). Migrazioni 0192 (schema) e 0193 (RLS e permessi). In `/segreteria/supplenze` la segreteria vede solo le supplenze del giorno, segna il foglio e allega la scansione; il cruscotto delle ore scoperte resta della presidenza.
