# Estia

Nome scelto dall'umano il 19 novembre 2026. **Identità visiva ancora in valutazione**.
Tavola attuale: `docs/design/estia.html` (studio 03, evoluzione azzurra e confronto dei segni).

## Stato delle proposte

La prima proposta terracotta/avorio è stata **rifiutata dall'umano per colori e tipografia**.
Il pittogramma è uno spunto quasi convincente, non un segno approvato. Non estendere la prima
palette o il serif della tavola ad altre schermate.

Lo studio 02 propone una sans (Helvetica Neue, con fallback Helvetica/Arial), blu ardesia
`#34495E`, bianco `#FFFFFF`, nebbia `#EDF2F5` e un piccolo accento salvia `#BCD1CB`.
Testi in inchiostro `#192630` e grigio `#566775`. Nessun nuovo font da scaricare, effetto neon,
sfumatura o richiamo tipografico antico. La salvia non si usa per testi chiari o stati.
Il pittogramma della prova è `docs/design/estia-mark.svg`, distinto dall'asset dell'app.

**Revisione dello studio 02.** L'umano conferma la direzione di colori e font, chiede un azzurro
meno neutro, un pittogramma più spinto e di valutare un payoff. Lo studio 03 mantiene Helvetica
Neue e sposta il colore principale a un fiordaliso `#496FA6`, con nebbia azzurra `#EDF2FA`.
Bianco, salvia e colori del testo invariati. Il simbolo principale della tavola diventa una «e»
aperta (`docs/design/estia-mark.svg`); l'alternativa figurativa conserva la soglia con persona,
con tratti più decisi (`docs/design/estia-mark-threshold.svg`). Confronto anche a 16, 24 e 32 px.
Nessun segno è ancora approvato.

**Esito dello studio 03.** La «e» è rifiutata perché richiama il simbolo dell'euro. L'umano
preferiva il pittogramma precedente, pur non essendone convinto del tutto. Il master di prova
`docs/design/estia-mark.svg` torna alla soglia originale; la tavola la confronta con la variante
più decisa, senza riproporre monogrammi. Font e colore non cambiano in questa revisione.
Segno ancora da rifinire; nessuna approvazione del payoff implicita in questo feedback.

**Revisione del 20/11.** L'umano preferisce il payoff precedente: ripristinato ovunque nella
tavola **«La scuola, insieme.»**, al posto di «La scuola è di tutti.». Il punto e il tratto
verticale dell'omino ricordano una «I» dentro la cupola. Non scartare l'originale: la tavola ora
lo affianca a `docs/design/estia-mark-person.svg`, variante con testa e spalle, senza asta
verticale. Stesso arco, colore e dimensioni per confrontare solo la figura interna. Nessuna
variante è ancora approvata; `docs/design/estia-mark-threshold.svg` conserva la precedente prova
con tratto più deciso, non mostrata nel confronto attuale.

Payoff solo in comunicazione e firme ampie: non nelle icone, nelle tabelle o al posto del nome
della scuola. «Il registro elettronico open source» resta il descrittore.

**Terza variante, 20/11.** Su richiesta dell'umano, aggiunta una proposta che abbandona la
cupola: tre persone di pari dimensione attorno a uno spazio comune
(`docs/design/estia-mark-community.svg`). La tavola mostra ora A originale, B testa e spalle,
C comunità, sia nel marchio sia alle dimensioni piccole. Nessuna sostituzione dell'originale.

Il minisito pubblico `site/index.html` usa per ora una copia del segno originale, dichiarato
provvisorio. Mantiene font, fiordaliso e payoff preferiti. La tavola di studio non fa parte
dell'artefatto GitHub Pages; guida e pubblicazione in `docs/site.md`.

**Solo anteprima:** login, shell e icone PWA contengono ancora il marchio terracotta della prima
applicazione. Non sono una conferma di approvazione. La nuova direzione non viene estesa al
prodotto prima della revisione dell'umano; Titillium e colori istituzionali restano invariati.

Le sezioni sotto documentano la **prima applicazione, non approvata**, per distinguere ciò che
è già nel codice dalla proposta attuale. Non sono le linee guida definitive.

## Idea

**La scuola, insieme.**

Estia prende il nome dalla dea greca del focolare domestico e civico: un centro attorno al quale
si raccoglie una comunità. Non un richiamo alla famiglia come unico modello di appartenenza,
ma alla scuola come spazio pubblico condiviso, in cui ciascuna persona trova posto.

Il marchio non rappresenta il Ministero e non implica approvazioni o certificazioni pubbliche.
Inclusione significa prima di tutto accessibilità, linguaggio comprensibile, rispetto delle
differenze e possibilità di partecipare anche con la carta: non basta un simbolo a garantirla.

## Due registri visivi

Il marchio è caldo, l'interfaccia è istituzionale. Non si ricolora il prodotto per farlo
assomigliare alla comunicazione.

