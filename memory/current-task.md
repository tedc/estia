# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-19

## Dove siamo

Fase 1 in corso. Modello dati completo del registro core fatto e approvato (`docs/data-model.md`):
20 tabelle con RLS, chiavi esterne con la scuola, atti immutabili. Validità dell'anno nel dominio.
Tutto verde (`pnpm check`).

## Prossima azione

Autenticazione con Better Auth (Google, Microsoft) sopra la tabella `users` esistente, e
contesto scuola per richiesta: utente → ruolo → `withTenant()` (`docs/gaps.md` › P1).

## In attesa dall'umano

- Nome del progetto; repository remoto; contatti per sicurezza e codice di condotta.
