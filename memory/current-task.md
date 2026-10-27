# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-27

## Dove siamo

Registro core completo nell'API e nella webapp: struttura e persone, registro di classe, voti,
presenze e giustificazioni, agenda, comunicazioni e circolari, colloqui, orario, scrutini ed esiti,
recupero, PEI/PDP/PFI, famiglie e tutela, moduli e consensi, uscite, personale (sportello, assenze,
supplenze), segreteria e passaggio d'anno, organi collegiali e delibere, protocollo (con PEC finta),
albo e Amministrazione trasparente (anche pubbliche), pagoPA (driver finto), statistiche,
prenotazioni, libri di testo, competenze, notifiche (log ed email SMTP). Accesso con password;
SPID/CIE: lato OIDC provato con un provider finto, lato SAML e adesione da fare (AUTH-1, AUTH-4).

Revisione di sicurezza dei moduli del 21/10 chiusa (`docs/security.md`). Migrazioni fino a 0124 (0123-0124: `staff_assignments`, ORG-1 organigramma, 27/10).
Il 23/10 chiuse le API che la webapp aspettava (WEBAPI-11…15, 17, 18), senza migrazioni: ogni
pagina usa l'endpoint al posto del ripiego.
`pnpm check` verde: 980 test (dominio 396, db 109, api 469, web 6), 51 saltati come specifiche
(`// TASK <ID>`). E2e della webapp: 36 su 36 il 26/10, dopo le WEBAPI e lo stile del 23/10 (axe aveva trovato
contrasti sotto AA nella palette nuova, corretti).

Il commit rilancia `pnpm check` da solo (`.githooks/pre-commit`).

## Prossima azione

**Priorità dal 27/10 (decisione dell'umano): la segreteria digitale**, fase 9
(`docs/plans/2026-10-27-segreteria-digitale.md`). Si parte dal personale: PERS-8 (fascicolo e stato
giuridico, difficile) sblocca PERS-9, PERS-11, PERS-12, PERS-14; ADM-1 chiede all'umano un DSGA.
Stile della web: istituzionale (Titillium, blu del Ministero, Phosphor, controlli su React Aria),
e2e 36/36 il 27/10.

Poi, dall'indice `docs/gaps.md`, per livello:
- **facile** (modelli gratuiti): NOT-3 (forse più che facile: vuole l'app worker nuova);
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
