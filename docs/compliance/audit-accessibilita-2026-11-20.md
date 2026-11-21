# Audit di accessibilità — 20 novembre 2026

Verifica della webapp (`apps/web`), dei documenti prodotti dall'API (PDF, email) e degli obblighi AgID,
rispetto a WCAG 2.1 livello AA (il minimo di legge, tramite EN 301 549) e alle novità di WCAG 2.2.

**Esito in breve: oggi il registro non è conforme a WCAG 2.1 AA.** Nessun difetto bloccante (critico),
ma 14 gravi, 24 moderati e 17 lievi. 23 criteri su 50 hanno almeno un difetto. Le correzioni sono
raccolte in 19 schede, da `A11Y-1` ad `A11Y-19`. La conformità piena si può dichiarare solo dopo
quelle schede e dopo la prova con le persone (`A11Y-19`).

**Aggiornamento del 21/11.** Chiuse A11Y-1..16 e A11Y-18 (integrazione del ramo `integrate-security`):
i difetti G14, M22 e L15 dei PDF sono corretti da A11Y-15 (PDF/UA-1, Noto Sans incorporato, titolo e
lingua). Restano A11Y-17, A11Y-19 e le schede nuove A11Y-20 (testo di certificati e decreti come
pagina), A11Y-21 (strumenti) e A11Y-22 (errori sul campo negli altri moduli).

## 1. Ambito e metodo

Cosa è stato esaminato:

- **Le schermate della webapp.** 94 file `page.tsx` in `apps/web/src/app`. Sono 68 percorsi statici
  più quelli dinamici (`/classi/:id/*`, `/famiglia/:sid/*`, `/studenti/:id`, `/segreteria/studenti/:id`,
  `/segreteria/personale/:id`, `/comunicazioni/:id`, `/organi/sedute/:id`). Più le pagine pubbliche
  `/scuole/[codice]/{albo,libri,mad,mad/conferma,trasparenza}`, `/accedi`, `/scegli-password` e una
  pagina inesistente.
- **I componenti condivisi** in `apps/web/src/components` e tutto `apps/web/src/app/globals.css`.
- **I documenti non web.** I generatori PDF dell'API (pagella, avviso e ricevuta pagoPA, certificati di
  servizio, decreti), le email (`apps/api/src/worker/smtp.ts`), le notifiche push, i fogli di stampa.
- **Gli obblighi AgID**: dichiarazione di accessibilità, meccanismo di feedback.
- **Il sito statico** `site/` (5 pagine).

Ruoli provati, con la scuola demo inventata (`apps/web/e2e/demo-school.ts`, che la scrive in `.demo-school.json`):

| Ruolo                                  | Chiaro, 1360 px | Scuro    | 320 px   |
|----------------------------------------|-----------------|----------|----------|
| Docente e coordinatore di classe       | sì              | sì       | sì       |
| Docente semplice                       | sì              | no       | no       |
| Segreteria                             | sì              | parziale | sì       |
| Dirigente                              | sì              | no       | no       |
| Genitore (accesso SPID)                | sì              | sì       | sì       |
| Studente (accesso SPID)                | sì              | no       | no       |
| Anonimo (pagine pubbliche e accesso)   | sì              | no       | no       |

Strumenti e prove:

- **axe-core** con Playwright (Chromium senza interfaccia), regole `wcag2a`, `wcag2aa`, `wcag21a`,
  `wcag21aa`, `wcag22aa` e `best-practice`. Da 73 a 89 pagine per ruolo. In ogni pagina si aprono fino
  a 6 finestre, liste e calendari, si invia il modulo vuoto e si ripete axe. Circa 1.100 esecuzioni.
- **Solo tastiera** sui flussi veri: firmare un'ora, fare l'appello, mettere un voto, scrivere una
  nota, giustificare un'assenza, prenotare un colloquio, creare una classe, assegnare una supplenza.
- **Ridistribuzione** a 320 px e a 680 px (zoom 200%), spaziatura del testo forzata, dimensione dei
  bersagli, focus coperto dalle barre fisse.
