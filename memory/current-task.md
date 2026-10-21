# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-22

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

Scegli una scheda di `docs/gaps.md` (comando `prendi-compito`; un modulo nuovo con `modulo-api`,
in `.opencode/commands/`). Priorità consigliate: le schede WEB (interfaccia dei moduli del 20 e
21/10), il worker delle notifiche, il driver vero di pagoPA e dello storage S3.
Da far verificare a un esperto tutte le voci «Da verificare» di `docs/decisions.md` (molte del 21/10:
monte ore sul calendario, comportamento e sospensione del giudizio, maggiorenni, accompagnatori,
diritto alla disconnessione, modello delle competenze, numero legale, protocollo, albo, CCNL per
ferie e permessi, pagoPA).
SPID dal vivo con iam-proxy-italia resta **in attesa dell'umano** (disco e `/etc/hosts`).

## In attesa dall'umano

- Via libera per iam-proxy-italia (disco + `/etc/hosts`).
- Nome del progetto; repository remoto; contatti per sicurezza e codice di condotta.
