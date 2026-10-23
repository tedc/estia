# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-23

## Dove siamo

Registro core completo nell'API e nella webapp: struttura e persone, registro di classe, voti,
presenze e giustificazioni, agenda, comunicazioni e circolari, colloqui, orario, scrutini ed esiti,
recupero, PEI/PDP/PFI, famiglie e tutela, moduli e consensi, uscite, personale (sportello, assenze,
supplenze), segreteria e passaggio d'anno, organi collegiali e delibere, protocollo (con PEC finta),
albo e Amministrazione trasparente (anche pubbliche), pagoPA (driver finto), statistiche,
prenotazioni, libri di testo, competenze, notifiche (log ed email SMTP). Accesso con password;
SPID/CIE: lato OIDC provato con un provider finto, lato SAML e adesione da fare (AUTH-1, AUTH-4).

Revisione di sicurezza dei moduli del 21/10 chiusa (`docs/security.md`). Migrazioni fino a 0121.
Il 23/10 chiuse le API che la webapp aspettava (WEBAPI-11…15, 17, 18), senza migrazioni: ogni
pagina usa l'endpoint al posto del ripiego.
`pnpm check` verde: 964 test (dominio 387, db 107, api 464, web 6), 51 saltati come specifiche
(`// TASK <ID>`). E2e della webapp: 35 su 35 il 21/10, da rilanciare dopo le WEBAPI del 23/10
(toccano gruppi, albo, sedute, PFI, classi, scheda studente, parametri, messaggi).

Il commit rilancia `pnpm check` da solo (`.githooks/pre-commit`).

## Prossima azione

Dall'indice `docs/gaps.md`, per livello:
- prima di tutto: rilanciare gli e2e della webapp (`docs/development.md` › e2e, su porte libere);
- **facile** (modelli gratuiti): SCR-W18 (pagelle per la famiglia, l'API c'è), SCR-W21, SCR-W22
  (elenco dei moduli e consensi, l'API c'è), PWA-2, AUTH-3, NOT-3;
- **media** (con `/rivedi`): OPS-1, STAT-1, MOB-1, CLI-1, PUB-1, TS-1;
- **difficile** (modello forte): 25 schede, quasi tutte perché vogliono una migrazione (il motivo è
  nella scheda); molte hanno già la specifica con i test saltati;
- **umano**: 11 schede (repository remoto, SPID dal vivo, partner pagoPA, PEC vera, …).

## In attesa dall'umano

- Via libera per iam-proxy-italia (disco + `/etc/hosts`), per provare SPID e CIE dal vivo.
- Nome del progetto; repository remoto (poi la CI gira, anche gli e2e); contatti per sicurezza e
  codice di condotta.
- Scelte: partner pagoPA (PAG-1), fornitore SMTP nell'UE (NOT-2), quota della classe «fuori» per
  le uscite (TRIP-3).
- Far verificare a un esperto le voci «Da verificare» di `docs/decisions.md` e i punti «Da
  decidere» di `docs/security.md`.
