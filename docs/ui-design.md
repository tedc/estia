# Interfaccia

## Principi

- **Prima il docente in classe**: le azioni frequenti (firma, assenze, voto) in due tocchi, da
  telefono o dalla LIM.
- **Accessibile per legge**: WCAG 2.1 AA (`docs/compliance/agid-accessibilita.md`).
- **Italiano chiaro**, senza gergo tecnico; date e numeri in formato italiano.
- Tema chiaro e scuro dalle preferenze di sistema.

## Token

I colori sono variabili CSS in `apps/web/src/app/globals.css`, ridefinite per il tema scuro.
Nei componenti si usano solo le variabili, mai colori scritti a mano.

| Token           | Uso                                  |
|-----------------|--------------------------------------|
| `--color-bg`    | sfondo                               |
| `--color-text`  | testo                                |
| `--color-muted` | testo secondario                     |
| `--color-brand` | titoli, azioni principali            |
| `--color-ok`    | esito positivo                       |
| `--color-warn`  | attenzione                           |

## Da decidere

Libreria di componenti e sistema di design: quando si costruisce la prima schermata vera
(fase 1). Requisito: accessibile di serie (focus, tastiera, ARIA).
