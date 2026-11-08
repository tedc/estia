# Note di integrazione — PUB-1 (`publiccode.yml` e Developers Italia)

Ramo card/pub-1. Solo metadati e documenti: niente pubblicazione, niente database.

## Migrazione

**Nessuna.** La scheda non tocca schema, API né web: nessun SQL, nessuna policy RLS, nessun GRANT.

## Parametri della scuola

Nessuno: `publiccode.yml` descrive il progetto, non il comportamento di una scuola. Non ci sono
scelte di una scuola fissate nel codice.

## Cosa è entrato

- `publiccode.yml` completo: standard 0.4 con estensione italiana 1.0; descrizioni `it` ed `en`
  (breve, lunga, funzioni), `logo` (`apps/web/public/icon.svg`), `intendedAudience` (`education`,
  `it`), `developmentStatus: development` (prima era `concept`), categorie dalla lista chiusa
  (`school-management` non esiste nella lista: sostituita), `dependsOn.open` (PostgreSQL 18,
  Node.js 22), `it.countryExtensionVersion` e `it.piattaforme`.
- `scripts/check-publiccode.mjs` e `pnpm publiccode:check`, aggiunto in coda a `pnpm check`:
  controlli senza rete e senza dipendenze (chiavi obbligatorie, liste chiuse, lunghezze, file
  locali); i `TODO` sono avvisi.
- `docs/releasing.md`: sezione «Catalogo Developers Italia» (cosa contiene, quando aggiornarlo,
  controlli, pubblicazione). `docs/development.md`: riga del comando.
- `docs/tasks/PUB-1.md`: «Fatto il 8/11».

## Voce per `docs/decisions.md`

```md
## 2026-11-08 — `publiccode.yml` controllato in `pnpm check`, il validatore ufficiale prima di pubblicare

Il file per il catalogo Developers Italia segue lo standard 0.4 con l'estensione italiana 1.0.
`pnpm check` lo controlla senza rete con `scripts/check-publiccode.mjs` (chiavi obbligatorie,
liste chiuse di categorie e ambiti, lunghezze, file locali), senza dipendenze nuove: il
validatore ufficiale (publiccode-parser, Go, in Docker) verifica anche gli indirizzi, quindi
passa solo con il repository pubblico, e resta il controllo di riferimento prima della
pubblicazione (`docs/releasing.md`). I valori che servono all'umano (indirizzo del repository,
contatti) restano `TODO` e sono avvisi, non errori. Categorie scelte: `learning-management-system`,
`communications`, `document-management`, `data-collection` (la lista non ha una voce per i
registri scolastici); `it.piattaforme` dichiara SPID, CIE e pagoPA, non ANPR né app IO.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — PUB-1: `publiccode.yml` completo (0.4 + estensione it 1.0, descrizioni it/en, categorie valide, dipendenze, piattaforme) e `pnpm publiccode:check` in `pnpm check` (`scripts/check-publiccode.mjs`, senza rete); procedura in `docs/releasing.md`. Aperti: `TODO` di url e contatti, validatore ufficiale, iscrizione al catalogo (umano).
```

## `docs/gaps.md`

PUB-1 passa a «fatto in parte»: il file è pronto, ma la condizione «passa il validatore ufficiale
e il progetto è nel catalogo» richiede l'umano. Si può tenere la riga con livello `umano` e
nota «serve il repository pubblico».

## Lasciato aperto

- **Validatore ufficiale non eseguito**: lanciare `docker run -i italia/publiccode-parser-go
  /dev/stdin < publiccode.yml` (in questa sessione l'esecuzione dell'immagine esterna non era
  permessa). Fallirà sugli indirizzi `TODO` finché il repository non è pubblico.
- **CI**: un job con publiccode-parser-action (italia) è utile solo dopo che `url` è reale;
  aggiungerlo allora a `.github/workflows/ci.yml`.
- **Nome**: `name: Registro` segue la scheda INF-3; cambia con il nome definitivo.
- `softwareVersion`/`releaseDate` assenti: nessun rilascio ancora; si aggiungono insieme al primo.

## Da verificare

- **Titolare e codice IPA**: se il titolare del software è una PA (per esempio la scuola
  pilota), serve `it.riuso.codiceIPA` e l'onboarding della PA su developers.italia.it; se è una
  persona o un'azienda il progetto entra come open source senza `riuso`. Decide l'umano.
- **`maintenance.type`**: oggi `internal` con un contatto `TODO`; se la manutenzione è affidata a
  un fornitore diventa `contract` con `contractors`; se è della comunità, `community`.
- **`legal.mainCopyrightOwner`**: non indicato; da aggiungere quando il titolare è deciso.
- **`it.piattaforme`**: SPID, CIE e pagoPA sono `true` perché il codice le integra (pagoPA con
  driver finto, SPID/CIE senza adesione: AUTH-4, PAG-1). Se il catalogo deve indicare solo
  integrazioni in produzione, metterle a `false` fino all'adesione.
- **Categorie**: verificare sulla lista aggiornata dello standard
  (https://yml.publiccode.tools/categories-list.html) se esiste una voce più adatta ai
  registri scolastici; lo script ne ha una copia in `CATEGORIES`.
- **Versione dello standard**: 0.4 resta accettata; se il catalogo chiede 0.5 (`organisation`,
  `fundedBy`), aggiornare file e script insieme.
