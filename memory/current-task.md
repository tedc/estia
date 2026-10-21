# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-21 (sera)

## Dove siamo

Registro core funzionante da API e webapp: struttura, persone, lezioni, voti, presenze,
giustificazioni, note, scheda studente; accesso con password; SPID/CIE configurati ma mai eseguiti.
Dal 20/10 anche nell'API (senza interfaccia): cruscotto del docente, agenda e verifiche,
comunicazioni con presa visione, colloqui, orario settimanale, scrutini e crediti, PEI/PDP; e il
registro di classe completo: firme con ruolo e supplenze, compiti con consegna, ritardi e uscite
con orario e autorizzazione, fuori classe, religione, esoneri e permessi, annotazioni di classe,
provvedimenti disciplinari, ore di Educazione civica, orientamento e PCTO, lista di evacuazione,
note sanitarie, misure compensative e dispensative.
Dal 21/10, solo API (`apps/web` intatta): 25 moduli, un commit ciascuno (elenco in `docs/devlog.md`,
voce del 21/10): calendario, esiti e scrutinio di settembre, recupero, famiglie e tutela, moduli e
consensi, uscite, assenze del personale e supplenze, messaggi, notifiche (solo coda), allegati,
documenti del docente, organi collegiali, segreteria e passaggio d'anno, statistiche, prenotazioni,
libri di testo, competenze, ruoli del personale, circolari numerate, PFI e ciclo PEI/PDP, delibere,
protocollo, albo e trasparenza, sportello del personale, pagoPA (driver finto).
Tutto verde (`pnpm check`, 737 test; `pnpm build` verde). Migrazioni fino a 0085.

Dal 21/10 anche la **webapp** (unita in `main`): un'area per ruolo (docente, segreteria, famiglia,
studente), palette ⌘K, 11 test end-to-end Playwright con axe (`apps/web/AGENTS.md`,
`docs/development.md` › Test end-to-end della webapp). I moduli del 21/10 hanno rotta e voce di
menu con una pagina «in preparazione»: le schermate vere sono compiti in `docs/gaps.md` ›
«Schermate da fare (webapp)» (comando `/nuova-schermata`), con le API che la webapp aspetta (WEBAPI).

## Prossima azione

In corso (Claude, 21/10 sera): revisione di sicurezza chiusa (`docs/security.md`); schede
`difficile` chiuse una per commit (elenco nel devlog del 21/10, voce «revisione di sicurezza»).
Restano difficili: TRIP-3 (serve una decisione), REG-5, SCR-5, SEG-3, PERS-4, PERS-6, TXB-1, CON-1,
NOT-2, WEBT-1, PAG-2 (serve il partner, PAG-1).
Migrazioni fino a 0113: il database di sviluppo va aggiornato con `pnpm db:migrate`. Il worker
delle notifiche si avvia con `pnpm --filter @registro/api worker` (dopo `build`).
Criteri della scuola nel modulo `apps/api/src/school-settings/`.
Per i modelli gratuiti: schede `facile` (WEB-*, SCR-W*, tra cui SCR-W21), poi TEST-1 (`media`).
Da far verificare a un esperto le voci «Da verificare» di `docs/decisions.md` e i punti «Da
decidere» di `docs/security.md`.
SPID dal vivo con iam-proxy-italia resta **in attesa dell'umano** (disco e `/etc/hosts`).

## In attesa dall'umano

- Via libera per iam-proxy-italia (disco + `/etc/hosts`).
- Nome del progetto; repository remoto; contatti per sicurezza e codice di condotta.
