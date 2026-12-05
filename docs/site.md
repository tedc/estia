# Minisito pubblico

Il minisito informativo di Estia è in `site/`. Jekyll genera le cinque pagine statiche da un
layout comune, include e front matter YAML. CSS, SVG e JavaScript progressivo restano locali:
nessun backend, database, account, analisi degli accessi o modulo da compilare. Ruby e Bundler
servono solo alla generazione; nessuna dipendenza applicativa o modifica ai livelli del monorepo.

## Pagine

| File                    | Contenuto                                                       |
|-------------------------|-----------------------------------------------------------------|
| `site/index.html`       | Introduzione, payoff, scelte del progetto e stato di sviluppo     |
| `site/progetto.html`    | Persone, inclusione, autonomia della scuola e carta/digitale      |
| `site/funzioni.html`    | Flussi per didattica, famiglie, organizzazione e segreteria       |
| `site/sviluppo.html`    | Architettura, licenza, contributi e stato delle integrazioni      |
| `site/domande.html`     | Risposte pratiche prima di valutare l'adozione                    |
| `site/assets/site.css` | Stile condiviso, navigazione responsive e stampa                 |
| `site/assets/site.js`  | Regia del movimento sulle cinque pagine e fallback della home    |
| `site/assets/estia.svg` | Marchio provvisorio: copia della soglia originale della tavola    |

La cornice HTML è in `site/_layouts/default.html`; header, footer e link di navigazione sono
in `site/_includes/`. Le voci del menu si modificano una sola volta in `site/_data/navigation.yml`.
Titolo, descrizione, classe del body e voce corrente sono nel front matter di ciascuna pagina.
Configurazione in `site/_config.yml`, dipendenze Ruby fissate in `site/Gemfile.lock`.
Non aggiungere tema o plugin per modificare il design: lo stile resta in `site/assets/site.css`.

Il payoff è **«La scuola, insieme.»**. La direzione usa Helvetica Neue con fallback Helvetica
e Arial e azzurro fiordaliso. Il segno non è definitivo: il minisito mantiene l'originale,
mentre le tre proposte si confrontano in `docs/design/estia.html`, non pubblicata dal workflow.
Non sostituire il simbolo dell'app o quello del sito sulla base di una variante non approvata.

## Direzione visiva

