# INT-1 — Interoperabilità con SIDI, NoiPA e PDND: cosa esiste davvero

- Priorità: P1
- Area: Segreteria digitale › Integrazioni con il Ministero
- Livello: umano (con ricerca)
- Chi: — (serve l'umano: credenziali di segreteria, contatti con il Ministero e il MEF)
- File: esito in un documento nuovo sulle integrazioni, nella cartella `docs`
- Fatto quando: per ogni flusso (Anagrafe nazionale studenti, assenze e contratti del personale,
  organico, compensi accessori sul cedolino unico, esiti) è scritto se esiste un servizio applicativo
  (sulla PDND, la Piattaforma digitale nazionale dati, o un accordo con il Ministero per i fornitori
  dei gestionali), un tracciato di file da importare o solo l'inserimento a mano; con fonte e data;
  e cosa serve per accedere (adesione della scuola alla PDND, accreditamento del fornitore)

Strada tecnica decisa in anticipo: ogni integrazione è un **driver** con un'implementazione finta
per i test, come pagoPA (`apps/api/src/payment-gateway/fake.ts`): prima il file da caricare, che
funziona sempre, poi l'API dove il Ministero la offre.
