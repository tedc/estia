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
Dal 21/10 (solo API) un agente lavora su 25 moduli in ordine (17 della prima richiesta, 18–25 aggiunte
dall'umano), un commit per voce (elenco in
`docs/devlog.md`, voce del 21/10). Fatti: 1. calendario scolastico; 2. esiti dello scrutinio finale; 3. recupero e potenziamento; 4. famiglie e tutela; 5. moduli e consensi; 6. uscite e viaggi; 7. assenze del personale e ore scoperte; 8. messaggi; 9. notifiche (solo coda e preferenze); 10. allegati; 11. documenti del docente; 12. organi collegiali; 13. segreteria; 14. statistiche; 15. prenotazioni; 16. libri di testo; 17. certificazione delle competenze; 18. ruoli del personale; 19. circolari; 20. PFI e ciclo di PEI/PDP; 21. collegio dei docenti e delibere; 22. protocollo informatico; 23. albo online e Amministrazione trasparente; 24. sportello del personale; 25. pagamenti pagoPA.
Tutto verde (`pnpm check`, 735 test).

## Prossima azione

SPID dal vivo con iam-proxy-italia (`docs/auth.md` › Provare SPID in locale): **in attesa
dell'umano** per spazio disco (5-7 GB, 12 GB liberi) e riga in `/etc/hosts` con `sudo`.
Da verificare con un esperto le voci giuridiche segnate in `docs/decisions.md` (IRC, Statuto
degli studenti dopo la L. 150/2024, orientamento per anno di corso, monte PCTO).
Nel frattempo: interfaccia web dei moduli del 20/10 (la webapp è in riprogettazione da un altro
agente), interfaccia per la segreteria, test end-to-end della webapp in CI.

## In attesa dall'umano

- Via libera per iam-proxy-italia (disco + `/etc/hosts`).
- Nome del progetto; repository remoto; contatti per sicurezza e codice di condotta.