La prima presentazione editoriale e la successiva home scura sono state rifiutate come troppo
povere dall'umano. Il riferimento richiesto è la raccolta
[Awesome GitHub Pages Portfolios](https://guilyx.github.io/awesome-github-pages-portfolios/).
Sono stati esaminati visivamente Yorben, Diyor, 0-draft ed Erwin v5: riferimenti per presenza
del prodotto, composizione e interazioni pertinenti, non modelli da clonare o fonti di asset.

La nuova proposta racconta **una giornata da più punti di vista**. L'apertura è chiara, con
registro, telefono della famiglia e comunicazione della segreteria nella stessa composizione.
Le illustrazioni sono costruite in HTML/CSS con dati inventati: non screenshot del prodotto,
né una demo collegata all'API. Il selettore Docente/Famiglia/Segreteria cambia il pannello
illustrativo, non esegue operazioni scolastiche e non salva preferenze o dati nel browser.

L'aggiornamento dei contenuti alle integrazioni del 21/11 include strumenti separati, documenti
e giudizi quotidiani per ordine. In Funzioni, un piccolo schema con le classi `flow` esistenti
mostra **Relazione finale: modello della scuola → bozza e versioni → consegna con scadenza**,
nel registro o registrata da carta. Anche questa scena è illustrativa, senza operazioni reali.
La galleria della home mostra la Relazione finale dal modello, bozza e consegna; questa scena
è distinta dalla sequenza animata descritta sotto.

La home resta completa senza JavaScript: mostra tutte e tre le prospettive e nasconde solo i
controlli progressivi. Con JavaScript si mostrano i pulsanti e un pannello alla volta, con
stato premuto e annuncio accessibile. I frammenti diretti dei pannelli restano raggiungibili.
La stampa mostra tutte le prospettive e alla chiusura ripristina quella selezionata.

L'umano ha chiarito che il movimento deve appartenere **all'intero sito**, non alla sola hero:
la prima animazione d'ingresso, conclusa dopo 1,26 secondi, non era sufficiente. Ora lo script
è caricato sulle cinque pagine. Titoli, contenuti, diagrammi e footer entrano durante la lettura,
con ingressi sfalsati e maschere sui titoli; galleria e illustrazioni rispondono allo scorrimento
con uno spostamento massimo di 30 px. Navigazione e collegamenti hanno risposte a hover e focus.
Le transizioni native fra pagine durano 300 ms nei browser compatibili, su uno stesso origin
HTTP/HTTPS; dove non sono supportate la navigazione normale resta identica.

Nella home la scena racconta tre passaggi, da 2,6 secondi ciascuno: pubblicazione della
segreteria, avviso nel registro, presa visione della famiglia. Una busta si sposta fra le viste
e il passaggio attivo è indicato esplicitamente. La sequenza si ripete soltanto mentre la scena
è visibile e la scheda del browser è attiva. I pulsanti **«Pausa animazione»** e **«Ricomincia»**
controllano la dimostrazione; non producono comunicazioni vere. Il cambio di prospettiva
mantiene una transizione di 440 ms. Il tilt al mouse resta limitato a due gradi, assente su touch.

Il comando **«Ferma animazioni»**, presente nell'header di ogni pagina, ferma tutti i movimenti
della pagina: Web Animations, transizioni CSS, sequenza della scena e parallasse. Non scrive
preferenze nello storage. **«Attiva animazioni»** riabilita il movimento. Il movimento ridotto
di sistema esclude tutti gli effetti; una nota spiega perché la scena resta ferma. Cambio
preferenza e stampa annullano anche le animazioni già partite. Il focus da tastiera interrompe
l'ingresso dell'elemento raggiunto per renderlo subito visibile.

Nessun contenuto è nascosto permanentemente in attesa di JavaScript; senza script il sito resta
completo e i controlli progressivi non compaiono. Nessun WebGL, libreria animazioni o asset di
terzi. La revisione dei testi è rinviata dall'umano e non va confusa con l'approvazione grafica.

## Anteprima e controlli

Non aprire i sorgenti HTML direttamente: contengono front matter e includono il layout Jekyll.
Con Ruby 3.3 e Bundler, installare una volta le dipendenze:

```sh
bundle install --gemfile site/Gemfile
```

Poi dalla radice del repository:

```sh
pnpm site:build
pnpm site:check
pnpm exec vitest run scripts/check-site.test.mjs
pnpm site:browser
```

Su macOS con il solo Ruby di sistema si può usare Docker, senza installare Ruby nella macchina:

```sh
SITE_BUILD_DOCKER=1 pnpm site:build
SITE_BUILD_DOCKER=1 pnpm site:check
SITE_BUILD_DOCKER=1 pnpm site:browser
```

Questa modalità usa `ruby:3.3`, installa le gemme in `site/vendor/bundle/` (ignorata da Git)
e richiede la rete al primo avvio. La variabile vale anche per `pnpm check` e per i test.
L'output è `site/_site/`, ignorato da Git: si può aprire `site/_site/index.html` o servirlo
con un server statico. Non servono API o database. I controlli ricostruiscono il sito prima
di leggerlo, così non verificano un output obsoleto.

Il primo controllo è incluso in `pnpm check`. Verifica riferimenti locali, asset, ancore,
percorsi relativi, metadata, navigazione corrente e accesso al contenuto. Non sostituisce
un validatore HTML o le prove browser: dopo modifiche a impaginazione e navigazione controllare
desktop, telefono, tastiera e axe WCAG 2.1 A/AA.
Biome non interpreta front matter e Liquid: i sorgenti HTML Jekyll sono esclusi dal suo parser,
mentre CSS e JavaScript restano controllati. L'HTML generato viene verificato dai controlli del sito;
i test assicurano anche che non siano pubblicati layout, include, Gemfile o configurazione.

`pnpm site:browser` usa Playwright e axe già presenti nella webapp e richiede Chromium installato
per Playwright. Non è nel check globale, che non richiede un browser. Avvia un server temporaneo
su loopback sotto `/registro/` e lo chiude alla fine, senza API o dati scolastici. Registra le
chiamate reali alle animazioni e verifica che titoli, sezioni intermedie e footer si animino su
ogni pagina, non soltanto che i file esistano. Controlla anche progresso della lettura, pausa
globale, viaggio della busta, ruoli, movimento ridotto, stampa e fallback senza JavaScript.

Per le interazioni della home verificare anche:

1. Cambiare tutti i ruoli con mouse e con Tab, Invio e Spazio: un solo pannello visibile e
   un solo pulsante premuto, nessuna chiamata all'API o scrittura nello storage.
2. Aprire il frammento `#vista-famiglia`, disabilitare JavaScript e ricaricare: il primo caso
   seleziona la prospettiva, il secondo conserva tutti i pannelli e nasconde i controlli.
3. Provare le preferenze di movimento ridotto: niente animazioni. Su touch non deve esserci tilt
   al puntatore, mentre la sequenza illustrativa e gli ingressi seguono le preferenze di movimento.
4. Aprire e chiudere l'anteprima di stampa: tutti i pannelli stampabili, poi selezione ripristinata.
5. Scorrere tutte le pagine fino al footer e usare «Ferma animazioni»: nessun effetto deve restare
   in corso; link, lettura e cambio di ruolo devono continuare a funzionare.

Verifica ripetuta il 22/11 sull'output Jekyll: 26 scenari browser, cinque pagine a 1440/390 px e controlli aggiuntivi a
320/1024 px, tastiera e navigazione sotto un prefisso di repository; cambio ruolo, fallback,
stampa e movimento verificati. Axe non rileva violazioni,
ma lascia controlli di contrasto incompleti su frecce decorative e illustrazioni sovrapposte.
Le coppie di colore effettive sono state misurate separatamente: minimo 4,54:1 per i testi
piccoli esaminati. Non disabilitare il controllo né considerare automaticamente innocui nuovi
risultati incompleti: il test non sostituisce la verifica delle superfici realmente visibili.

## GitHub Pages

Il workflow `.github/workflows/pages.yml` prepara Ruby 3.3 e Bundler, genera e verifica il sito
e pubblica **soltanto `site/_site/`**, con le action ufficiali Pages. Non carica sorgenti Jekyll,
documentazione interna, dati di sviluppo, codice
applicativo o variabili d'ambiente. Nessun token personale o segreto aggiuntivo.

Per la prima pubblicazione, a cura dell'umano:

1. Creare o scegliere il repository GitHub e verificare che il suo piano e la sua visibilità
   consentano GitHub Pages. Il sito pubblicato va considerato pubblico.
2. In **Settings → Pages → Build and deployment**, selezionare **GitHub Actions**.
3. Dopo revisione e commit, autorizzare il push su `main`; il workflow parte quando cambiano
   sito, controllore o workflow. In alternativa avviarlo da **Actions → GitHub Pages → Run workflow**.
4. Leggere l'indirizzo effettivo nell'environment **github-pages**, senza inventare domini.
5. Provare navigazione, immagini e ancore su quell'indirizzo, anche da telefono.

Questa migrazione non effettua push o deploy. Il repository configurato è [tedc/estia](https://github.com/tedc/estia);
l'URL effettivo di Pages va verificato dopo l'abilitazione e la pubblicazione. Non aggiungere
un `CNAME`, canonical o URL social finché non sono stati decisi e verificati.

Con un repository di progetto, l'URL è normalmente `https://OWNER.github.io/REPO/`; con il
repository chiamato `OWNER.github.io`, è `https://OWNER.github.io/`. Tutti i link del sito sono
relativi alla pagina HTML: **non introdurre percorsi con `/` iniziale**,
che perderebbero il prefisso del repository. Jekyll interviene solo durante la generazione:
l'artefatto pubblicato è HTML statico e non richiede Ruby sul server.

## Aggiornare i contenuti

Separare sempre funzioni presenti nel codice, verifiche operative e sviluppi futuri. Le fonti
sono `docs/api.md`, `docs/architecture.md`, `docs/auth.md`, `docs/gaps.md` e lo stato in
`memory/current-task.md`; roadmap e README possono essere meno aggiornati dei moduli.

- Non dichiarare qualificazione ACN, certificazione ISO 27001 o conformità assolute.
- SPID/CIE sono stati provati con un provider simulato: adesione e prova reale restano da fare.
- Gateway pagoPA e PEC simulati non sono collegamenti operativi; SIDI/NoiPA/PDND non collegate.
- Tracciare una firma su carta non equivale a fornire una firma digitale qualificata.
- Verifica, Supplenze e Orario separati sono implementati in sviluppo, non servizi pubblici.
  La pagina Strumenti gestisce accessi e revoca; le proposte di voto richiedono conferma docente.
- Documenti dai modelli della scuola, versioni e consegne con scadenza nel registro o da carta
  sono implementati in sviluppo, non un servizio di compilazione offerto dal minisito.
- I giudizi quotidiani per ordine non hanno media numerica: non dichiarare completo il supporto
  a tutti gli ordini di scuola.
- L'assistente AI resta una direzione di lavoro, non un servizio già disponibile.
- Nessun ambiente pubblico, prezzo, contatto o repository pubblico va inventato.

Quando cambia lo stato reale, aggiornare le pagine interessate e la data nel footer. Se si
aggiunge una pagina, aggiornare `site/_data/navigation.yml` mantenendo un solo
`aria-current="page"` e una descrizione specifica.
