# Strumenti separati: verifica, supplenze, orario (18-19/11/2026)

Indicazione dell'umano del 18/11: gli strumenti «verifica», «supplenze» e «genera orario» sono
interni al registro ma devono essere anche strumenti separati. Precisata il 19/11: **non si usano gli
strumenti che esistono già** (il compositore `~/Sites/verifiche`, `teachers-table`): se ne fanno
**di nuovi, in questo repository, collegati al registro ma capaci di vivere da soli**.

## La regola

- **Un'app per strumento**, in questo repository: apps/verifica (nuova), apps/supplenze (nuova), apps/orario (nuova).
  Ognuna si pubblica da sola (un suo indirizzo, una sua build) e funziona **senza il registro**: salva
  nel browser o su file, importa ed esporta file leggibili (JSON con versione, CSV, Excel), non ha
  account né database suo.
- **Collegata al registro quando la scuola lo ha**, con l'accesso di PRV-2 (OAuth 2 con codice e PKCE,
  client pubblico registrato dalla scuola, permessi stretti per strumento, revocabile, ogni chiamata in
  `audit_log`). Lo strumento chiama solo le rotte `/client/…` dell'API; l'atto lo fa sempre una persona
  nel registro (proposte, non atti). I nomi arrivano dal registro al momento e restano nella pagina.
- **Un motore solo**: le regole stanno in pacchetti puri (`packages/domain` per supplenze e orario, un
  pacchetto nuovo per le prove) che usano sia il registro sia lo strumento; nessuna regola copiata.
- **Lo stesso aspetto**: i controlli e i blocchi della web (`fields.tsx`, `ui.tsx`) passano in un
  pacchetto packages/ui (nuovo) che usano registro e strumenti; stile e accessibilità come la web.
- **Livelli**: le app degli strumenti sono L2 come `apps/web`, usano `domain`, `contracts`, `ui` e il
  client generato (`packages/client`), mai `db`; si registrano in `.dependency-cruiser.cjs` e in
  `docs/architecture.md`.
- **Codice e nomi in inglese**, interfaccia in italiano, come il resto del repository.

## Cosa resta fuori

- Il compositore `~/Sites/verifiche` resta un progetto a sé dell'umano; il collegamento fatto il 18/11
  (commit c1ab2a7 e c7f2a9e, non mandati su GitHub) e il sottomodulo `tools/verifiche` sono da decidere
  con l'umano (tenere o togliere): il registro non ne dipende più.
- `teachers-table` resta della referente: non si modifica e non si copia; le sue regole sono già nel
  motore delle supplenze (schede `SUB-*`).

## Schede, in ordine

- [TOOL-0](../tasks/TOOL-0.md): la base comune (pacchetto `ui`, modello di app strumento, collegamento).
- [TOOL-4](../tasks/TOOL-4.md): «Verifica», compositore e correttore nuovi.
- [TOOL-2](../tasks/TOOL-2.md): «Supplenze», il cruscotto da solo.
- [TOOL-1](../tasks/TOOL-1.md): «Orario», il generatore da solo.
- [TOOL-3](../tasks/TOOL-3.md): la pagina «Strumenti» del registro.
