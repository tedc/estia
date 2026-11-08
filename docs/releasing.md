# Rilasci

> **Da definire** prima della prima scuola pilota.

- Versioni semantiche per l'API pubblica; changelog leggibile per le scuole.
- Webapp: rilascio continuo dopo la CI verde.
- App sugli store (quando ci saranno): versioni vecchie supportate per un periodo dichiarato,
  perché restano installate per mesi (`docs/rules/api-conventions.md`).

## Catalogo Developers Italia (`publiccode.yml`)

Il catalogo del software a riuso e open source della PA ([developers.italia.it](https://developers.italia.it))
legge `publiccode.yml` dalla radice del repository pubblico. Il file segue lo standard
[publiccode.yml](https://yml.publiccode.tools) versione 0.4 con l'estensione italiana 1.0.

**Cosa contiene.** Nome, descrizioni in italiano e inglese (breve fino a 150 caratteri, lunga
tra 150 e 10 000, funzioni fino a 100 caratteri l'una), categorie e ambito (`education`) presi
dalle liste chiuse dello standard, stato di sviluppo, licenza SPDX, manutenzione con i contatti,
dipendenze aperte (PostgreSQL, Node.js) e piattaforme abilitanti in `it.piattaforme`
(SPID, CIE, pagoPA sì; ANPR e app IO no, finché non ci sono).

**Quando aggiornarlo.** Quando cambia una di queste cose: una funzione grande entra o esce
(`features`), lo stato passa da `development` a `beta` (scuola pilota) e poi `stable`, si
collega una piattaforma nazionale (app IO, ANPR), esce una versione (`softwareVersion` e
`releaseDate`, insieme), cambiano i contatti. Il nome segue la scheda `docs/tasks/INF-3.md`.

**Controlli.**

1. `pnpm publiccode:check` (dentro `pnpm check`): controlli senza rete di
   `scripts/check-publiccode.mjs`: chiavi obbligatorie, valori delle liste, lunghezze, file
   locali come il logo. I valori ancora `TODO` sono avvisi, non errori.
2. Il validatore ufficiale, prima della pubblicazione e a ogni modifica del file:
   `docker run -i italia/publiccode-parser-go /dev/stdin < publiccode.yml`
   (oppure l'editor web [publiccode-editor](https://publiccode-editor.developers.italia.it)).
   Controlla anche che gli indirizzi rispondano, quindi passa solo dopo che il repository è
   pubblico all'indirizzo di `url`. In CI si può usare l'azione [publiccode-parser-action](https://github.com/italia/publiccode-parser-action).

**Pubblicazione (serve l'umano).**

1. Sostituire i `TODO`: `url` e gli indirizzi della documentazione con il repository pubblico,
   `maintenance.contacts` con nome ed email di chi mantiene il progetto; valutare
   `legal.mainCopyrightOwner`.
2. Far passare il validatore ufficiale.
3. Iscrivere il repository nel catalogo: il crawler di Developers Italia legge i repository
   delle organizzazioni registrate. Se il titolare è una PA, la PA si registra con il proprio
   codice IPA (onboarding su developers.italia.it) e il file aggiunge `it.riuso.codiceIPA`;
   se il titolare non è una PA il progetto entra come software open source, senza `riuso`.
4. Dopo qualche ora controllare la scheda nel catalogo e correggere ciò che il crawler segnala.
