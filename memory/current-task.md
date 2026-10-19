# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-19

## Dove siamo

Fase 1 in corso. Fatti: modello dati completo (`docs/data-model.md`) e accesso
(`docs/auth.md`): password funzionante e provata, SPID/CIE configurati verso iam-proxy-italia
ma non ancora eseguiti, metodi ammessi per ruolo, contesto scuola per richiesta. Tutto verde.

## Prossima azione

Scegliere con l'umano tra:
1. endpoint del registro core (struttura, persone, lezioni, voti, presenze, note);
2. iam-proxy-italia in docker per provare davvero SPID/CIE;
3. pagine di accesso nella webapp.

## In attesa dall'umano

- Nome del progetto; repository remoto; contatti per sicurezza e codice di condotta.
- Verifica legale dell'accesso con password per il personale e per gli studenti minorenni.
