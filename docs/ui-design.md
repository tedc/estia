# Interfaccia

## Direzione

Il prodotto si chiama **Estia**. L'identità del marchio è in revisione: la prima proposta
terracotta/avorio è stata rifiutata; la tavola `docs/design/estia.html` prova azzurro fiordaliso e sans,
senza applicarli all'app. Stato e perimetro in `docs/brand.md`. Nel prodotto resta per ora il
simbolo terracotta; azioni, stati e superfici conservano la palette istituzionale sotto.

**Istituzionale e curata, sullo stile di Linear** (scelta dell'umano del 26/10): bianco, bordi
sottili, controlli disegnati da noi, molta cura nei dettagli del registro. **Titillium Web**, il
carattere della PA (Designers Italia, siti del Ministero), con le cifre già tabulari che servono ai
voti; servito dalla nostra build (next/font), pesi 400, 600 e 700. Icone **Phosphor**
(`@phosphor-icons/react`), regolari, duotone sulla voce attiva della barra laterale. Colori del
Ministero e di Designers Italia: blu Italia `#0066CC` per le azioni, blu scuro `#003366` per i
pulsanti principali (lo stesso del sito del Ministero), rosso, ambra, verde e grigio
attenuato appena più scuri dell'originale, perché restino AA anche sugli sfondi tenui (`.tag`,
righe evidenziate; lo controlla axe negli e2e); niente stemma né logo del Ministero (il registro
non deve sembrare un servizio ministeriale). Colore solo dove significa qualcosa: rosso per
insufficienze e assenze, ambra per i ritardi e ciò che è da firmare, verde per la presenza e le
firme, un blu per le azioni.

Il registro della giornata (`apps/web/src/app/(app)/classi/[id]/page.tsx`): la settimana come
striscia di giorni (`apps/web/src/components/register/day-strip.tsx`), le ore con una barretta di
stato a sinistra (verde firmata, ambra da firmare), l'argomento scritto «in linea» (`.inline-input`:
sembra testo finché non lo tocchi), Ed. civica e Orientamento come etichette da accendere
(`.chip`), l'appello a tutta larghezza e i pannelli del giorno in fila sotto.

Scartate dall'umano il 20/10/2026: stile «registro di carta» con voti a mano (troppo infantile) e
stile Bootstrap Italia (troppo da modulo ministeriale).

Cosa ci distingue da ClasseViva e DidUP è il flusso:
- **barra laterale** con le classi (o i figli), si passa da una all'altra in un clic;
- **lezioni come tabella**: si scrive l'argomento nella riga dell'ora e si firma con Invio;
- **appello con un tocco** (Presente, Assente, Ritardo), correggibile;
- **voti scritti nella cella** («6+», Invio), rossi se insufficienti, media aggiornata subito;
- **un solo modulo aperto alla volta**, Esc per chiudere.

## Principi

- **Prima il docente in classe**: le azioni frequenti (firma, assenze, voto) in due tocchi, da
  telefono o dalla LIM.
- **Accessibile per legge**: WCAG 2.1 AA (`docs/compliance/agid-accessibilita.md`).
- **Italiano chiaro**, senza gergo tecnico; date e numeri in formato italiano.
- Tema chiaro e scuro dalle preferenze di sistema.

## Token

I colori sono variabili CSS in `apps/web/src/app/globals.css`, ridefinite per il tema scuro.
Il colore porta sempre un'informazione (rosso = insufficiente o assente), mai sola decorazione.
Nei componenti si usano solo le variabili, mai colori scritti a mano.

| Token                                   | Uso                                                |
|-----------------------------------------|----------------------------------------------------|
| `--bg`, `--surface`, `--hover`          | superfici: pagina, barra laterale e card, hover    |
| `--line`, `--line-strong`               | righe delle tabelle e dei blocchi                  |
| `--text`, `--muted`, `--faint`          | testo (tutti almeno 4,5:1 sul fondo)               |
| `--ink`, `--on-ink`                     | blu scuro #003366: pulsanti, ore firmate, scheda attiva |
| `--on-color`                            | testo sui fondi rosso, ambra e blu (chiaro o scuro) |
| `--accent`, `--accent-soft`             | blu Italia #0066CC: azioni, «adesso»                |
| `--red`, `--red-soft`                   | assenza, voto insufficiente, nota disciplinare, linea «adesso» |
| `--amber`, `--amber-soft`               | ritardo, da firmare, da giustificare               |
| `--green`, `--green-soft`               | presente, firmata, letta                           |

## Componenti

Pochi componenti nostri in `apps/web/src/components/ui.tsx` (intestazione di pagina, blocchi,
dialoghi con il focus intrappolato, stati vuoti) e le classi di `globals.css`. I controlli dei form
(select, data, ora, checkbox) sono in `apps/web/src/components/fields.tsx`: comportamento e
accessibilità da React Aria Components, aspetto nostro sullo stile di Linear (bordo sottile, angoli
di 6 px, alone del colore d'azione sul focus, elenchi e calendario in un pannello sollevato,
calendario italiano che parte dal lunedì). Niente `<select>` né `<input type="date">` nativi nelle
schermate nuove. Le tabelle sono tabelle vere, i gruppi di pulsanti sono `fieldset` con `legend`.
La palette dei comandi (⌘K) è in `apps/web/src/components/palette.tsx`. Elenco completo e ricetta
per una schermata nuova: `apps/web/AGENTS.md`.

## Riferimento visivo

Il mockup approvato è in `docs/design/mockup/` (un file per schermata, elenco nel README): il
cockpit con la linea del tempo e la linea «adesso» e il registro di classe hanno dato token e
forme; ci sono anche segreteria, circolari, consiglio di classe, PFI, studente e genitore. Titoli di pagina netti (26 px, Titillium bold): la densità d'informazione
viene prima. Rifiutati il 20/10: stile «quaderno», Bootstrap Italia, un primo Notion debole. Il 21/10 l'umano
ha approvato il mockup tranne i titoli giganti (ora 21 px). Il 23/10 l'umano ha chiesto più
densità, icone, skeleton nei caricamenti (`Loading` in `ui.tsx`, `(app)/loading.tsx`) e la
freccia delle select staccata dal bordo (disegnata in `globals.css`): base 14 px, pulsanti 32 px,
campi 34 px.
