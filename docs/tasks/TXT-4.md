# TXT-4 — Pubblicazione delle adozioni ed esportazione per librerie ed editori

- Priorità: P2
- Area: Libri di testo
- Livello: media
- Chi: —
- File: `apps/api/src/textbooks/`, una pagina pubblica in `apps/web/src/app/scuole/[codice]/`
- Esempio: le pagine pubbliche dell'albo (`apps/web/src/app/scuole/[codice]/albo`)
- Controllo: i test di `textbooks`, poi `pnpm check`
- Fatto quando: gli elenchi dei libri adottati per classe sono pubblici sul sito della scuola senza
  accesso, e si esportano nel formato chiesto per la comunicazione delle adozioni (da verificare il
  tracciato in uso)

Fatto il 8/11: `GET /public/schools/:codice/textbooks` e la pagina `/scuole/[codice]/libri` con i
libri approvati per classe; `GET textbook-adoptions/export` (CSV); la scuola sceglie in Parametri
se pubblicare, prezzi, consigliati e separatore (`/school/textbook-publication-settings`).
**Da verificare**: il tracciato in uso per la comunicazione delle adozioni (AIE) rispetto alle
colonne del CSV.
