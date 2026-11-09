# Valutazione d'impatto: segnali di rischio di dispersione

> Schema di lavoro scritto dal fornitore per la scuola, **non è una consulenza legale**. La
> valutazione d'impatto (GDPR, art. 35) è un obbligo del **titolare**, cioè della scuola: questo
> documento è la parte che il responsabile del trattamento (art. 28, par. 3, lett. f) le mette a
> disposizione. Va letto, completato e firmato dal dirigente con il parere del DPO della scuola
> (art. 35, par. 2) **prima dell'uso su larga scala**, e rivisto quando cambiano i segnali o le
> soglie. Versione del 8/11/2026 (STAT-1).

## 1. Perché serve una valutazione d'impatto

Il trattamento mette insieme almeno due criteri delle linee guida WP248 rev. 01 del Gruppo
art. 29 (fatte proprie dal Comitato europeo), per cui la valutazione si considera necessaria:

| Criterio WP248                             | Qui                                                                  |
|--------------------------------------------|----------------------------------------------------------------------|
| Valutazione o assegnazione di un punteggio | un livello («attenzione», «alto») calcolato per ogni studente        |
| Interessati vulnerabili                    | studenti, quasi tutti minori                                         |
| Trattamento su larga scala                 | tutte le classi di una scuola, tutte le scuole che usano il registro |
| Incrocio di insiemi di dati                | assenze, voti, note disciplinari messi insieme                       |

