# AI Act (Regolamento UE 2024/1689)

> Da riverificare prima di ogni funzione AI: le date di applicazione degli obblighi per i
> sistemi ad alto rischio sono state oggetto di proposte di rinvio.

## Perché ci riguarda

L'allegato III, punto 3, classifica **ad alto rischio** i sistemi di AI usati nell'istruzione
per, tra l'altro, valutare i risultati dell'apprendimento, orientare il processo di
apprendimento e monitorare comportamenti vietati durante le prove.

Una correzione assistita che propone un voto rientra in questa area.

## Come lo rispettiamo (da `docs/rules/privacy-ai.md`)

| Obbligo per l'alto rischio            | Come                                                            |
|---------------------------------------|-----------------------------------------------------------------|
| Sorveglianza umana                    | l'AI produce bozze; il docente conferma sempre; il voto lo calcola il codice |
| Registrazione degli eventi            | `audit_log` con `actorKind: 'agent'`, modello, chi ha confermato |
| Trasparenza verso gli utenti          | ogni contenuto assistito è segnato come tale                    |
| Qualità e governance dei dati         | da documentare per ogni funzione, prima del rilascio            |

Nessuna funzione AI entra nel registro prima di aver completato questa tabella per quella funzione.