| Contesto                         | Scelta                                                       |
|----------------------------------|--------------------------------------------------------------|
| Marchio, presentazioni, copertine | Terracotta, avorio, testi scuri; composizioni aperte           |
| Login e barra laterale           | Piccolo marchio terracotta; interfaccia invariata             |
| Icona installata e favicon       | Simbolo avorio su fondo terracotta                           |
| Azioni e navigazione             | Blu Italia e blu scuro esistenti                              |
| Voti, presenze, ritardi, errori   | Colori semantici esistenti, mai sostituiti dal terracotta      |
| Atti e stampe della scuola       | Prima l'identità della scuola; niente fondi decorativi estesi |

## Marchio

Il segno è una **soglia aperta con una persona al centro**: arco senza basamento, punto e
breve tratto verticale. Evoca accoglienza e spazio comune, senza raffigurare una casa privata,
un tempio o un sigillo. Non c'è una fiamma letterale: il calore è nel colore.

Il master è `apps/web/public/icon.svg`, con viewBox 64 × 64. Il componente
`apps/web/src/components/brand-mark.tsx` riusa lo stesso asset nel prodotto. I PNG installabili
si rigenerano con `node scripts/make-icons.mjs` da `apps/web`.

- Nome scritto **Estia**, iniziale maiuscola, senza accento; non ESTIA e non un acronimo.
- Nel prodotto: simbolo di 24 px, 34 px all'accesso; 16 px solo per la favicon.
- Area libera consigliata attorno al marchio isolato: almeno un quarto del lato del simbolo.
- Il nome deve accompagnare il simbolo nei contesti in cui il prodotto non è già riconoscibile.
- Su fondo scuro usare il riquadro originale o una versione monocromatica ad alto contrasto.
- Non deformare, ruotare, aggiungere ombre o sfumature; non inserire persone aggiuntive nel segno.
- Il marchio accanto al nome è decorativo per i lettori di schermo; isolato richiede il nome Estia.

## Colori

| Colore       | Valore    | Funzione                                                  |
|--------------|-----------|-----------------------------------------------------------|
| Terracotta   | `#9C493B` | Marchio e accenti editoriali, non errori o pulsanti dell'app |
| Avorio       | `#FBF7F0` | Fondo della comunicazione, segno negativo                  |
| Inchiostro   | `#292522` | Testi della comunicazione                                 |
| Pietra       | `#6B625C` | Testi secondari della comunicazione                        |
| Blu Italia   | `#0066CC` | Azioni del prodotto, invariato                             |
| Blu profondo | `#003366` | Gerarchia istituzionale del prodotto, invariata             |

Terracotta su avorio e avorio su terracotta superano 5:1; inchiostro e pietra su avorio
superano 4,5:1. Le coppie vanno comunque verificate nel contesto finale. Non usare il terracotta
per distinguere stati o come unico segnale: nell'app sarebbe troppo vicino al rosso degli errori.
La comunicazione usa fondi chiari e scuri esplicitamente progettati; il tema automatico
dell'app continua a usare i token di `apps/web/src/app/globals.css`.

## Tipografia

**Titillium Web** resta il carattere del prodotto e del nome: nessun nuovo font da scaricare.
Il marchio testuale usa il peso 600, senza spaziatura artificiale. Testi e controlli mantengono
pesi 400, 600 e 700 e le dimensioni attuali, senza sacrificare densità o leggibilità.

Nelle sole presentazioni, un serif di sistema (Georgia) può dare respiro a una breve frase
editoriale. Non si estende a tabelle, voti, moduli o menu. La tavola autonoma usa font di sistema
per aprirsi offline: è un riferimento di composizione, non un master tipografico del logotipo.

## Voce

Chiara, rispettosa, concreta. Si parla a chi deve fare qualcosa, non a un ruolo astratto.
Non si infantilizzano studenti o famiglie e non si promettono inclusione, sicurezza o conformità
assolute. L'AI assiste e propone: non è il soggetto del marchio.

| Preferire                                  | Evitare                              |
|--------------------------------------------|--------------------------------------|
| Accedi a Estia                             | Entra nel futuro della scuola        |
| La scuola, insieme.                        | La rivoluzione digitale definitiva   |
| Controlla l'indirizzo email e riprova.      | Credenziali utente non valide         |
| Il registro elettronico open source        | La piattaforma all-in-one intelligente |

Il payoff appartiene alla comunicazione, non va ripetuto su ogni schermata o atto. Nella barra
laterale il nome della scuola resta più utile di uno slogan.

## Perimetro

Questa prima applicazione copre README, nome nel catalogo publiccode, login, barra laterale,
metadata, manifest, icone e titolo di ripiego delle notifiche push. Il vocabolo funzionale
«registro» resta: registro di classe, registro di protocollo, registro elettronico.

`@registro/*`, nomi del database, cookie, chiavi di storage, URL e identità dell'app installata
non cambiano. I testi dell'autenticazione e delle notifiche prodotti dal backend richiedono
un allineamento successivo mirato (INF-3), non una sostituzione globale di «Registro».
Prima di un lancio pubblico restano da verificare disponibilità e possibili conflitti di nome,
marchio e dominio: questa identità non costituisce una verifica legale.
