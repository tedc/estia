# Minisito pubblico

Il minisito informativo di Estia è in `site/`. È distinto dalla webapp: solo HTML, CSS e SVG,
nessun backend, database, account, analisi degli accessi o modulo da compilare. Non richiede
installazioni di pacchetti né una build e non cambia i livelli del monorepo.

## Pagine

| File                    | Contenuto                                                       |
|-------------------------|-----------------------------------------------------------------|
| `site/index.html`       | Introduzione, payoff, scelte del progetto e stato di sviluppo     |
| `site/progetto.html`    | Persone, inclusione, autonomia della scuola e carta/digitale      |
| `site/funzioni.html`    | Flussi per didattica, famiglie, organizzazione e segreteria       |
| `site/sviluppo.html`    | Architettura, licenza, contributi e stato delle integrazioni      |
| `site/domande.html`     | Risposte pratiche prima di valutare l'adozione                    |
| `site/assets/site.css` | Stile condiviso, navigazione responsive e stampa                 |
| `site/assets/estia.svg` | Marchio provvisorio: copia della soglia originale della tavola    |

Il payoff è **«La scuola, insieme.»**. La direzione usa Helvetica Neue con fallback Helvetica
e Arial e azzurro fiordaliso. Il segno non è definitivo: il minisito mantiene l'originale,
mentre le tre proposte si confrontano in `docs/design/estia.html`, non pubblicata dal workflow.
Non sostituire il simbolo dell'app o quello del sito sulla base di una variante non approvata.

## Anteprima e controlli

Aprire `site/index.html` direttamente nel browser: link e asset funzionano anche senza server.
Le pagine sono file reali, non una SPA. Non servono le API o il database per visitarle.

```sh
pnpm site:check
pnpm exec vitest run scripts/check-site.test.mjs
```

Il primo controllo è incluso in `pnpm check`. Verifica riferimenti locali, asset, ancore,
percorsi relativi, metadata, navigazione corrente e accesso al contenuto. Non sostituisce
un validatore HTML o le prove browser: dopo modifiche a impaginazione e navigazione controllare
desktop, telefono, tastiera e axe WCAG 2.1 A/AA.

## GitHub Pages

Il workflow `.github/workflows/pages.yml` verifica il sito e pubblica **soltanto `site/`**,
con le action ufficiali Pages. Non carica documentazione interna, dati di sviluppo, codice
applicativo o variabili d'ambiente. Nessun token personale o segreto aggiuntivo.

Per la prima pubblicazione, a cura dell'umano:

1. Creare o scegliere il repository GitHub e verificare che il suo piano e la sua visibilità
   consentano GitHub Pages. Il sito pubblicato va considerato pubblico.
2. In **Settings → Pages → Build and deployment**, selezionare **GitHub Actions**.
3. Dopo revisione e commit, autorizzare il push su `main`; il workflow parte quando cambiano
   sito, controllore o workflow. In alternativa avviarlo da **Actions → GitHub Pages → Run workflow**.
4. Leggere l'indirizzo effettivo nell'environment **github-pages**, senza inventare domini.
5. Provare navigazione, immagini e ancore su quell'indirizzo, anche da telefono.

Non è stato effettuato alcun push o deploy. Il remote non è configurato in questa copia:
owner, nome definitivo del repository e URL pubblico restano da indicare. Non aggiungere
un `CNAME`, canonical o URL social finché non sono stati decisi e verificati.

Con un repository di progetto, l'URL è normalmente `https://OWNER.github.io/REPO/`; con il
repository chiamato `OWNER.github.io`, è `https://OWNER.github.io/`. Tutti i link del sito sono
relativi alla pagina HTML: **non introdurre percorsi con `/` iniziale**,
che perderebbero il prefisso del repository. L'artefatto è già statico: non passa da Jekyll.

## Aggiornare i contenuti

Separare sempre funzioni presenti nel codice, verifiche operative e sviluppi futuri. Le fonti
sono `docs/api.md`, `docs/architecture.md`, `docs/auth.md`, `docs/gaps.md` e lo stato in
`memory/current-task.md`; roadmap e README possono essere meno aggiornati dei moduli.

- Non dichiarare qualificazione ACN, certificazione ISO 27001 o conformità assolute.
- SPID/CIE sono stati provati con un provider simulato: adesione e prova reale restano da fare.
- Gateway pagoPA e PEC simulati non sono collegamenti operativi; SIDI/NoiPA/PDND non collegate.
- Tracciare una firma su carta non equivale a fornire una firma digitale qualificata.
- Strumenti autonomi e assistente AI sono direzioni di lavoro, non servizi già disponibili.
- Nessun ambiente pubblico, prezzo, contatto o repository pubblico va inventato.

Quando cambia lo stato reale, aggiornare le pagine interessate e la data nel footer. Se si
aggiunge una pagina, aggiornare la navigazione in tutte le pagine mantenendo un solo
`aria-current="page"` e una descrizione specifica.
