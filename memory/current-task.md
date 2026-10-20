# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-20

## Dove siamo

Registro core funzionante da API e webapp: struttura, persone, lezioni, voti, presenze,
giustificazioni, note, scheda studente; accesso con password; SPID/CIE configurati ma mai eseguiti.
Dal 20/10 anche nell'API (senza interfaccia): cruscotto del docente, agenda e verifiche,
comunicazioni con presa visione, colloqui, orario settimanale, scrutini e crediti, PEI/PDP.
Tutto verde (`pnpm check`, 286 test).

## Prossima azione

SPID dal vivo con iam-proxy-italia (`docs/auth.md` › Provare SPID in locale): **in attesa
dell'umano** per spazio disco (5-7 GB, 12 GB liberi) e riga in `/etc/hosts` con `sudo`.
Nel frattempo: interfaccia web dei moduli del 20/10 (la webapp è in riprogettazione da un altro
agente), interfaccia per la segreteria, test end-to-end della webapp in CI.

## In attesa dall'umano

- Via libera per iam-proxy-italia (disco + `/etc/hosts`).
- Nome del progetto; repository remoto; contatti per sicurezza e codice di condotta.