Anche l'elenco del Garante dei trattamenti soggetti a valutazione d'impatto (provvedimento
n. 467 dell'11/10/2018) comprende i trattamenti valutativi o di profilazione su larga scala e
quelli che riguardano interessati vulnerabili. **Da verificare** con il DPO: se la scuola
mantiene l'uso ristretto (pochi lettori, nessuna decisione automatica) e documenta qui le
misure, il rischio residuo è basso e non serve la consultazione preventiva del Garante (art. 36).

## 2. Descrizione del trattamento (art. 35, par. 7, lett. a)

| Voce              | Contenuto                                                                                                                                                                                                                                                                                                              |
|-------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Finalità          | aiutare il consiglio di classe a riconoscere presto gli studenti che rischiano di lasciare la scuola, per intervenire (colloquio con la famiglia, recupero, orientamento)                                                                                                                                              |
| Titolare          | la scuola; il fornitore è responsabile (art. 28)                                                                                                                                                                                                                                                                       |
| Interessati       | gli studenti iscritti a una classe nel giorno della lettura                                                                                                                                                                                                                                                            |
| Dati usati        | minuti di assenza conteggiati rispetto al monte ore annuo (le deroghe non contano), voti dell'anno non annullati, numero di note che contano come disciplinari per la categoria della scuola, numero di materie con media sotto la sufficienza della scuola                                                            |
| Dati mai usati    | salute e certificati, religione e attività alternativa, PEI, PDP, BES, cittadinanza, dati della famiglia: nessun dato dell'art. 9 o dell'art. 10                                                                                                                                                                       |
| Logica            | regole fisse e leggibili in `packages/domain/src/statistics.ts` (`dropoutRisk`): un segnale per ogni soglia superata; «attenzione» con un segnale, «alto» con due o più. Nessun modello statistico, nessun apprendimento automatico, nessuna AI                                                                        |
| Soglie            | della scuola (`/school/risk-settings`): 15% del monte ore perso, media in calo di almeno un punto, tre note disciplinari, tre materie insufficienti all'inizio                                                                                                                                                         |
| Chi legge         | scelta della scuola (`dropoutAudience`): i docenti della classe e l'amministrazione all'inizio; oppure solo il coordinatore e la presidenza; oppure solo la presidenza; oppure nessuno (i segnali non si calcolano). Il riepilogo della scuola (quanti studenti a rischio alto per classe) lo legge solo la presidenza |
| Chi non legge mai | studenti, famiglie, docenti di altre classi, strumenti esterni (non c'è un permesso OAuth per questi dati)                                                                                                                                                                                                             |
| Conservazione     | nessuna: i segnali si calcolano a ogni lettura dagli atti del registro e non si salvano; restano solo gli atti da cui derivano, con la loro conservazione                                                                                                                                                              |
| Strumenti         | API del registro (`GET classes/:id/statistics/risk`, `GET statistics/school`) e pagina «Statistiche»                                                                                                                                                                                                                   |

## 3. Necessità e proporzionalità (art. 35, par. 7, lett. b)

- **Base giuridica**: compito di interesse pubblico della scuola (art. 6, par. 1, lett. e), nel
  quadro del contrasto alla dispersione scolastica e della valutazione (DPR 122/2009, D.Lgs.
  62/2017, interventi del PNRR contro la dispersione). Non il consenso. **Da verificare** con il
  DPO il riferimento normativo che la scuola cita nel proprio registro dei trattamenti.
- **Minimizzazione**: solo dati che il registro tratta già per legge, ridotti a conteggi e soglie;
  nessun dato particolare; nessuna conservazione del risultato.
- **Esattezza**: gli atti annullati non contano; le note contano solo se la categoria della scuola
  le dice disciplinari; senza monte ore il segnale delle assenze non si calcola.
- **Limitazione della finalità**: i segnali non entrano nel voto, nello scrutinio, negli esiti né
  in alcuna comunicazione automatica alla famiglia.
- **Alternativa meno invasiva**: la scuola può restringere i lettori o spegnere i segnali; i
  docenti continuano a vedere gli atti (assenze, voti, note) come prima.

## 4. Rischi per gli studenti (art. 35, par. 7, lett. c)

| Rischio                                                             | Probabilità | Gravità | Note                                                                      |
|---------------------------------------------------------------------|-------------|---------|---------------------------------------------------------------------------|
| Etichetta: lo studente è trattato come «a rischio» in classe        | media       | alta    | effetto Pigmalione; il livello è visibile a più docenti                   |
| Falso positivo o negativo da soglie non adatte alla scuola          | media       | media   | soglie uguali per indirizzi diversi                                       |
| Decisione presa sul livello invece che sulla persona                | bassa       | alta    | art. 22: vietata una decisione solo automatizzata                         |
| Lettura da parte di chi non ne ha bisogno                           | media       | media   | docenti di tutte le materie, segreteria                                   |
| Discriminazione indiretta (assenze per motivi di salute o famiglia) | bassa       | alta    | le deroghe non contano, ma non tutte le assenze giustificate sono deroghe |
| Accesso abusivo o fuga di dati                                      | bassa       | alta    | gli stessi dati sono già nel registro                                     |

## 5. Misure (art. 35, par. 7, lett. d)

| Misura                                                           | Dove                                                                        |
|------------------------------------------------------------------|-----------------------------------------------------------------------------|
| Segnali, non un giudizio: la pagina lo dice, il consiglio decide | pagina «Statistiche»; nessun effetto automatico (art. 22)                   |
| Lettori scelti dalla scuola, fino a spegnere il calcolo          | `dropoutAudience` in `/school/risk-settings`, «Parametri della scuola»      |
| Soglie della scuola, ogni modifica nel registro delle azioni     | `/school/risk-settings`, `audit_log` (`school.risk_settings`)               |
| Nessun dato particolare tra gli ingressi                         | `apps/api/src/statistics/statistics.service.ts`                             |
| Isolamento tra scuole                                            | RLS e `withTenant()` (`packages/db/src/tenant.ts`)                          |
| Mai a studenti, famiglie o strumenti esterni                     | controlli di accesso dell'API                                               |
| Nessuna conservazione del risultato                              | calcolo a ogni lettura, nessuna tabella                                     |
| Logica leggibile e verificabile                                  | codice aperto (AGPL-3.0) e test in `packages/domain/src/statistics.test.ts` |
| Sicurezza del servizio                                           | `docs/security.md`, `docs/compliance/acn.md`                                |

## 6. Rischio residuo e scelte che restano alla scuola

Con le misure del punto 5 il rischio residuo è stimato **basso** se la scuola:

1. sceglie i lettori dopo questa valutazione (il valore iniziale, i docenti della classe e
   l'amministrazione, è quello di prima: una scuola prudente parte da «solo il coordinatore e la
   presidenza»);
2. adatta le soglie ai propri indirizzi e lo delibera;
3. informa studenti e famiglie (art. 13 e 14) che il registro calcola questi segnali, chi li
   legge e a che cosa servono;
4. ricorda ai docenti, nel regolamento o in una circolare, che il livello non va citato davanti
   alla classe né scritto in atti.

## 7. Da verificare con il DPO della scuola

- La base normativa precisa da citare nel registro dei trattamenti della scuola.
- Se il valore iniziale dei lettori debba diventare «solo il coordinatore e la presidenza».
- Se le letture dei segnali vadano registrate una per una (oggi si registrano le modifiche delle
  scelte, non le letture).
- L'informativa a studenti e famiglie (testo, momento, canale).
- Un riesame periodico (almeno annuale, o a ogni nuovo segnale).

## 8. Approvazione

| Ruolo                | Nome | Data | Firma |
|----------------------|------|------|-------|
| Dirigente scolastico |      |      |       |
| DPO (parere)         |      |      |       |
