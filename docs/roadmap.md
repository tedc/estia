# Roadmap

## Fase attuale: 0, fondamenta

Monorepo, livelli controllati, multi-tenant con RLS, audit, API con OpenAPI, PWA, guida per
agenti. **Fatto il 17/10/2026**, tranne quanto elencato in `docs/gaps.md` con priorità P0.

## Traguardi

| Fase | Traguardo                         | Contenuto                                                                 | Stato       |
|------|-----------------------------------|---------------------------------------------------------------------------|-------------|
| 0    | Fondamenta                        | monorepo, RLS, audit, API, PWA, CI, documentazione                       | in chiusura |
| 1    | Struttura della scuola e accesso  | modello dati, accesso password/SPID/CIE, endpoint (fatti); SPID dal vivo | quasi fatta |
| 2    | Registro del docente              | argomenti e firme, voti, assenze/ritardi/uscite, note (API e web fatte)  | in corso    |
| 3    | Famiglie e studenti               | viste in lettura, giustificazioni, comunicazioni, notifiche push         | da fare     |
| 4    | Pilota                            | una classe vera al Buontalenti, accanto al registro ufficiale            | da fare     |
| 5    | Fine periodo                      | scrutini, pagelle PDF, crediti (D.Lgs. 62/2017)                          | da fare     |
| 6    | Pubblica amministrazione          | SPID/CIE, pagoPA, app IO, flussi SIDI                                    | da fare     |
| 7    | Piattaforma                       | API pubbliche documentate, integrazioni Classroom/Teams/LTI, server MCP  | da fare     |
| 8    | Strumenti per i docenti           | lezioni, prove e griglie, PEI/PDP, verbali (da arthistory, per ogni materia) | da fare |
| 9    | Segreteria digitale               | personale, gestione documentale, contabilità, inventario, compensi, SIDI (`docs/plans/2026-10-27-segreteria-digitale.md`) | **prossima** (dal 27/10) |

In parallelo, dalla fase 2: sistema di gestione della sicurezza per la ISO 27001
(`docs/security.md`), poi la qualificazione ACN (`docs/compliance/acn.md`).

## Fuori dalla prima versione

Infanzia, primaria e secondaria di I grado (il modello dati non le esclude). Il gestionale di
segreteria era qui fino al 26/10: dal 27/10 è la fase 9, la prossima priorità.
