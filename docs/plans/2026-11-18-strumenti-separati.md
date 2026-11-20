# Strumenti separati: verifica, supplenze, orario (18-19/11/2026)

Indicazione dell'umano del 18/11: gli strumenti «verifica», «supplenze» e «genera orario» sono
interni al registro ma devono essere anche strumenti separati. Precisata il 19/11: **non si usano gli
strumenti che esistono già** (il compositore `~/Sites/verifiche`, `teachers-table`): se ne fanno
**di nuovi, in questo repository, collegati al registro ma capaci di vivere da soli**.

Precisata ancora il 19/11:

- **Lo stile è quello dei vecchi**: il compositore nuovo ha l'aspetto e i gesti del compositore
  `~/Sites/verifiche` (foglio al centro, pannello, caratteri e foglio leggibile per DSA), lo strumento
  delle supplenze quello di `teachers-table`. Si guardano come riferimento visivo e d'uso; il codice è
  nuovo.
- **Da soli si integrano con Google Drive** (come il compositore di oggi: «Entra con Google», file nel
  Drive del docente con il permesso `drive.file`, nessun database nostro), oltre al browser e ai file.
- **Dentro il registro sono strumenti di lavoro**: docenti e amministrativi li aprono dal registro con il
  loro accesso, senza collegare niente; il collegamento OAuth serve solo quando lo strumento vive fuori.
- **Le supplenze servono anche ai collaboratori scolastici**, che di solito non usano il registro: un
  foglio del giorno in sola lettura, senza i motivi delle assenze (scheda SUB-9).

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
- **Controlli comuni, stile proprio**: i controlli accessibili della web (`fields.tsx`, `ui.tsx`, React
  Aria) passano in un pacchetto packages/ui (nuovo); ogni strumento ha il suo aspetto (quello del vecchio)
  con la stessa accessibilità.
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

- TOOL-0 (chiusa il 20/11/2026): la base comune (pacchetto `ui`, modello di app strumento, collegamento).
- TOOL-4 (chiusa il 20/11/2026): «Verifica», compositore e correttore nuovi.
- TOOL-2 (chiusa il 20/11/2026): «Supplenze», il cruscotto da solo.
- TOOL-1 (chiusa il 20/11/2026): «Orario», il generatore da solo.
- [TOOL-3](../tasks/TOOL-3.md): la pagina «Strumenti» del registro.
- SUB-9 (chiusa il 20/11/2026): il foglio del giorno delle supplenze per i collaboratori scolastici.
- Rimasti dall'integrazione del 20/11: [TOOL-5](../tasks/TOOL-5.md) (proposte di supplenza),
  [TOOL-6](../tasks/TOOL-6.md) (chi collega che cosa), [TOOL-7](../tasks/TOOL-7.md) (voti o proposte da
  dentro il registro), [TOOL-8](../tasks/TOOL-8.md) (Next.js), [TOOL-9](../tasks/TOOL-9.md) …
  [TOOL-15](../tasks/TOOL-15.md) (ritocchi e pulizie, in `docs/gaps.md`).
