# Accessibilità (AgID)

Le scuole sono pubbliche amministrazioni: i servizi che usano devono essere accessibili
(Legge 4/2004 e Linee guida AgID sull'accessibilità degli strumenti informatici, che rimandano
alla norma EN 301 549 e quindi alle WCAG 2.1 livello AA).

## Nel codice

- `lang="it"` sul documento, testi alternativi, titoli in ordine, etichette sui campi.
- Contrasto almeno 4,5:1 per il testo normale, in entrambi i temi.
- Tutto usabile da tastiera, con il focus visibile.
- Messaggi di stato annunciati agli screen reader (`role="status"`, come in `apps/web/src/app/page.tsx`).
- Test automatici di accessibilità nella CI della webapp (da aggiungere con i test end-to-end).

## Per le scuole

La scuola pubblica la propria dichiarazione di accessibilità: forniamo noi le informazioni sul
servizio (stato di conformità, eventuali eccezioni, contatti).
