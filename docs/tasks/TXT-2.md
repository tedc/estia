# TXT-2 — I libri dello studente e della classe, con i collegamenti digitali

- Priorità: P1
- Area: Libri di testo
- Livello: media
- Chi: —
- File: `apps/api/src/textbooks/` (un endpoint per lo studente), `apps/web/src/app/(app)/famiglia/[sid]/` (una pagina `libri`), la classe del docente
- Esempio: `ClassBookListSchema` in `packages/contracts/src/textbooks.ts` e le pagine della famiglia
- Controllo: i test di `textbooks`, poi `pnpm check`
- Fatto quando: studente e famiglia vedono i libri della propria classe (obbligatori e consigliati,
  formato, prezzo, totale) con il collegamento alla versione digitale o alla piattaforma
  dell'editore; il docente vede i libri delle sue classi dal registro e li apre dalla lezione; lo
  studente può salvare per sé il codice di attivazione (visibile solo a lui e alla famiglia)

Fatto il 8/11: `GET students/:id/textbooks` e `POST …/:adoptionId/activation-code`
(`textbook_activation_codes`), `digital_url` sull'adozione (`POST textbook-adoptions/:id/digital-link`),
scelte della scuola in `/school/textbook-list-settings` (consigliati, codici); pagine
`famiglia/[sid]/libri` e `classi/[id]/libri`, aperta anche dall'ora di lezione; il formato (TXT-1) è nell'elenco. Migrazioni 0219-0220.
