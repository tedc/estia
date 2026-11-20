# DOC-13 — Uscite: richiesta completa, delibera e approvazione

- Priorità: P1
- Area: Uscite e viaggi › Documenti
- Livello: difficile
- Chi: —
- File: le uscite di oggi in `packages/db/src/schema/trips.ts` (`field_trips`, `field_trip_classes`,
  `trip_participants`, `trip_companions`), `apps/api/src/trips/trips.service.ts`, le regole `TRIPS` in
  `apps/api/src/school-settings/criteria.ts`, la pagina `apps/web/src/app/(app)/uscite/page.tsx`, le delibere in
  `packages/db/src/schema/deliberations.ts`, le ore dell'uscita in `apps/api/src/trips/trip-days.ts`
  (`tripHoursOfClasses`, `tripCompanionAbsences`)
- Esempio: la proposta di uscita con approvazione della presidenza e autorizzazioni delle famiglie (HYB-2)
- Controllo: e2e dell'API (richiesta con campi del modello, delibera collegata, approvazione in più passi) e
  della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: automatizzare «richieste di uscite, pianificazioni uscite». Le uscite ci sono già:
proposta, classi, partecipanti, accompagnatori, vigilanza, consensi delle famiglie, pagoPA. Manca la parte che le
scuole fanno con i moduli: la scheda della richiesta (il piano annuale è DOC-25). **Si allarga l'uscita di
oggi**, non si fa un secondo flusso. Le regole di FUP-6, CONF-6 e FUP-73 restano dove sono.

Fatto quando:

1. **La richiesta usa un modello** (DOC-1, ambito «uscita»): oltre ai campi di oggi, quelli della scuola (valore
   iniziale: obiettivi educativi, programma e orari, mezzo di trasporto, costo a studente, preventivi allegati).
   I dati dell'uscita (classi, date, accompagnatori) non si ricopiano: vengono dall'uscita.
2. **Carta**: la richiesta si stampa anche vuota e si consegna su carta come ogni modello (DOC-6).
3. **Delibera**: un tipo nuovo in fondo a `DELIBERATION_LINK_KINDS` per collegare l'uscita alla delibera
   del consiglio di classe, interclasse, intersezione (organi di ORD-16) o d'istituto (DOC-5).
4. **Approvazione in più passi**, se la scuola lo sceglie (valore iniziale: solo la presidenza, come oggi):
   per esempio funzione strumentale, poi presidenza.
5. **Ore perse e docenti da sostituire già nella richiesta**: il giorno dell'uscita il cruscotto delle supplenze
   conta già gli accompagnatori come assenti nelle ore dell'uscita (TRIP-3, `apps/api/src/trips/trip-days.ts`);
   qui le stesse ore si mostrano prima, quando si decide, con le stesse funzioni, senza un secondo conto.
6. **Regole della scuola** nuove in `TRIPS` se servono (tetto di viaggi per docente, rotazione), con valore
   iniziale «nessun limite». Le regole diverse per ordine di scuola (alunni per accompagnatore) sono in ORD-27.
