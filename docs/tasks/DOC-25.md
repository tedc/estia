# DOC-25 — Uscite: piano annuale delle uscite

- Priorità: P1
- Area: Uscite e viaggi › Documenti
- Livello: media
- Chi: —
- File: le uscite di oggi in `packages/db/src/schema/trips.ts` (`field_trips`, `field_trip_classes`),
  `apps/api/src/trips/trips.service.ts`, la pagina `apps/web/src/app/(app)/uscite/page.tsx`, le delibere in
  `packages/db/src/schema/deliberations.ts` (`DELIBERATION_LINK_KINDS` in `packages/domain/src/vocabulary.ts`),
  le campagne di DOC-4
- Esempio: la richiesta di uscita dal modello (DOC-13)
- Controllo: e2e dell'API (campagna del piano, proposte dei consigli per classi parallele, delibera collegata,
  proposta ritirata con motivo) e della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: automatizzare le «pianificazioni uscite». Oggi i consigli mandano in autunno le
uscite dell'anno su un modulo e qualcuno le ricopia in un piano per il collegio e il consiglio d'istituto. Viene
da DOC-13 (divisa perché troppo grande): si fa dopo DOC-13 e DOC-4.

Fatto quando:

1. **Campagna del piano**: la segreteria apre una campagna (DOC-4) verso i coordinatori o i consigli, con la
   scadenza scelta dalla scuola.
2. **Proposte come uscite in bozza**: ogni proposta del piano è un'uscita di oggi ancora da approvare, non un
   secondo elenco; si vede per classi parallele, plesso e ordine di scuola, con lo stato. Una proposta si
   ritira con motivo, non si cancella.
3. **Il piano come documento**: l'elenco si genera dal modello (DOC-1, ambito «scuola» o «plesso»), si stampa
   (DOC-6) e si collega alla delibera del collegio o del consiglio d'istituto con un tipo nuovo in fondo a
   `DELIBERATION_LINK_KINDS` (DOC-5).
4. Chi delibera il piano e se il piano serve è una scelta della scuola (valore iniziale: nessun piano
   obbligatorio, le uscite si chiedono una per una come oggi).