- **Contrasto calcolato** su tutte le coppie di colori del tema chiaro e scuro, anche per bordi e
  indicatori di focus (axe non li controlla).
- **Lettura del codice** di ogni componente condiviso e delle schermate di docenti, famiglie e
  segreteria. Ogni difetto è stato ricontrollato sul codice da un secondo passaggio. I falsi positivi
  sono stati scartati.

Non c'è stata prova con lettori di schermo veri né con persone con disabilità. Vedi il § 8.

## 2. Esito per principio (WCAG 2.1, 50 criteri A e AA)

Riepilogo: 19 conformi, 23 non conformi, 7 non applicabili, 1 non verificato.

### 2.1 Percepibile

| Criterio                                    | Livello | Esito            | Note                                               |
|---------------------------------------------|---------|------------------|----------------------------------------------------|
| 1.1.1 Contenuti non testuali                | A       | non conforme     | Striscia dei 30 giorni: il testo omette i ritardi  |
| 1.2.1 Solo audio e solo video (registrati)  | A       | non applicabile  | Nessun contenuto audio o video                     |
| 1.2.2 Sottotitoli (registrati)              | A       | non applicabile  | Come sopra                                         |
| 1.2.3 Audiodescrizione o alternativa        | A       | non applicabile  | Come sopra                                         |
| 1.2.4 Sottotitoli (in tempo reale)          | AA      | non applicabile  | Come sopra                                         |
| 1.2.5 Audiodescrizione (registrata)         | AA      | non applicabile  | Come sopra                                         |
| 1.3.1 Informazioni e correlazioni           | A       | non conforme     | Voti nel solo `title`, agenda, stati vuoti senza h1 |
| 1.3.2 Sequenza significativa                | A       | non conforme     | Agenda settimanale: eventi staccati dal giorno     |
| 1.3.3 Caratteristiche sensoriali            | A       | conforme         | Nessuna istruzione solo per forma o posizione      |
| 1.3.4 Orientamento                          | AA      | conforme         | Nessun blocco dell'orientamento                    |
| 1.3.5 Identificare lo scopo degli input     | AA      | non conforme     | Modulo MAD: data di nascita senza autocompletamento |
| 1.4.1 Uso del colore                        | A       | non conforme     | Limite assenze, striscia appello, colonna di oggi  |
| 1.4.2 Controllo dell'audio                  | A       | non applicabile  | Nessun audio                                       |
| 1.4.3 Contrasto (minimo)                    | AA      | conforme         | Tutte le coppie di testo ≥ 4,5:1, chiaro e scuro   |
| 1.4.4 Ridimensionamento del testo           | AA      | non verificato   | Zoom pagina ok; solo testo al 200% non provato     |
| 1.4.5 Immagini di testo                     | AA      | conforme         | Nessuna immagine di testo                          |
| 1.4.10 Ridistribuzione (reflow)             | AA      | non conforme     | Scorrimento orizzontale a 320 px su molte pagine   |
| 1.4.11 Contrasto non testuale               | AA      | non conforme     | Bordi dei campi 1,4:1, caselle e focus sotto 3:1   |
| 1.4.12 Spaziatura del testo                 | AA      | conforme         | Nessun testo tagliato con la spaziatura forzata    |
| 1.4.13 Contenuto con hover o focus          | AA      | conforme         | Popover di React Aria chiudibili con Esc           |

### 2.2 Utilizzabile

