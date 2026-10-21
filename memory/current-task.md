# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-21 (notte)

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

Fatto (Claude, 21/10 sera): revisione di sicurezza (`docs/security.md`) e tutte le schede
`difficile` chiuse una per commit (elenco nel devlog del 21/10), tranne **PAG-2** (serve il partner,
PAG-1), che ha una specifica eseguibile in `apps/api/src/payment-gateway/gateway.test.ts`.
TEST-1 chiusa (nessun bug). Quasi tutte le schede `media` hanno una **specifica eseguibile**: un
file `apps/api/src/<modulo>/<id>.e2e.test.ts` con test saltati marcati `// TASK <ID>`: si toglie lo
skip e lo si fa passare (cerca `TASK <ID>` nel codice).
Migrazioni fino a 0121: il database di sviluppo va aggiornato con `pnpm db:migrate`. Il worker
delle notifiche: `pnpm --filter @registro/api worker` (dopo `build`); email con
`NOTIFY_TRANSPORT=email` e `SMTP_*` (`.env.example`).
Per i modelli gratuiti: schede `facile` (WEB-*, SCR-W*, e ora CAL-2, REG-4, COM-1, MEE-1, SEG-1),
poi le `media` con specifica (`/rivedi` prima del commit).
Da far verificare a un esperto le voci «Da verificare» di `docs/decisions.md` (molte nuove del
21/10) e i punti «Da decidere» di `docs/security.md`; da decidere con l'umano la quota di una
classe in uscita (TRIP-3, oggi 100%) e il fornitore SMTP nell'UE (NOT-2).
Il job CI `web-e2e` non è mai girato su GitHub: manca il repository remoto (INF-1).
SPID dal vivo con iam-proxy-italia resta **in attesa dell'umano** (disco e `/etc/hosts`).

## In attesa dall'umano

- Via libera per iam-proxy-italia (disco + `/etc/hosts`).
- Nome del progetto; repository remoto; contatti per sicurezza e codice di condotta.
