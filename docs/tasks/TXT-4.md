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