| Criterio                                    | Livello | Esito            | Note                                               |
|---------------------------------------------|---------|------------------|----------------------------------------------------|
| 2.1.1 Tastiera                              | A       | non conforme     | Dettagli dei voti solo al passaggio del mouse; frecce nello scrutinio |
| 2.1.2 Nessun impedimento all'uso della tastiera | A   | conforme         | Nessuna trappola                                   |
| 2.1.4 Tasti di scelta rapida                | A       | conforme         | P/A/E/U valgono solo sulla riga a fuoco            |
| 2.2.1 Regolazione dei tempi                 | A       | non conforme     | I messaggi spariscono dopo 2,6 s o 7 s             |
| 2.2.2 Pausa, stop, nascondi                 | A       | conforme         | Nessun contenuto in movimento                      |
| 2.3.1 Tre lampeggiamenti                    | A       | conforme         | Nessun lampeggiamento                              |
| 2.4.1 Salto di blocchi                      | A       | conforme         | Collegamento «Vai al contenuto» funzionante        |
| 2.4.2 Titolazione della pagina              | A       | non conforme     | Tutte le pagine hanno lo stesso titolo             |
| 2.4.3 Ordine del focus                      | A       | non conforme     | Menu nascosto nel Tab, finestre, focus perso       |
| 2.4.4 Scopo del collegamento (nel contesto) | A       | conforme         | Collegamenti chiari nel loro contesto              |
| 2.4.5 Più modalità                          | AA      | conforme         | Menu e ricerca «Cerca o fai…»                      |
| 2.4.6 Intestazioni ed etichette             | AA      | non conforme     | Righe PEI uguali, «Media dell'anno» sbagliata      |
| 2.4.7 Focus visibile                        | AA      | non conforme     | Campi di testo, caselle, opzioni, caricamento file |
| 2.5.1 Movimenti del puntatore               | A       | conforme         | Nessun trascinamento né gesto                      |
| 2.5.2 Cancellazione delle azioni del puntatore | A    | conforme         | Pulsanti nativi e di React Aria                    |
| 2.5.3 Etichetta nel nome                    | A       | non conforme     | Colloqui, pagelle, albo pubblico                   |
| 2.5.4 Azionamento da movimento              | A       | non applicabile  | Nessuna funzione legata al movimento               |

### 2.3 Comprensibile

| Criterio                                    | Livello | Esito            | Note                                               |
|---------------------------------------------|---------|------------------|----------------------------------------------------|
| 3.1.1 Lingua della pagina                   | A       | non conforme     | Solo le pagine 404 ed errore: inglese in `lang="it"` |
| 3.1.2 Lingua di parti                       | AA      | conforme         | Nessuna parte in altra lingua nelle pagine proprie |
| 3.2.1 Al focus                              | A       | non conforme     | L'appello cambia ora quando il focus attraversa la tabella |
| 3.2.2 All'input                             | A       | conforme         | Nessun cambio di contesto alla scelta              |
| 3.2.3 Navigazione coerente                  | AA      | conforme         | Menu nello stesso ordine ovunque                   |
| 3.2.4 Identificazione coerente              | AA      | non conforme     | «Voti» e «Andamento», «Comunicazioni» e «Avvisi»   |
| 3.3.1 Identificazione di errori             | A       | non conforme     | Scrutinio ignora i voti non validi; errori solo nel messaggio |
| 3.3.2 Etichette o istruzioni                | A       | non conforme     | Campi obbligatori non segnati; importi senza formato |
| 3.3.3 Suggerimenti per gli errori           | AA      | non conforme     | Nessun suggerimento sul campo                      |
| 3.3.4 Prevenzione degli errori (legali, finanziari) | AA | non conforme  | Verbale, convocazioni, avvisi pagoPA in un clic    |

### 2.4 Robusto

| Criterio                                    | Livello | Esito            | Note                                               |
|---------------------------------------------|---------|------------------|----------------------------------------------------|
| 4.1.1 Analisi sintattica                    | A       | conforme         | Superato da HTML5 (tolto in WCAG 2.2)              |
| 4.1.2 Nome, ruolo, valore                   | A       | non conforme     | Lucchetto dell'orario; periodo e versione senza stato |
| 4.1.3 Messaggi di stato                     | AA      | non conforme     | Conteggi, anteprima di importazione, ricerca comandi |

## 3. Difetti confermati

Gravità: **critico** blocca del tutto un compito; **grave** lo rende molto difficile o viola un obbligo
di legge; **moderato** lo rende faticoso; **lieve** è una rifinitura o una buona pratica. Nessun
difetto critico. Ogni riga rimanda alla scheda che lo corregge.

