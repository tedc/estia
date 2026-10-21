# Mockup delle schermate

Copia nel repository del mockup approvato come direzione (canvas privato dell'umano su claude.ai,
aggiornato al 21/10/2026). Serve come **riferimento di contenuti e forme** per chi costruisce una
schermata, anche con un modello piccolo: apri il file `.dc.html` della schermata e
`registro.css`, non serve altro.

- I file `.dc.html` sono HTML con qualche tag del formato del canvas (`<x-dc>`, `<helmet>`): si
  leggono come HTML normale; `support.js` non c'è e non serve.
- `registro.css` ha i token del mockup; nella webapp valgono quelli di
  `apps/web/src/app/globals.css` (stessi colori, più il tema scuro).
- `canvas.json` dice titolo e posizione di ogni schermata.
- I dati sono inventati.

| File                         | Schermata                                                     |
|------------------------------|---------------------------------------------------------------|
| `Main.dc.html`               | Oggi, cockpit del docente (livello di riferimento)            |
| `Classe.dc.html`             | registro di classe completo (livello di riferimento)          |
| `Voti.dc.html`, `Agenda.dc.html`, `Scrutinio.dc.html` | voti, agenda e verifiche, scrutinio  |
| `Comunicazioni.dc.html`, `Colloqui.dc.html` | comunicazioni, colloqui                        |
| `Accesso.dc.html`            | accesso con password, SPID, CIE                               |
| `Segreteria.dc.html`         | avvio dell'anno                                               |
| `SegreteriaOggi.dc.html`     | giornata della segreteria                                     |
| `SegreteriaStudente.dc.html` | scheda anagrafica: tutori, delegati, consensi, percorso       |
| `Circolare.dc.html`          | circolare: iter DSGA → firma DS → protocollo → prese visione  |
| `Seduta.dc.html`             | consiglio di classe: verbale durante la seduta, delibere      |
| `PFI.dc.html`                | progetto formativo individuale                                |
| `Studente.dc.html`, `StudenteTelefono.dc.html` | area dello studente                         |
| `Genitore.dc.html`           | area del genitore al computer, due figli                      |
| `FamigliaOggi.dc.html`, `FamigliaScheda.dc.html`, `FamigliaGiustifica.dc.html` | famiglia al telefono |

Se cambi il mockup sul canvas, ricopia qui i file: questa cartella è quella che leggono gli agenti.
