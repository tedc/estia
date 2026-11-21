# Accessibilità (AgID)

Le scuole sono pubbliche amministrazioni: i servizi che usano devono essere accessibili
(Legge 4/2004 e Linee guida AgID sull'accessibilità degli strumenti informatici, che rimandano
alla norma EN 301 549 e quindi alle WCAG 2.1 livello AA).

## Nel codice

- `lang="it"` sul documento, testi alternativi, titoli in ordine, etichette sui campi.
- Contrasto almeno 4,5:1 per il testo normale, in entrambi i temi.
- Tutto usabile da tastiera, con il focus visibile.
- Messaggi di stato annunciati agli screen reader (`role="status"`, come in `apps/web/src/app/page.tsx`).
- Ogni pagina ha il suo titolo nella scheda del browser, preso dall'h1 (`TitleFromHeading` di
  `packages/ui/src/blocks.tsx`), e un h1 anche mentre carica, in errore o senza permesso.
- Sul telefono il menu chiuso è fuori dal Tab (`inert`); aperto prende il focus, Esc lo chiude.

### Test automatici

- **axe-core** con Playwright: `expectAccessible(page)` di `apps/web/e2e/fixtures.ts` (regole
  `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`; fallisce su violazioni gravi o critiche), chiamato nei
  flussi principali di `apps/web/e2e/` e nel progetto `phone` (390 px) di `apps/web/playwright.config.ts`.
- **Struttura della webapp**: `apps/web/e2e/shell.e2e.ts` (titoli, h1 in ogni stato, pagina 404),
  `apps/web/e2e/phone.e2e.ts` (menu del telefono), `apps/web/e2e/accessibility.e2e.ts`
  (collegamenti di accessibilità e segnalazioni).
- **Componenti comuni**: `packages/ui/src/blocks.test.tsx` (titolo della scheda, «Riprova», h1 di
  `PageState`).

## Dichiarazione e segnalazioni (A11Y-16)

- **Parametri della scuola**: un gruppo di criteri (`ACCESSIBILITY` in
  `apps/api/src/school-settings/criteria.ts`) tiene l'indirizzo della dichiarazione, che deve stare
  su `form.agid.gov.it`, e l'email per le segnalazioni. All'inizio sono vuoti: finché manca la
  dichiarazione la presidenza vede un avviso in fondo al menu e nella pagina
  `/segreteria/accessibilita`, dove li imposta.
- **Collegamenti in ogni pagina**, sempre gli stessi tre e nello stesso ordine
  (`apps/web/src/components/accessibility-footer.tsx`): «Dichiarazione di accessibilità»,
  «Segnala un problema di accessibilità», «Procedura presso AgID» (il Difensore civico per il
  digitale). Stanno in fondo al menu del registro, in fondo a `/accedi` e in fondo a ogni pagina
  `/scuole/[codice]/*`. Su `/accedi` la scuola non è ancora nota: portano a `/accessibilita`, che la
  trova dal codice meccanografico.
- **Segnalazioni**: il modulo di `/scuole/[codice]/accessibilita` (anche senza accesso; il contatto
  è facoltativo) scrive in `accessibility_reports` e in `audit_log` (`accessibility_report.submit`,
  senza testo né contatto nei dettagli). La presidenza vede le segnalazioni aperte con i giorni che
  restano dei 30 e scrive la risposta una volta sola (`accessibility_report.answer`); la risposta
  non si riscrive e la segnalazione non si cancella. La risposta va mandata anche a chi ha
  segnalato: oggi la presidenza la scrive a mano all'email indicata (l'invio dal registro è da fare).
- **Segnalazioni arrivate fuori dal registro** (regola ibrida): una segnalazione arrivata per email
  all'indirizzo di contatto, per lettera o per telefono la presidenza la registra da
  `/segreteria/accessibilita` («Registra una segnalazione…», `POST accessibility-reports`) con il
  giorno di arrivo, da cui partono i 30 giorni; resta con chi l'ha registrata
  (`received_via`, `received_at`, `recorded_by`; `accessibility_report.record` in `audit_log`).

## Per le scuole

La scuola pubblica la propria dichiarazione di accessibilità su `form.agid.gov.it` e ne copia qui
l'indirizzo. Scadenze di ogni anno:

| Che cosa                               | Entro         |
|----------------------------------------|---------------|
| Dichiarazione di accessibilità         | 23 settembre  |
| Obiettivi di accessibilità             | 31 marzo      |
| Risposta a una segnalazione            | 30 giorni     |

## Informazioni per la dichiarazione

Le fornisce il progetto alla scuola; si aggiornano a ogni audit.

- **Stato**: parzialmente conforme. L'audit del 20/11/2026
  (`docs/compliance/audit-accessibilita-2026-11-20.md`) ha trovato 14 difetti gravi, 24 moderati e
  17 lievi; finché le schede gravi `A11Y-*` sono aperte la dichiarazione può dire solo
  «parzialmente conforme».

| Area                                   | Stato               | Note                                                         |
|----------------------------------------|---------------------|--------------------------------------------------------------|
| Struttura (menu, titoli, h1, 404)      | corretta il 20/11   | A11Y-1, A11Y-2                                               |
| Dichiarazione e segnalazioni           | corretta il 20/11   | A11Y-16                                                      |
| Controlli dei moduli e contrasti       | non conforme        | schede A11Y-3 e seguenti dell'audit                          |
| PDF prodotti (pagella, avvisi pagoPA)  | non conforme        | non taggati (A11Y-15)                                        |
| Email                                  | non conforme        | senza lingua dichiarata (A11Y-18)                            |
| Pagine pubbliche della scuola          | in parte conforme   | collegamenti presenti; restano i difetti comuni dell'audit   |

- **Eccezioni note**: i PDF prodotti dall'API non hanno l'albero dei tag; le email non dichiarano
  la lingua; i difetti moderati e lievi elencati nell'audit.
- **Metodo**: axe-core con Playwright su tutte le pagine per ruolo, prove solo da tastiera sui flussi
  veri, ridistribuzione a 320 px e zoom 200%, contrasto calcolato; nessuna prova con lettori di
  schermo veri né con persone con disabilità (scheda A11Y-19).
- **Data**: 20 novembre 2026 (audit); collegamenti e segnalazioni dal 20 novembre 2026.
- **Percorsi provati**: firmare un'ora, fare l'appello, mettere un voto, scrivere una nota,
  giustificare un'assenza, prenotare un colloquio, creare una classe, assegnare una supplenza;
  l'accesso, l'albo online, l'amministrazione trasparente, le messe a disposizione.
