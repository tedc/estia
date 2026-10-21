# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-21

## Dove siamo

Registro core funzionante da API e webapp: struttura, persone, lezioni, voti, presenze,
giustificazioni, note, scheda studente; accesso con password; SPID/CIE configurati ma mai eseguiti.
Dal 20/10 anche nell'API (senza interfaccia): cruscotto del docente, agenda e verifiche,
comunicazioni con presa visione, colloqui, orario settimanale, scrutini e crediti, PEI/PDP; e il
registro di classe completo: firme con ruolo e supplenze, compiti con consegna, ritardi e uscite
con orario e autorizzazione, fuori classe, religione, esoneri e permessi, annotazioni di classe,
provvedimenti disciplinari, ore di Educazione civica, orientamento e PCTO, lista di evacuazione,
note sanitarie, misure compensative e dispensative.
Tutto verde (`pnpm check`, 417 test).
Dal 21/10 la **webapp copre tutto ciò che l'API offre**, con un'area per ruolo (docente,
segreteria, famiglia, studente), palette ⌘K e 11 test end-to-end Playwright con axe
(`apps/web/AGENTS.md`, `docs/development.md` › Test end-to-end della webapp). I moduli che il
backend sta scrivendo hanno già rotta e voce di menu con una pagina «in preparazione».

## Prossima azione

SPID dal vivo con iam-proxy-italia (`docs/auth.md` › Provare SPID in locale): **in attesa
dell'umano** per spazio disco (5-7 GB, 12 GB liberi) e riga in `/etc/hosts` con `sudo`.
Da verificare con un esperto le voci giuridiche segnate in `docs/decisions.md` (IRC, Statuto
degli studenti dopo la L. 150/2024, orientamento per anno di corso, monte PCTO).
Nel frattempo: le schermate in `docs/gaps.md` › «Schermate da fare (webapp)» (compiti piccoli,
comando `/nuova-schermata`), le API che la webapp aspetta (voci «API per la webapp» in P1), i test
end-to-end della webapp nella CI.

## In attesa dall'umano

- Via libera per iam-proxy-italia (disco + `/etc/hosts`).
- Nome del progetto; repository remoto; contatti per sicurezza e codice di condotta.
