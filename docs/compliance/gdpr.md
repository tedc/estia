# GDPR

> Schema di lavoro, **non è una consulenza legale**: ogni punto va verificato con il DPO della
> scuola pilota.

## Ruoli

- La **scuola** è titolare del trattamento. Noi, come fornitore del servizio, siamo
  **responsabile del trattamento** (art. 28): serve un contratto con istruzioni, misure di
  sicurezza e regole sui sub-responsabili.
- Base giuridica per la scuola: compito di interesse pubblico (art. 6, par. 1, lett. e) e, per
  i dati particolari, art. 9, par. 2, lett. g). Non il consenso.

## Da fare

| Voce                                                     | Note                                                            |
|----------------------------------------------------------|-----------------------------------------------------------------|
| Valutazione d'impatto (DPIA, art. 35)                    | trattamento su larga scala di dati di minori                    |
| Registro delle attività di trattamento (art. 30, par. 2) | come responsabile                                               |
| Modello di accordo art. 28 per le scuole                 | elenco dei sub-responsabili (hosting, email)                    |
| Conservazione per entità                                 | `docs/data-model.md`                                            |
| Diritti degli interessati (accesso, rettifica)           | gli atti del registro si rettificano con annullamenti tracciati |
| Violazioni: notifica entro 72 ore (art. 33)              | `docs/security.md`                                              |
| Dati in UE                                               | hosting e fornitori                                             |

## Valutazioni d'impatto scritte

| Trattamento                       | Documento                                     |
|-----------------------------------|-----------------------------------------------|
| Segnali di rischio di dispersione | `docs/compliance/dpia-rischio-dispersione.md` |

La DPIA dell'intero registro (voce sopra) resta da scrivere: queste la completano per i
trattamenti che ne hanno una propria.
