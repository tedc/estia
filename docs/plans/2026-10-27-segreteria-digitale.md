# Segreteria digitale: registro e amministrazione in un solo sistema (27/10/2026)

Decisione dell'umano del 27/10: per vincere bisogna unire ciò che fanno meglio i due concorrenti,
il registro di Spaggiari (ClasseViva) e l'integrazione con l'amministrazione di Argo. Il gestionale
di segreteria, che la roadmap teneva fuori dalla prima versione, diventa la prossima priorità.

## Perché si vince qui

Argo batte Spaggiari perché registro e segreteria parlano tra loro: personale, contabilità,
documenti e flussi verso il Ministero stanno nella stessa suite. Ma sono ancora prodotti separati
(un modulo per area, spesso con licenze distinte, da verificare), con dati copiati da uno all'altro.

Noi abbiamo un solo database, un solo audit e una sola API. L'obiettivo è che **ogni fatto si
scriva una volta sola e produca da sé gli atti amministrativi che ne derivano**:

| Fatto nel registro                         | Conseguenza amministrativa, senza ribattere niente                          |
|--------------------------------------------|-----------------------------------------------------------------------------|
| il DS accoglie una domanda di ferie        | decreto protocollato, assenza nel fascicolo, conteggi del contratto, SIDI   |
| una supplenza interna coperta              | ore eccedenti al docente, poi il compenso nel fondo d'istituto              |
| un supplente nominato dalla graduatoria    | contratto, protocollo, fascicolo, orario, accesso al registro               |
| un'uscita didattica approvata              | impegno di spesa, CIG, avvisi pagoPA alle famiglie, reversali degli incassi |
| una delibera del consiglio d'istituto      | albo, Amministrazione trasparente, variazione al programma annuale          |
| un libro di testo adottato o un bene acquistato | determina, ordine, fattura elettronica, inventario                      |

## Dove siamo

| Area                                        | Già nel registro                                                     |
|---------------------------------------------|----------------------------------------------------------------------|
| Alunni (anagrafe, iscrizioni, passaggio d'anno, importazioni) | sì                                                  |
| Protocollo informatico con titolario        | sì (PEC finta)                                                       |
| Albo online e Amministrazione trasparente   | sì, con le pagine pubbliche                                          |
| Organi collegiali, verbali, delibere        | sì                                                                   |
| pagoPA per le famiglie                      | sì (driver finto, manca il partner: PAG-1)                           |
| Personale: sportello, assenze, supplenze    | sì, solo la parte di tutti i giorni                                  |
| Personale: fascicolo, contratti, graduatorie, presenze ATA | no                                    |
| Gestione documentale (fascicoli, firma digitale, conservazione) | in parte (allegati agli atti)    |
| Contabilità (programma annuale, mandati e reversali, fatture) | no                                     |
| Inventario e magazzino                      | no                                                                   |
| Compensi accessori (fondo d'istituto, incarichi) | no                                                              |
| Flussi SIDI e Anagrafe nazionale studenti   | no                                                                   |

## I moduli, in ordine

L'ordine segue due criteri: quanto è usato ogni giorno dalla segreteria e quanto si appoggia a ciò
che c'è già. Ogni modulo è un'area nuova dell'API (`apps/api/src/<area>/`) e una sezione della web.

1. **Personale** (`PERS-*`). È il più vicino a ciò che esiste (sportello, assenze, supplenze) e il
   più usato dal DSGA e dagli assistenti: fascicolo, stato giuridico e contratti, graduatorie
   d'istituto e convocazioni, messe a disposizione, certificati di servizio, conteggi delle assenze
   per contratto con i decreti, presenze del personale ATA, ore eccedenti.
2. **Gestione documentale** (`DOC-*`). Trasversale: fascicoli e pratiche sopra al protocollo, firma
   digitale dei documenti, PEC vera (NOT-2 e PROT già aperte), invio in conservazione a un
   conservatore accreditato. Serve a tutti gli altri moduli.
3. **Contabilità** (`CONT-*`). Il più grande e il più regolato (D.I. 129/2018): programma annuale e
   variazioni, impegni, mandati e reversali con l'ordinativo informatico verso la banca cassiere
   (OPI e SIOPE+), fatture elettroniche passive dal Sistema di Interscambio, Piattaforma dei
   crediti commerciali, CIG, minute spese, conto consuntivo. Vuole partner esterni: si progetta
   presto e si costruisce dopo i primi due.
4. **Inventario e magazzino** (`INV-*`). Registro dei beni, carico dalle fatture, discarico,
   ricognizione, materiale di consumo.
5. **Organigramma, nomine e compensi accessori** (`ORG-*`, `COMP-*`; richiesta dell'umano del
   27/10). Organigramma dell'anno con figure e gruppi di lavoro (coordinatori, funzioni strumentali,
   tutor di stage e PCTO, commissioni come l'accoglienza multiculturale); budget del MOF con la
   contrattazione d'istituto; il DS prepara le nomine con il compenso previsto, il docente le accetta
   dal registro, a fine anno la dichiarazione delle attività precompilata da ciò che il registro sa,
   poi il prospetto per il cedolino unico. Oggi la segreteria ricarica le nomine a mano in un altro
   gestionale: qui si scrivono una volta.
6. **Integrazioni con il Ministero** (`INT-*`, `SIDI-*`). Anagrafe nazionale studenti, assenze e
   contratti del personale, organico, compensi sul cedolino unico di NoiPA. Ogni integrazione è un
   driver con un'implementazione finta per i test: prima il file da caricare, che funziona sempre,
   poi l'API dove esiste (servizi della PDND o accordi con il Ministero per i fornitori). Cosa esiste
   davvero lo stabilisce INT-1.

A parte, nel registro: **libri di testo** (`TXT-*`): formato e tetti di spesa per formato, i libri
dello studente con i collegamenti digitali, comodato d'uso, pubblicazione delle adozioni.

## Cosa serve dall'umano

- Un **DSGA o un assistente amministrativo** che rilegga i flussi prima di costruirli: le schede
  hanno le voci «Da verificare» su norme, limiti e formati.
- Per la contabilità: una banca cassiere disponibile a provare l'OPI, l'accreditamento al Sistema di
  Interscambio (di norma tramite un intermediario), le scelte su conservatore e firma digitale.
- La scuola pilota (il Buontalenti) per provare il personale su dati veri, dopo la DPIA.

## Prime schede

Quelle del personale, in `docs/tasks/PERS-*.md` e nell'indice `docs/gaps.md`. I moduli successivi
si spezzano in schede quando il precedente è a metà, per non scrivere schede che invecchiano.