### 3.1 Gravi (14)

| N.  | Difetto                                                         | Criterio            | Dove                                                     | Scheda |
|-----|-----------------------------------------------------------------|---------------------|----------------------------------------------------------|--------|
| G1  | Il menu chiuso sul telefono resta nel Tab, fuori schermo        | 2.4.3, 2.4.7        | `components/shell.tsx:209`, `globals.css:284-295`        | A11Y-1 |
| G2  | Tutte le pagine hanno lo stesso titolo                          | 2.4.2               | `app/layout.tsx:16-20`                                   | A11Y-2 |
| G3  | A 320 px molte pagine scorrono in orizzontale                   | 1.4.10              | `globals.css:589-597`, `fields.tsx:104-107`              | A11Y-4 |
| G4  | I campi di testo `.field` non mostrano il focus                 | 2.4.7               | `globals.css:605` contro `:631`                          | A11Y-3 |
| G5  | L'opzione a fuoco nelle liste ha contrasto 1,17:1               | 2.4.7, 1.4.11       | `globals.css:755-769`                                    | A11Y-3 |
| G6  | Casella di spunta: focus 1,3:1, bordo 1,9:1                     | 2.4.7, 1.4.11       | `globals.css:915-935`                                    | A11Y-3 |
| G7  | Il pulsante di caricamento file non mostra il focus             | 2.4.7               | `components/collegial-signatures.tsx:335-346`            | A11Y-3 |
| G8  | Finestra modale: il focus resta fuori se il primo campo è una data o una scelta | 2.4.3, 2.1.1 | `components/ui.tsx:213-229`                 | A11Y-5 |
| G9  | L'appello cambia ora quando il focus passa nella tabella delle ore | 3.2.1, 2.4.3     | `components/register/hours-table.tsx:208`                | A11Y-6 |
| G10 | Data, tipo e commento dei voti solo nell'attributo `title`      | 1.3.1, 2.1.1        | `components/ui.tsx:163`, `student-grades.tsx:45-52`      | A11Y-11 |
| G11 | Agenda settimanale: gli eventi non sono legati al loro giorno   | 1.3.1, 1.3.2        | `components/agenda-week.tsx:44-84`                       | A11Y-11 |
| G12 | Scrutinio: i voti non validi sono ignorati in silenzio          | 3.3.1, 3.3.3, 2.1.1 | `classi/[id]/scrutinio/page.tsx:219-240, 352-437`        | A11Y-9 |
| G13 | Nessuna dichiarazione di accessibilità né meccanismo di feedback | L. 4/2004, AgID    | shell, `/accedi`, `/scuole/[codice]/*`                   | A11Y-16 |
| G14 | I PDF prodotti non sono taggati                                 | EN 301 549 10.1.3.1, 10.1.3.2 | `apps/api/src/*/…-pdf.ts`                      | A11Y-15 |

Dettagli dei gravi:

- **G1.** Sotto 860 px (anche con lo zoom al 200% su un portatile) il menu chiuso è solo spostato con
  `transform`. Niente `inert` né `visibility:hidden`. Da 20 a 57 fermate invisibili prima del
  contenuto, secondo il ruolo. All'apertura il focus non entra, Esc non chiude.
  Correzione: `inert` quando è chiuso, focus sul primo link all'apertura, Esc chiude e riporta il focus.
- **G2.** C'è solo il titolo «Estia | Registro elettronico». L'annunciatore di Next legge
  `document.title`, quindi il cambio di pagina non viene annunciato. Correzione: un titolo per pagina
  dall'h1 e dal contesto.
- **G3.** `.f-field` è una griglia senza `grid-template-columns`: il testo `nowrap` della scelta allarga
  la colonna. `scrollWidth` 526 px su `/segreteria/parametri`, 430 su `/segreteria/supplenze`,
  350 su `/classi/:id`. Correzione: `minmax(0, 1fr)`, solo l'etichetta nella scelta, tabelle in `<Scroll>`.
