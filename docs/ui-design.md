# Interfaccia

## Direzione

**Stile istituzionale della PA**, sul modello di Designers Italia / Bootstrap Italia: carattere
Titillium Web, blu PA `#0066CC`, testo `#17324D`, colori semantici AgID. Le famiglie devono
riconoscere un servizio pubblico, non un prodotto commerciale. Scartato il 20/10/2026 uno stile
«registro di carta» con voti scritti a mano: giudicato dall'umano troppo informale.

Cosa ci distingue da ClasseViva e DidUP non è la decorazione ma il flusso:
- **striscia delle ore** del giorno, con «Firma» sull'ora vuota;
- **appello con un tocco** per studente (Presente, Assente, Ritardo), correggibile;
- **un solo modulo aperto alla volta**, sotto lo studente scelto, al posto di campi ripetuti;
- **voti rossi se insufficienti**, numeri allineati, annullati barrati ma visibili ai docenti.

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

| Token           | Uso                                  |
|-----------------|--------------------------------------|
| `--page`        | sfondo della pagina                  |
| `--paper`       | superfici (righe, celle, moduli)     |
| `--graphite`    | testo                                |
| `--graphite-soft` | testo secondario                   |
| `--cover`, `--ink` | barra in alto, azioni, voti sufficienti |
| `--red`         | assenza, voto insufficiente, nota disciplinare |
| `--amber`       | ritardo, attenzione                  |
| `--ok`          | presente, esito positivo             |

## Da decidere

Libreria di componenti e sistema di design: quando si costruisce la prima schermata vera
(fase 1). Requisito: accessibile di serie (focus, tastiera, ARIA).
