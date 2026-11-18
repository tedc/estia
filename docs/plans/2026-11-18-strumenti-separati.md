# Strumenti separati: verifica, supplenze, orario (18/11/2026)

Indicazione dell'umano del 18/11: gli strumenti «verifica», «supplenze» e «genera orario» sono
**interni al registro** ma devono essere anche **strumenti separati**, che chiunque può usare fuori
dal registro: una scuola che resta su un altro registro, un docente da solo, una referente.

## La regola

- **Ogni strumento funziona da solo**: ha la sua pagina, il suo salvataggio (nel browser o su file)
  e importa ed esporta i suoi dati in file leggibili (JSON versionato, CSV, Excel).
- **Si collega al registro quando la scuola lo ha**, con lo stesso accesso di PRV-2: client OAuth 2
  con codice e PKCE registrato dalla scuola, permessi stretti per strumento, revocabile dal
  docente o dalla scuola, ogni chiamata in `audit_log` con il client. Niente scorciatoie: lo
  strumento chiama le stesse rotte `/client/…` dell'API, il registro decide.
- **Collegato o no, il motore è lo stesso**: le regole stanno in un pacchetto puro (oggi
  `packages/domain`) che non sa da dove arrivano i dati.
- **I dati veri non si copiano**: lo strumento collegato prende i nomi dal registro al momento e
  manda proposte; l'atto lo fa sempre una persona nel registro.

## Oggi

- **Verifica** (il compositore): repository a sé, sottomodulo `tools/verifiche` (solo lettura da
  qui). Da solo: sì, salva nel browser, esporta il `.json` e stampa. Collegato: sì da c7f2a9e,
  «Collega il registro» e «Manda al registro» (PRV-2); la prova si allega alla verifica (PRV-1).
- **Supplenze**: `teachers-table` della referente, fuori dal repository, JS senza framework, solo
  lettura per noi; non si collega. Nel registro il cruscotto delle supplenze
  (`packages/domain/src/cover.ts`, `/segreteria/supplenze`), che oggi non vive senza il registro.
- **Genera orario**: dentro il registro (`packages/domain/src/timetable-solver.ts`,
  `/segreteria/orario/generatore`); da solo non ancora: ORA-7 porta l'import e l'export per chi
  usa Argo o Spaggiari.

## Schede

- [TOOL-1](../tasks/TOOL-1.md): il generatore dell'orario come strumento a sé.
- [TOOL-2](../tasks/TOOL-2.md): il cruscotto delle supplenze come strumento a sé.
- [TOOL-3](../tasks/TOOL-3.md): la pagina «Strumenti» del registro con collegamenti e accessi dati.

`teachers-table` resta della referente: non si modifica e non si copia; le sue regole entrano nel
nostro motore come oggi (schede `SUB-*`).