- **G4.** Specificità CSS: la regola di base (0,4,1) batte quella del focus (0,2,1). Riprovato:
  l'email su `/accedi` a fuoco ha `outline: none` e il bordo di riposo.
- **G5, G6, G7.** Indicatori di focus sotto 3:1 o invisibili, perché l'elemento a fuoco vero è nascosto.
- **G8.** Riprovato su `/segreteria/protocollo` › «Registro giornaliero»: il selettore trova un input
  nascosto di React Aria, il focus non entra e il Tab resta sulla pagina dietro.
- **G9.** `onFocusCapture` su ogni riga: andando col Tab verso l'appello si seleziona l'ultima ora. Il
  docente che usa solo la tastiera segna le assenze sull'ora sbagliata.
- **G10, G11.** Chi usa tastiera, tocco o lettore di schermo non trova la data del compito o il
  commento del docente.
- **G12.** «11», «sei», «6,5» non fanno niente su Invio o uscita dal campo. Il testo resta e sembra
  salvato. Le frecce sinistra e destra cambiano cella invece di muovere il cursore. È un atto legale.
- **G13.** Obbligo di legge per la PA (vedi § 6).
- **G14.** Vedi § 5.

### 3.2 Moderati (24)

| N.  | Difetto                                                          | Criterio              | Scheda  |
|-----|------------------------------------------------------------------|-----------------------|---------|
| M1  | Bordi di campi e celle dei voti 1,4:1                            | 1.4.11                | A11Y-3  |
| M2  | Anello di focus dei giorni del calendario 2,06:1 (`outline:none`) | 1.4.11, 2.4.7        | A11Y-3  |
| M3  | Ricerca comandi: il Tab esce, «nessun risultato» non annunciato, opzione attiva debole | 2.4.3, 4.1.3, 2.4.7 | A11Y-5 |
| M4  | I messaggi spariscono dopo 2,6 s o 7 s, senza pausa né chiusura  | 2.2.1                 | A11Y-8  |
| M5  | Errori dell'API solo nel messaggio, non legati al campo          | 3.3.1, 3.3.3          | A11Y-8  |
| M6  | Campi obbligatori non segnati                                    | 3.3.2                 | A11Y-8  |
| M7  | Focus perso dopo le azioni principali (Esc nell'appello, Giustifica, Prenota, Assegna, Oggi, delibere, PEI) | 2.4.3 | A11Y-7 |
| M8  | Focus coperto dalla barra in alto e dalla barra delle schede     | 2.4.11 (WCAG 2.2)     | A11Y-1  |
| M9  | Pulsanti dei colloqui e delle pagelle: il nome non contiene il testo visibile | 2.5.3    | A11Y-13 |
| M10 | Stati vuoti, di errore e senza permesso senza h1                 | 1.3.1                 | A11Y-2  |
| M11 | Pagine 404 ed errore predefinite di Next, in inglese             | 3.1.1                 | A11Y-2  |
| M12 | Limite delle assenze («a rischio», «superato») solo col colore   | 1.4.1                 | A11Y-12 |
| M13 | Striscia dei 30 giorni, «Presente» premuto, scelta a segmenti nel tema scuro | 1.4.1, 1.4.11, 1.1.1 | A11Y-12 |
| M14 | Atti irreversibili in un clic: approva verbale, Convoca, Chiudi da oggi, Ritira | 3.3.4  | A11Y-10 |
| M15 | Avvisi pagoPA: doppio clic crea doppioni, nessun riepilogo per la classe | 3.3.4         | A11Y-10 |
| M16 | Importi nei pagamenti: «1.234,50» non letto, nessun aiuto sul formato | 3.3.1, 3.3.2, 3.3.3 | A11Y-10 |
| M17 | Conteggi della ricerca e anteprima di importazione non annunciati | 4.1.3                | A11Y-14 |
| M18 | Tabellone chiuso: media e voto distinti solo a vista             | 1.3.1                 | A11Y-9  |
| M19 | Righe delle misure PEI/PDP con nomi tutti uguali                 | 2.4.6, 1.3.1          | A11Y-13 |
| M20 | Modulo MAD: data di nascita senza `bday`, invio disabilitato senza motivo | 1.3.5, 3.3.2 | A11Y-14 |
| M21 | Stampa con il tema scuro: testo chiaro su carta bianca           | 1.4.3 sulla stampa    | A11Y-18 |
| M22 | Nei PDF i caratteri fuori WinAnsi diventano «?» (nomi sbagliati) | EN 301 549 10.1.3.1   | A11Y-15 |
| M23 | Il controllo automatico scarta i difetti moderati e lievi e non usa WCAG 2.2 | copertura | A11Y-17 |
| M24 | Percorsi mai controllati con `expectAccessible`                  | copertura             | A11Y-17 |

### 3.3 Lievi (17)

| N.  | Difetto                                                          | Criterio              | Scheda  |
|-----|------------------------------------------------------------------|-----------------------|---------|
| L1  | Segmenti di data e ora sotto 24×24 px                            | 2.5.8 (WCAG 2.2)      | A11Y-3  |
| L2  | Due `<aside>` senza nome, barra in alto fuori dai landmark       | buona pratica         | A11Y-1  |
| L3  | Riordino dei criteri delle supplenze non annunciato              | 4.1.3                 | A11Y-14 |
| L4  | Contenitore di scorrimento senza ruolo né nome; liste che scorrono in verticale non raggiungibili da tastiera in Safari | buona pratica, 2.1.1 | A11Y-13 |
| L5  | Stessa voce con nomi diversi nel menu e nella barra delle schede | 3.2.4                 | A11Y-13 |
| L6  | Colonna «Media dell'anno» anche con un periodo scelto            | 2.4.6                 | A11Y-13 |
| L7  | Numero nel menu senza contesto («Oggi 3»)                        | 1.3.1, 1.4.1          | A11Y-12 |
| L8  | Voti come «7-» letti senza il meno                               | buona pratica         | A11Y-11 |
| L9  | Albo pubblico: «Scarica (12 kB)» non è nel nome                  | 2.5.3                 | A11Y-13 |
| L10 | Lucchetto dell'orario: `aria-pressed` e nome che cambia          | 4.1.2                 | A11Y-13 |
| L11 | Periodo dello scrutinio e versione del piano senza stato         | 1.3.1, 4.1.2          | A11Y-13 |
| L12 | Celle dell'orario per la segreteria: l'azione non è nel nome     | 2.4.6                 | A11Y-13 |
| L13 | Pulsanti ripetuti che non nominano l'oggetto                     | buona pratica         | A11Y-13 |
| L14 | Colonna di oggi nell'orario solo col colore                      | 1.4.1                 | A11Y-12 |
| L15 | I PDF non chiedono di mostrare il titolo del documento           | EN 301 549 10.2.4.2   | A11Y-15 |
| L16 | `docs/compliance/agid-accessibilita.md` non aggiornato           | documentazione        | A11Y-16 |
| L17 | Le email non dichiarano la lingua                                | EN 301 549 10.3.1     | A11Y-18 |

### 3.4 Fuori da questo audit

- **Credenziali nell'indirizzo.** Prima che React sia pronto, i moduli di `/accedi`, `/scegli-password`
  e del modulo MAD si inviano con GET, perché non hanno `method`. Si è visto
  `/accedi?email=…&password=…`. Non è un criterio WCAG, è un difetto di sicurezza: passa all'audit di
  sicurezza.
- **Falsi positivi scartati.** Il contenitore che scorre dentro un `fieldset` disabilitato
  (`staff-absences-block.tsx`) resta raggiungibile col Tab. Pulsanti con lo stesso nome nel loro
  contesto non violano 2.4.6. Le briciole di pane senza `nav` e le abbreviazioni sono AAA.
- **Dati scritti nella scuola demo** durante le prove, solo nel database di sviluppo (porta 5433) e con
  dati inventati: due variazioni di carriera, un'ora firmata, assenze, una giustificazione, un
  colloquio, la classe «3ª Z», una supplenza. Si annullano dalla webapp, se servono.

## 4. Novità di WCAG 2.2

Non sono ancora obbligo di legge: EN 301 549 v3.2.1 richiama WCAG 2.1. Conviene già rispettarle.

| Criterio                                    | Livello | Esito            | Note                                                 |
|---------------------------------------------|---------|------------------|------------------------------------------------------|
| 2.4.11 Focus non oscurato (minimo)          | AA      | non conforme     | Barra in alto e barra delle schede coprono il focus (M8) |
| 2.5.7 Movimenti di trascinamento            | AA      | conforme         | Nessun trascinamento: l'orario si sposta con i clic  |
| 2.5.8 Dimensione del bersaglio (minimo)     | AA      | non conforme     | Segmenti di data e ora (L1)                          |
| 3.2.6 Aiuto coerente                        | A       | non applicabile  | Oggi non c'è aiuto; lo diventa con `A11Y-16`         |
| 3.3.7 Inserimento ridondante                | A       | non verificato   | Da controllare nei moduli a più passi                |
| 3.3.8 Autenticazione accessibile (minimo)   | AA      | conforme         | Incolla e gestori di password; SPID e CIE            |

4.1.1 non esiste più in WCAG 2.2.

## 5. Documenti non web

- **PDF (G14, M22, L15).** Pagella, avviso e ricevuta pagoPA, certificati, decreti: tutti con `pdf-lib`,
  che non scrive l'albero dei tag. Niente titoli, tabelle né ordine di lettura. Nell'avviso pagoPA le
  due colonne si leggono mescolate: dati della scuola e del genitore alternati. Il QR code non ha
  testo alternativo. Il font Helvetica standard non è incorporato e sostituisce «ș», «ł», «đ» con «?».
  Questi PDF arrivano a ogni famiglia. I PDF non sono stati aperti né validati con veraPDF o PAC.
- **Email (L17).** Testo semplice, nessuna intestazione `Content-Language`.
- **Notifiche push.** Dichiarano `lang: 'it'`. Conformi.
- **Fogli di stampa (M21).** Con il tema scuro restano attivi i colori scuri.
- **CSV esportati.** Nessun problema trovato; non esaminati a fondo.
- **Sito statico `site/`.** axe in chiaro e scuro, a 1280 e 320 px: nessuna violazione. È il sito del
  progetto, non di una PA: l'obbligo della dichiarazione non vale.

## 6. Obblighi AgID

Il registro è un servizio che le scuole statali usano verso il pubblico. Per la Legge 4/2004 e le
Linee guida AgID:

- **Dichiarazione di accessibilità.** La pubblica la scuola su `form.agid.gov.it`, entro il 23
  settembre di ogni anno. La webapp deve collegarla da ogni pagina. **Oggi manca** (G13).
- **Meccanismo di feedback.** Chi trova una barriera deve poterla segnalare. La scuola risponde entro
  30 giorni. Va indicata la procedura di attuazione presso AgID. **Oggi manca** (G13).
- **Obiettivi di accessibilità.** La scuola li pubblica entro il 31 marzo.
- **Informazioni per la dichiarazione.** Il progetto deve dare alla scuola lo stato di conformità per
  area, le eccezioni note (PDF, titoli) e il metodo di verifica. Questo audit è la prima base;
  `docs/compliance/agid-accessibilita.md` va aggiornato (L16).

Finché le schede gravi sono aperte, la dichiarazione della scuola può dire solo «parzialmente
conforme», con questo elenco come eccezioni.

## 7. Cosa non è stato verificato

- **Ruoli senza utente di prova**: vicepreside, collaboratori del dirigente, DSGA, assistenti
  amministrativi e tecnici, collaboratori scolastici, animatore digitale, referenti. Creare gli utenti
  è stato rifiutato dal classificatore dei permessi: serve un seme o l'approvazione dell'umano.
- **Passaggi incompleti**: tema scuro e 320 px per studente, dirigente e docente semplice; metà del
  tema scuro per la segreteria. Il server di sviluppo rallentava fino a 77 s per richiesta.
- **Zoom 400%** e ridimensionamento del solo testo al 200% (1.4.4).
- **I PDF aperti** e validati, le email ricevute, la stampa vera.
- **Schermate lette solo in parte**: i circa 39 blocchi di `/segreteria/parametri`, `personale`,
  `segreteria/studenti/[id]`, `moduli`, `classi`, organigramma.
- **Lettori di schermo veri** e persone con disabilità: vedi sotto.

## 8. Prova con tecnologie assistive e persone

axe e la lettura del codice trovano circa un terzo dei problemi reali. Restano fuori: come suonano
davvero le tabelle dei voti e l'appello, se gli annunci arrivano al momento giusto, la fatica reale.
Serve una prova con NVDA e JAWS su Windows, VoiceOver su Mac e iPhone, TalkBack su Android, il
controllo vocale e un ingranditore, fatta da persone che li usano ogni giorno. È la scheda `A11Y-19`,
livello umano.

## 9. Schede

| Scheda  | Titolo                                                          | Priorità | Livello   |
|---------|-----------------------------------------------------------------|----------|-----------|
| A11Y-1  | Il menu sul telefono: fuori dal Tab quando è chiuso             | P0       | media     |
| A11Y-2  | Un titolo per ogni pagina, h1 in ogni stato, 404 in italiano    | P0       | media     |
| A11Y-3  | Focus visibile e contrasto dei controlli                        | P0       | facile    |
| A11Y-4  | Niente scorrimento orizzontale a 320 px                         | P0       | media     |
| A11Y-5  | Il focus entra e resta nelle finestre e nella ricerca comandi   | P0       | media     |
| A11Y-6  | L'appello non cambia ora quando il focus passa                  | P0       | facile    |
| A11Y-7  | Il focus non si perde dopo le azioni                            | P1       | media     |
| A11Y-8  | Errori sul campo, messaggi che restano, campi obbligatori segnati | P0     | media     |
| A11Y-9  | Il tabellone dello scrutinio da tastiera e con gli errori       | P0       | media     |
| A11Y-10 | Conferma prima degli atti irreversibili e degli avvisi pagoPA   | P1       | media     |
| A11Y-11 | I dettagli dei voti e l'agenda leggibili da tutti               | P0       | media     |
| A11Y-12 | Niente informazioni affidate al solo colore                     | P1       | facile    |
| A11Y-13 | Nomi accessibili ed etichette coerenti                          | P1       | facile    |
| A11Y-14 | Messaggi di stato annunciati e modulo MAD                       | P1       | facile    |
| A11Y-15 | PDF taggati e con un font Unicode                               | P0       | difficile |
| A11Y-16 | Dichiarazione di accessibilità e segnalazioni                   | P0       | media     |
| A11Y-17 | Il controllo automatico copre tutto e fallisce davvero          | P1       | media     |
| A11Y-18 | Stampa con il tema scuro e lingua delle email                   | P2       | facile    |
| A11Y-19 | Prova con lettori di schermo e persone con disabilità           | P0       | umano     |

## 10. Verdetto

**Non conforme a WCAG 2.1 AA.** Il registro parte da una base buona: contrasto del testo, etichette
dei campi, tabelle con intestazioni, finestre di dialogo, collegamento per saltare i blocchi, lingua,
accesso senza test cognitivi. Nessun difetto blocca del tutto un compito. Ma 14 difetti gravi
colpiscono ogni pagina (titoli, menu sul telefono, focus), atti legali (scrutinio, appello) e tutte le
famiglie (PDF, voti, agenda). Manca l'obbligo AgID della dichiarazione e delle segnalazioni.

Per superare ogni audit: chiudere le schede P0, poi le P1, poi rifare questo audit con
`expectAccessible` su tutti i percorsi e con la prova `A11Y-19`.
