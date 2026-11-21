# Mancanze

Indice delle schede aperte: **una riga per scheda**, il dettaglio è in `docs/tasks/<ID>.md`.
**P0** blocca la fase corrente, **P1** la prossima, **P2** può aspettare.

## Livelli

| Livello   | Chi la fa                                                                  |
|-----------|----------------------------------------------------------------------------|
| facile    | un modello gratuito in OpenCode: schermate e documenti, i test bastano     |
| media     | un modello gratuito, poi `/rivedi` con un modello forte prima del commit   |
| difficile | un modello forte: database, RLS, accesso, permessi, regole di legge        |
| umano     | serve una decisione o un'azione dell'umano                                 |

## Come si usa

1. Con `/prendi-compito` (o a mano): la prima scheda libera del tuo livello, in ordine di priorità.
2. Scrivi nella riga «Chi» di questo indice **e** della scheda il tuo nome e la data; committa solo quello.
3. Apri solo `docs/tasks/<ID>.md` e i file che cita; segui File, Esempio, Controllo.
4. Finito («Fatto quando» vero, `pnpm check` verde): cancella il file della scheda, sposta la riga
   nella tabella «Chiuse» con la data, una riga in `docs/devlog.md`, committa.
5. Una scheda troppo grande si spezza in due file prima di cominciare.

## P0

| ID | Scheda | Livello | Chi |
|----|--------|---------|-----|
| [INF-1](tasks/INF-1.md) | Repository remoto e prima esecuzione della CI | umano | — (serve l'umano: account e push) |
| [INF-2](tasks/INF-2.md) | Contatti per sicurezza e codice di condotta | umano | — (serve l'umano: l'indirizzo) |
| [INF-3](tasks/INF-3.md) | Estia: revisione identità, testi residui e verifica nome/marchio/dominio | umano | Nome scelto il 19/11; prima identità applicata |
| [DOC-2](tasks/DOC-2.md) | Campi precompilati: un catalogo solo delle fonti dei dati | media | — |
| [DOC-3](tasks/DOC-3.md) | Documenti compilati da un modello, per ogni ambito | difficile | — |
| [DOC-4](tasks/DOC-4.md) | Consegne con scadenza e cruscotto della segreteria didattica | difficile | — |
| [ORD-3](tasks/ORD-3.md) | Le regole di ogni ordine: profilo per ordine con i valori di legge | difficile | — |
| [ORD-8](tasks/ORD-8.md) | Giudizi al posto dei voti nelle prove di tutti i giorni | difficile | — |
| [ORD-9](tasks/ORD-9.md) | Scrutinio con giudizi e comportamento secondo l'ordine | difficile | — |
| [ORD-10](tasks/ORD-10.md) | Esiti di fine anno per ordine: ammissione, non ammissione, sospensione | difficile | — |
| [ORD-30](tasks/ORD-30.md) | Verificare le norme di ogni ordine con una scuola vera | umano | — |
| [A11Y-1](tasks/A11Y-1.md) | Il menu sul telefono: fuori dal Tab quando è chiuso | media | — |
| [A11Y-2](tasks/A11Y-2.md) | Un titolo per ogni pagina, h1 in ogni stato, 404 in italiano | media | — |
| [A11Y-3](tasks/A11Y-3.md) | Focus visibile e contrasto dei controlli | facile | — |
| [A11Y-4](tasks/A11Y-4.md) | Niente scorrimento orizzontale a 320 px | media | — |
| [A11Y-5](tasks/A11Y-5.md) | Il focus entra e resta nelle finestre e nella ricerca comandi | media | — |
| [A11Y-6](tasks/A11Y-6.md) | L'appello non cambia ora quando il focus passa | facile | — |
| [A11Y-8](tasks/A11Y-8.md) | Errori sul campo, messaggi che restano, campi obbligatori segnati | media | — |
| [A11Y-9](tasks/A11Y-9.md) | Il tabellone dello scrutinio da tastiera e con gli errori | media | — |
| [A11Y-11](tasks/A11Y-11.md) | I dettagli dei voti e l'agenda leggibili da tutti | media | — |
| [A11Y-15](tasks/A11Y-15.md) | PDF taggati e con un font Unicode | difficile | — |
| [A11Y-16](tasks/A11Y-16.md) | Dichiarazione di accessibilità e segnalazioni | media | — |
| [A11Y-19](tasks/A11Y-19.md) | Prova con lettori di schermo e persone con disabilità | umano | — |
| [SEC-1](tasks/SEC-1.md) | SPID e CIE legati al codice fiscale, non all'email | difficile | — |
| [SEC-2](tasks/SEC-2.md) | Nessuna password scelta da un amministratore | media | — |
| [TOOL-16](tasks/TOOL-16.md) | «Verifica»: con «Solo le lettere» la fila B e la semplificata spostano le lettere (entrambi) | media | — |
| [TOOL-17](tasks/TOOL-17.md) | Drive: non salvare sopra un file cambiato da un'altra parte (da solo) | media | — |

## Punti aperti raccolti il 9/11

Dalle schede chiuse fra l'8 e il 9/11. Sui rami card/fup-* il lavoro va integrato una scheda per volta (unione, migrazione col numero libero, `pnpm check`).

| ID | Scheda | Livello | Chi |
|----|--------|---------|-----|
| [FUP-1](tasks/FUP-1.md) | Ore di assenza per materia viste da famiglie e studenti | media | lavoro non committato nella worktree di card/fup-1 |
| [FUP-2](tasks/FUP-2.md) | Ore per materia nel tabellone e nelle proposte dello scrutinio | media | ramo card/fup-2 pronto, da integrare |
| [FUP-3](tasks/FUP-3.md) | Statistiche della scuola per materia sulle assenze | media | lavoro non committato nella worktree di card/fup-3 |
| [FUP-4](tasks/FUP-4.md) | «Nuova comunicazione» sa che cosa può pubblicare la persona | media | ramo card/fup-4 pronto, da integrare |
| [FUP-5](tasks/FUP-5.md) | Le circolari protocollate seguono le regole di pubblicazione | media | lavoro non committato nella worktree di card/fup-5 |
| [FUP-6](tasks/FUP-6.md) | Uscite: deroga per singola uscita e accompagnatori in più nel totale richiesto | difficile | ramo card/fup-6 pronto, da integrare |
| [FUP-7](tasks/FUP-7.md) | Agenda di famiglie e studenti: solo le verifiche del proprio gruppo | media | lavoro non committato nella worktree di card/fup-7 |
| [FUP-8](tasks/FUP-8.md) | Notifica alla famiglia quando una prova diventa visibile | media | ramo card/fup-8 pronto, da integrare |
| [FUP-9](tasks/FUP-9.md) | Prova riservata: segreteria, un collega, rilascio ritirato | difficile | ramo card/fup-9 pronto, da integrare |
| [FUP-10](tasks/FUP-10.md) | E2e web del comodato dei libri e dei codici di attivazione | facile | ramo card/fup-10 pronto, da integrare |
| [FUP-11](tasks/FUP-11.md) | E2e web del personale: presenze ATA, ore eccedenti, certificati, decreti, allegati | facile | ramo card/fup-11 pronto, da integrare |
| [FUP-12](tasks/FUP-12.md) | E2e web di MOF, nomine e rendiconto precompilato | facile | ramo card/fup-12 pronto, da integrare |
| [FUP-13](tasks/FUP-13.md) | E2e web delle famiglie: libretto, permessi, colloqui e pagella | facile | ramo card/fup-13 pronto, da integrare |
| [FUP-14](tasks/FUP-14.md) | E2e web di stampe e registro su carta | facile | ramo card/fup-14 pronto, da integrare |
| [FUP-15](tasks/FUP-15.md) | E2e web: modulo pubblico MAD, categorie di nota, monte ore, studente maggiorenne | facile | ramo card/fup-15 pronto, da integrare |
| [FUP-16](tasks/FUP-16.md) | Schermata per i componenti di un organo collegiale | facile | ramo card/fup-16 pronto, da integrare |
| [FUP-17](tasks/FUP-17.md) | Ricorso disciplinare dalla webapp della famiglia e schermata per deciderli | media | — |
| [FUP-18](tasks/FUP-18.md) | Promemoria dei provvedimenti senza presa visione | media | — |
| [FUP-19](tasks/FUP-19.md) | Elenco delle scadenze dei piani, filtro per plesso, ora del promemoria | media | — |
| [FUP-20](tasks/FUP-20.md) | Storico delle scelte dello studente maggiorenne e avviso ai genitori | media | — |
| [FUP-21](tasks/FUP-21.md) | Ore eccedenti nella pagina del docente e supplenze parziali | media | — |
| [FUP-22](tasks/FUP-22.md) | Proposte di voto in attesa nella scheda «Voti» | facile | — |
| [FUP-23](tasks/FUP-23.md) | «Collega al registro» e «Manda al registro» nel compositore delle verifiche | media | ramo card/fup-23 pronto, da integrare |
| [FUP-24](tasks/FUP-24.md) | Scegliere l'aula nella schermata e nell'import dell'orario | media | — |
| [FUP-25](tasks/FUP-25.md) | Prenotazioni: giorni di chiusura, serie intera, cambio di approvazione | media | — |
| [FUP-26](tasks/FUP-26.md) | Notifiche alle famiglie: tabellone, colloqui, comodato, richieste | media | — |
| [FUP-27](tasks/FUP-27.md) | Notifiche al personale: richieste delle famiglie, rinunce, prenotazioni, sportello | media | — |
| [FUP-28](tasks/FUP-28.md) | Notifiche dei desiderata e dell'orario pubblicato | media | — |
| [FUP-29](tasks/FUP-29.md) | Giudizio di religione nella pagella e obbligo alla chiusura | media | — |
| [FUP-30](tasks/FUP-30.md) | Ricalcolo dello scrutinio con studenti e cattedre aggiunti dopo l'apertura | difficile | — |
| [FUP-31](tasks/FUP-31.md) | Tabellone dell'anno prima dopo il passaggio di classe | facile | — |
| [FUP-32](tasks/FUP-32.md) | Verbale dello scrutinio: date in italiano e modelli per tipo | media | — |
| [FUP-33](tasks/FUP-33.md) | Il modulo di convocazione mostra i giorni di preavviso dell'organo | facile | — |
| [FUP-34](tasks/FUP-34.md) | Firme collegiali: chi vede «Firma come presidente», presenze, segretario | media | — |
| [FUP-35](tasks/FUP-35.md) | Delibere: voto segreto per tipo di organo e numero legale della seduta | media | — |
| [FUP-36](tasks/FUP-36.md) | Colloqui generali: annullare un pomeriggio e contare per famiglia | media | — |
| [FUP-37](tasks/FUP-37.md) | Colloqui online: docente, pomeriggi generali e domini ammessi | media | — |
| [FUP-38](tasks/FUP-38.md) | Colloqui e pagella: il coordinatore registra la consegna, «avvenuto» si annulla, chi conferma | media | — |
| [FUP-39](tasks/FUP-39.md) | Supplenze: firme, notifica e presenze degli studenti | media | — |
| [FUP-40](tasks/FUP-40.md) | Bozza dell'orario: uno scambio non sposta le altre aule | media | — |
| [FUP-41](tasks/FUP-41.md) | Lezioni contemporanee: gruppi di compresenza e religione nelle prime o ultime ore | difficile | — |
| [FUP-42](tasks/FUP-42.md) | Monte ore personale: classe mancante, uscite fisse, lettura registrata | media | — |
| [FUP-43](tasks/FUP-43.md) | La rinuncia ritira dal corso di recupero chi è già iscritto | media | — |
| [FUP-44](tasks/FUP-44.md) | MAD e convocazioni: un solo flusso con PERS-9 | difficile | — |
| [FUP-45](tasks/FUP-45.md) | Cancellare i byte dei file quando si cancellano i dati | difficile | — |
| [FUP-46](tasks/FUP-46.md) | Certificati del personale: annullamento completo | media | — |
| [FUP-47](tasks/FUP-47.md) | Decreti di assenza: numero di protocollo, rettifica, conteggi | difficile | — |
| [FUP-48](tasks/FUP-48.md) | Allegati delle domande del personale: dopo la decisione, ufficio, delega scaduta | media | — |
| [FUP-49](tasks/FUP-49.md) | Domande del personale su carta: annullare, stampare, protocollo, limite di data | difficile | — |
| [FUP-50](tasks/FUP-50.md) | Deleghe del dirigente: docenti individuati, vicario, gruppo del richiedente, altri poteri | difficile | — |
| [FUP-51](tasks/FUP-51.md) | Organigramma pubblico: coordinatori, dipartimenti e nomina collegata | media | — |
| [FUP-52](tasks/FUP-52.md) | Libri adottati: tetti per indirizzo, delibera allegata, prezzo, formato, «da acquistare» | media | — |
| [FUP-53](tasks/FUP-53.md) | Codici di attivazione dei libri: conservazione e cancellazione | media | — |
| [FUP-54](tasks/FUP-54.md) | Comodato: copia persa o danneggiata, criteri e stati della scuola | media | — |
| [FUP-55](tasks/FUP-55.md) | Registro di protocollo di emergenza: annullamento, riservate, CSV, stampa | difficile | — |
| [FUP-56](tasks/FUP-56.md) | Segnatura di protocollo: schema ufficiale, registrazioni precedenti, chi scrive, timbro | media | — |
| [FUP-57](tasks/FUP-57.md) | Conservazione del protocollo: riservate oscurate, plessi chiusi, chi cambia i parametri | media | — |
| [FUP-58](tasks/FUP-58.md) | Piani: GLO, firme e avvisi | media | — |
| [FUP-59](tasks/FUP-59.md) | Giustificazioni: motivi della scuola, data dell'assenza, libretto | media | — |
| [FUP-60](tasks/FUP-60.md) | Deleghe e uscite ibride: delega scelta, vecchia rotta, maggiorenne | media | — |
| [FUP-61](tasks/FUP-61.md) | Registro su carta: argomento del foglio, controllo dell'orario, ruolo, evacuazioni | media | — |
| [FUP-62](tasks/FUP-62.md) | Rilevatori delle presenze ATA: formati, driver e token | difficile | — |
| [FUP-63](tasks/FUP-63.md) | Foglio firme mensile e assenze a ore del personale ATA | media | — |
| [FUP-64](tasks/FUP-64.md) | Documenti pagoPA: codice fiscale, font, modello e Data Matrix | media | — |
| [FUP-65](tasks/FUP-65.md) | Rimborsi: storno dal partner, mandato e parametri uniti | difficile | — |
| [FUP-66](tasks/FUP-66.md) | Immagini Docker: peso, digest, indirizzo dell'API | media | — |
| [FUP-67](tasks/FUP-67.md) | Allegati di prova fuori dal repository | facile | — |
| [FUP-68](tasks/FUP-68.md) | Client generato: risposte mancanti e rotte di accesso | facile | — |
| [FUP-69](tasks/FUP-69.md) | Campo numerico dei moduli e schema d'uscita delle impostazioni | facile | — |
| [FUP-70](tasks/FUP-70.md) | Correzione dell'argomento: presidenza e famiglie | media | — |
| [FUP-71](tasks/FUP-71.md) | Segnali di rischio: letture registrate e avviso | media | — |
| [FUP-72](tasks/FUP-72.md) | Strumenti esterni: errori del token e origini ammesse | media | — |
| [FUP-73](tasks/FUP-73.md) | Moduli, uscite e circolari su carta: scansioni e regole | media | — |
| [FUP-74](tasks/FUP-74.md) | Rendiconto precompilato: fonti nella nuova voce e date ripetute | media | — |
| [FUP-75](tasks/FUP-75.md) | Foglio dei flussi ibridi: colonne comuni della data e di chi firma | facile | — |
| [FUP-76](tasks/FUP-76.md) | Ore di assenza per materia: che cosa conta | media | — |
| [FUP-77](tasks/FUP-77.md) | Resoconti delle sedute: connettori automatici opzionali (TODO differito) | difficile | — |
| [FUP-78](tasks/FUP-78.md) | Resoconti delle sedute: alias espliciti e note sulle anomalie | difficile | — |

## P1

| ID | Scheda | Livello | Chi |
|----|--------|---------|-----|
| [DOC-27](tasks/DOC-27.md) | Cambiare nome, descrizione e dove si applica un modello in uso | difficile | — |
| [TOOL-3](tasks/TOOL-3.md) | La pagina «Strumenti» del registro | media | — |
| [TOOL-5](tasks/TOOL-5.md) | «Supplenze» manda proposte di supplenza al registro | difficile | — |
| [TOOL-6](tasks/TOOL-6.md) | Chi può collegare uno strumento: decidere ruolo per ruolo | umano | — (serve una decisione dell'umano) |
| [TOOL-7](tasks/TOOL-7.md) | «Verifica» dentro il registro: voti scritti o proposte? | umano | — (serve una decisione dell'umano) |
| [TOOL-8](tasks/TOOL-8.md) | Aggiornare Next.js oltre la 16.4.2 (avviso di sicurezza) | umano | — (l'aggiornamento lo decide l'umano) |
| [TOOL-48](tasks/TOOL-48.md) | Registro: il cassetto del docente (prove, lezioni, appunti, mappe), con versioni e ritiro (dentro il registro) | difficile | — |
| [TOOL-49](tasks/TOOL-49.md) | «Verifica» dentro il registro salva nel registro: elenco, cartelle, duplica, niente Drive (dentro il registro) | difficile | — |
| [TOOL-50](tasks/TOOL-50.md) | «Verifica» dentro il registro: le immagini come allegati del registro (dentro il registro) | difficile | — |
| [TOOL-51](tasks/TOOL-51.md) | «Verifica» dentro il registro: caricare le prove vecchie nell'archivio (dentro il registro) | media | — |
| [TOOL-19](tasks/TOOL-19.md) | «Verifica»: aprire le prove del vecchio strumento (entrambi) | difficile | — |
| [TOOL-20](tasks/TOOL-20.md) | «Verifica»: i tipi di esercizio completi come nel vecchio strumento (entrambi) | difficile | — |
| [TOOL-21](tasks/TOOL-21.md) | «Verifica»: tabella da completare, frasi, brano con le righe numerate, piano cartesiano (entrambi) | difficile | — |
| [TOOL-22](tasks/TOOL-22.md) | «Verifica»: immagini negli esercizi, numeri sulla figura, abbina sulla figura, galleria (entrambi) | difficile | — |
| [TOOL-23](tasks/TOOL-23.md) | «Verifica»: parte scritta, traccia del docente, esclusa e «in alternativa» su ogni esercizio (entrambi) | media | — |
| [TOOL-24](tasks/TOOL-24.md) | «Verifica»: PDP e semplificata decise dal docente, non fisse nel codice (entrambi) | difficile | — |
| [TOOL-25](tasks/TOOL-25.md) | «Verifica»: griglie di valutazione per criteri (entrambi) | difficile | — |
| [TOOL-26](tasks/TOOL-26.md) | «Verifica»: il foglio che sta nelle pagine, con l'intestazione e il piede del vecchio (entrambi) | difficile | — |
| [TOOL-27](tasks/TOOL-27.md) | «Verifica»: i gesti del compositore (annulla, scorciatoie, inserisci, trascina) (entrambi) | media | — |
| [TOOL-28](tasks/TOOL-28.md) | «Verifica»: scrivere sul foglio, con le formule in ogni campo e sul telefono (entrambi) | difficile | — |
| [TOOL-29](tasks/TOOL-29.md) | «Verifica»: «Correggi» e «Manda al registro» come nel vecchio strumento (entrambi) | media | — |
| [TOOL-52](tasks/TOOL-52.md) | «Supplenze» dentro il registro: il cruscotto del registro o lo strumento con la sessione? (dentro il registro) | umano | — (serve una decisione dell'umano) |
| [TOOL-12](tasks/TOOL-12.md) | Un solo giro del cruscotto delle supplenze: l'API chiama `coverDay()` (entrambi) | difficile | — |
| [TOOL-39](tasks/TOOL-39.md) | «Supplenze»: compresenze e lezioni su più classi nell'orario dello strumento (entrambi) | difficile | — |
| [TOOL-40](tasks/TOOL-40.md) | Supplenze: i candidati come nel vecchio strumento (compresenze, chi è già in classe, chi è in servizio) (entrambi) | difficile | — |
| [TOOL-41](tasks/TOOL-41.md) | «Supplenze»: l'assente in due tasti, e solo i nomi del plesso (entrambi) | media | — |
| [TOOL-42](tasks/TOOL-42.md) | Registro: l'assente dell'ultimo minuto dal cruscotto delle supplenze (dentro il registro) | difficile | — |
| [TOOL-43](tasks/TOOL-43.md) | «Supplenze»: assenze e uscite su più giorni, e il calendario del mese (entrambi) | difficile | — |
| [TOOL-44](tasks/TOOL-44.md) | «Supplenze»: «Copia» e «Chi è disponibile, ora per ora» completi (entrambi) | media | — |
| [TOOL-45](tasks/TOOL-45.md) | «Supplenze»: «Cerca un docente», monte ore e l'orario caricato in testa (entrambi) | media | — |
| [LEZ-20](tasks/LEZ-20.md) | «Lezioni»: il pacchetto puro prima di TOOL-48, o TOOL-48 prima? (entrambi) | umano | — (serve una decisione dell'umano) |
| [LEZ-22](tasks/LEZ-22.md) | «Lezioni»: come si chiama nell'interfaccia? (entrambi) | umano | — (serve una decisione dell'umano) |
| [LEZ-23](tasks/LEZ-23.md) | «Lezioni»: di chi sono i controlli, e serve il dipartimento? (entrambi) | umano | — (serve una decisione dell'umano) |
| [LEZ-24](tasks/LEZ-24.md) | «Lezioni»: le regole personali del docente di arthistory (entrambi) | umano | — (serve una decisione dell'umano) |
| [LEZ-25](tasks/LEZ-25.md) | «Lezioni»: art. 70-bis e tavole del libro, chi conferma la base legale? (dentro il registro) | umano | — (serve una decisione dell'umano) |
| [LEZ-26](tasks/LEZ-26.md) | «Lezioni»: i crediti in fondo bastano al docente? (entrambi) | umano | — (serve una decisione dell'umano) |
| [LEZ-27](tasks/LEZ-27.md) | «Lezioni»: arthistory resta viva accanto al registro? (entrambi) | umano | — (serve una decisione dell'umano) |
| [LEZ-32](tasks/LEZ-32.md) | «Lezioni»: le immagini di Commons si copiano sempre? (dentro il registro) | umano | — (serve una decisione dell'umano) |
| [LEZ-1](tasks/LEZ-1.md) | «Lezioni»: il pacchetto `lesson-deck`, modello e file v1 (entrambi) | media | — |
| [LEZ-2](tasks/LEZ-2.md) | «Lezioni»: la proiezione toglie le note, per tipo (entrambi) | facile | — |
| [LEZ-3](tasks/LEZ-3.md) | «Lezioni»: i controlli come dati, i preset e le regole del docente (entrambi) | media | — |
| [LEZ-4](tasks/LEZ-4.md) | «Lezioni»: forma canonica, differenze e unione per slide (entrambi) | media | — |
| [LEZ-5](tasks/LEZ-5.md) | «Lezioni»: i messaggi fra Regia e proiezione, un riduttore puro (entrambi) | facile | — |
| [LEZ-6](tasks/LEZ-6.md) | Registro: il genere `lesson_deck` nell'archivio del docente (dentro il registro) | difficile | — |
| [LEZ-7](tasks/LEZ-7.md) | «Lezioni»: l'app dentro il registro, elenco, apri, salva, unisci (dentro il registro) | media | — |
| [LEZ-8](tasks/LEZ-8.md) | «Lezioni»: la tela della proiezione, adattamento e temi (entrambi) | media | — |
| [LEZ-9](tasks/LEZ-9.md) | «Lezioni»: la Regia, muro, poi e i riquadri del gobbo (entrambi) | media | — |
| [LEZ-10](tasks/LEZ-10.md) | «Lezioni»: i comandi della Regia, accessibili (entrambi) | media | — |
| [LEZ-11](tasks/LEZ-11.md) | «Lezioni»: l'editor, una slide per volta (entrambi) | difficile | — |
| [LEZ-12](tasks/LEZ-12.md) | «Lezioni»: le immagini come allegati, Commons e i crediti (dentro il registro) | media | — |
| [LEZ-13](tasks/LEZ-13.md) | «Lezioni»: dispensa, scaletta e foglio delle risposte (entrambi) | facile | — |
| [LEZ-14](tasks/LEZ-14.md) | «Lezioni»: il controllo da riga di comando e i comandi per gli agenti (entrambi) | facile | — |
| [REG-17](tasks/REG-17.md) | Firma della lezione completa: compresenze, sostegno, attività, alla pari con ClasseViva | difficile | — |
| [GRP-1](tasks/GRP-1.md) | Gruppi di lingua e registri dei corsi, in pochi tocchi | difficile | — |
| [UI-4](tasks/UI-4.md) | «Appello»: un tasto che sa dove sei adesso | media | — |
| [UI-3](tasks/UI-3.md) | Lo studente a portata di clic, senza lasciare la pagina | media | — |
| [DID-1](tasks/DID-1.md) | Materiali per la didattica e chi li ha aperti | difficile | — |
| [AUTH-1](tasks/AUTH-1.md) | Prova completa SPID/CIE con iam-proxy-italia | umano | — (serve l'umano: 5-7 GB di disco e una riga in `/etc/hosts` con `sudo`) |
| [AUTH-4](tasks/AUTH-4.md) | Adesione SPID e federazione CIE | umano | — (serve l'umano) |
| [AUTH-7](tasks/AUTH-7.md) | Nomina del dirigente senza un dirigente uscente | umano | — (serve l'umano: amministrazione della piattaforma) |
| [REG-8](tasks/REG-8.md) | Provvedimenti: Statuto vigente dopo la L. 150/2024 | umano | — (serve un esperto: il testo vigente dello Statuto) |
| [ADM-1](tasks/ADM-1.md) | Un DSGA rilegge i flussi della segreteria digitale | umano | — (serve l'umano: un DSGA) |
| [ORA-7](tasks/ORA-7.md) | Generatore dell'orario per chi usa Argo o Spaggiari: importa ed esporta | difficile | — (all'umano: file di esempio e contatti con Argo e Spaggiari) |
| [INT-1](tasks/INT-1.md) | Interoperabilità con SIDI, NoiPA e PDND: cosa esiste davvero | umano | — (serve l'umano: credenziali e contatti) |
| [PLAN-7](tasks/PLAN-7.md) | Tempi di conservazione dei piani e dei loro allegati | umano | — (serve l'umano con il DPO) |
| [PAG-1](tasks/PAG-1.md) | Adesione a pagoPA | umano | — (serve l'umano) |
| [PAG-2](tasks/PAG-2.md) | Driver vero di `PaymentGateway` | difficile | — |
| [PROT-8](tasks/PROT-8.md) | Driver PEC vero (IMAP e SMTP del gestore) | umano | — |
| [DOC-5](tasks/DOC-5.md) | Il percorso del documento lo sceglie la scuola: approvazione, delibera, protocollo, albo | difficile | — |
| [DOC-6](tasks/DOC-6.md) | Documenti su carta: stampa, consegna su carta e scansione | media | — |
| [DOC-7](tasks/DOC-7.md) | Il documento in PDF, DOCX e ODT | media | — |
| [DOC-8](tasks/DOC-8.md) | Programma svolto completo e presa visione dei rappresentanti | media | — |
| [DOC-9](tasks/DOC-9.md) | Piano di lavoro precompilato | media | — |
| [DOC-10](tasks/DOC-10.md) | Relazione finale, relazione del coordinatore e documento del 15 maggio a parti | media | — |
| [DOC-12](tasks/DOC-12.md) | Progetti del PTOF: scheda iniziale, budget e collegamento al MOF | difficile | — |
| [DOC-13](tasks/DOC-13.md) | Uscite: richiesta completa, delibera e approvazione | difficile | — |
| [DOC-14](tasks/DOC-14.md) | Uscite: nomina degli accompagnatori e relazione a consuntivo | media | — |
| [DOC-16](tasks/DOC-16.md) | Il catalogo dei modelli della scuola al posto della «modulistica» | media | — |
| [DOC-18](tasks/DOC-18.md) | I modelli iniziali che il registro offre a ogni scuola | media | — |
| [DOC-22](tasks/DOC-22.md) | Verificare norme e scadenze citate nei modelli dei documenti | umano | — |
| [DOC-23](tasks/DOC-23.md) | Un docente e una segreteria didattica provano i modelli iniziali | umano | — |
| [DOC-24](tasks/DOC-24.md) | Progetti: presenze, relazione finale, rendiconto e monitoraggio | media | — |
| [DOC-25](tasks/DOC-25.md) | Uscite: piano annuale delle uscite | media | — |
| [DOC-26](tasks/DOC-26.md) | Promemoria e avvisi delle consegne dei documenti | media | — |
| [ORD-4](tasks/ORD-4.md) | Il nome della classe e l'import secondo l'ordine | media | — |
| [ORD-5](tasks/ORD-5.md) | Togliere dalle schermate ciò che vale solo per le superiori | media | — |
| [ORD-6](tasks/ORD-6.md) | Validità dell'anno e ore obbligatorie secondo l'ordine | difficile | — |
| [ORD-7](tasks/ORD-7.md) | Passaggio d'anno per ordine e continuità fra ordini dello stesso istituto | difficile | — |
| [ORD-11](tasks/ORD-11.md) | Il documento di valutazione di ogni ordine | media | — |
| [ORD-12](tasks/ORD-12.md) | Esame del primo ciclo: ammissione e voto di ammissione | difficile | — |
| [ORD-13](tasks/ORD-13.md) | Esame del primo ciclo: commissione, prove, colloquio e calendario | difficile | — |
| [ORD-14](tasks/ORD-14.md) | Consiglio di orientamento della terza media | media | — |
| [ORD-15](tasks/ORD-15.md) | Certificazione delle competenze di fine primaria e fine primo ciclo | media | — |
| [ORD-16](tasks/ORD-16.md) | Organi collegiali di ogni ordine: interclasse, intersezione, team | difficile | — |
| [ORD-17](tasks/ORD-17.md) | Account degli alunni secondo l'età e l'ordine; uscita autonoma | difficile | — |
| [ORD-18](tasks/ORD-18.md) | Primaria: team dei contitolari, tempo scuola e compresenze | difficile | — |
| [ORD-19](tasks/ORD-19.md) | Mensa: presenze al pasto, conteggio per il comune, diete | difficile | — |
| [ORD-20](tasks/ORD-20.md) | Registro di sezione dell'infanzia | difficile | — |
| [ORD-25](tasks/ORD-25.md) | Calendario e giorni di lezione per ordine o plesso | difficile | — |
| [ORD-28](tasks/ORD-28.md) | I modelli di documento seguono l'ordine della classe | media | — |
| [ORD-29](tasks/ORD-29.md) | Istituto comprensivo: un registro, più ordini | media | — |
| [ORD-31](tasks/ORD-31.md) | Esame del primo ciclo: voto finale, lode, alunni con PEI o PDP, verbali | difficile | — |
| [ORD-33](tasks/ORD-33.md) | La schermata dei parametri per ordine di scuola | media | — |
| [A11Y-7](tasks/A11Y-7.md) | Il focus non si perde dopo le azioni | media | — |
| [A11Y-10](tasks/A11Y-10.md) | Conferma prima degli atti irreversibili e degli avvisi pagoPA | media | — |
| [A11Y-12](tasks/A11Y-12.md) | Niente informazioni affidate al solo colore | facile | — |
| [A11Y-13](tasks/A11Y-13.md) | Nomi accessibili ed etichette coerenti | facile | — |
| [A11Y-14](tasks/A11Y-14.md) | Messaggi di stato annunciati e modulo MAD | facile | — |
| [A11Y-17](tasks/A11Y-17.md) | Il controllo automatico copre tutto e fallisce davvero | media | — |
| [SEC-3](tasks/SEC-3.md) | Limiti ai tentativi di accesso e fiducia nel proxy | difficile | — |
| [SEC-4](tasks/SEC-4.md) | Secondo fattore per il personale | difficile | — |
| [SEC-5](tasks/SEC-5.md) | Durata delle sessioni e uscita da tutti i dispositivi | media | — |
| [SEC-6](tasks/SEC-6.md) | Solo gli endpoint di Better Auth che servono | media | — |
| [SEC-7](tasks/SEC-7.md) | Gli atti dei docenti e del consiglio non sono della segreteria | difficile | — |
| [SEC-8](tasks/SEC-8.md) | Nessun oracolo di identità tra scuole | difficile | — |
| [SEC-9](tasks/SEC-9.md) | Anagrafe e assenze solo a chi serve | media | — |
| [SEC-10](tasks/SEC-10.md) | Ogni lettura di dati particolari in `audit_log` | media | — |
| [SEC-11](tasks/SEC-11.md) | Consultare `audit_log` e registrare gli accessi | media | — |
| [SEC-12](tasks/SEC-12.md) | Il modulo MAD pubblico: file, duplicati, tetti | media | — |
| [SEC-13](tasks/SEC-13.md) | Intestazioni di sicurezza su web e API | facile | — |
| [SEC-17](tasks/SEC-17.md) | Configurazione di produzione che fallisce subito | facile | — |
| [SEC-22](tasks/SEC-22.md) | Verifiche fuori dal repository: produzione, intrusione, ACN | umano | — |

## P2

| ID | Scheda | Livello | Chi |
|----|--------|---------|-----|
| [TOOL-9](tasks/TOOL-9.md) | `GET /client/me` e il registro delle azioni: una riga per ogni apertura? | media | — |
| [TOOL-10](tasks/TOOL-10.md) | Le fasce del voto della scuola nel registro, lette da «Verifica» | difficile | — |
| [TOOL-11](tasks/TOOL-11.md) | «Verifica»: allegare la prova da fuori e i gruppi di studio | difficile | — |
| [TOOL-13](tasks/TOOL-13.md) | «Orario»: ritocchi del generatore | media | — |
| [TOOL-14](tasks/TOOL-14.md) | Gli strumenti importano il dominio senza percorsi interni | media | — |
| [TOOL-15](tasks/TOOL-15.md) | Salvare nel Google Drive con un client vero | umano | — (serve l'umano: un client OAuth di Google) |
| [TOOL-18](tasks/TOOL-18.md) | «Verifica»: l'archivio delle prove, non una prova per volta (da solo) | difficile | — |
| [TOOL-30](tasks/TOOL-30.md) | «Verifica»: le impostazioni del docente e la banca «Da un'altra prova» (entrambi) | media | — |
| [TOOL-31](tasks/TOOL-31.md) | «Verifica»: la prova alla LIM (entrambi) | media | — |
| [TOOL-32](tasks/TOOL-32.md) | Strumenti: esportare in Word, risalvare lo stesso file sul disco, condividere (entrambi) | media | — |
| [TOOL-35](tasks/TOOL-35.md) | «Verifica»: le segnalazioni dei docenti come issue di GitHub? (entrambi) | umano | — (serve una decisione dell'umano) |
| [TOOL-53](tasks/TOOL-53.md) | «Verifica» dentro il registro: la prova legata al programma, su proposta e con la conferma del docente (dentro il registro) | difficile | — |
| [TOOL-54](tasks/TOOL-54.md) | «Crea i moduli»: la prova da compilare in linea, o le unità del programma? (dentro il registro) | umano | — (serve una decisione dell'umano) |
| [TOOL-55](tasks/TOOL-55.md) | Importare un PDF o una presentazione nella Didattica e farne una bozza di prova (dentro il registro) | difficile | — |
| [TOOL-36](tasks/TOOL-36.md) | «Supplenze»: importare l'orario dei docenti in PDF di Spaggiari (da solo) | difficile | — |
| [TOOL-37](tasks/TOOL-37.md) | «Supplenze»: importare la griglia settimanale (Excel, Google Fogli, link) (da solo) | difficile | — |
| [TOOL-38](tasks/TOOL-38.md) | «Supplenze»: il tabellone del sostegno, plesso per plesso (da solo) | difficile | — |
| [TOOL-46](tasks/TOOL-46.md) | «Supplenze»: l'orario cifrato con una password? (da solo) | umano | — (serve una decisione dell'umano) |
| [TOOL-47](tasks/TOOL-47.md) | «Supplenze» in più persone senza il registro: un calendario condiviso? (da solo) | umano | — (serve una decisione dell'umano) |
| [PROT-9](tasks/PROT-9.md) | Invio automatico del registro giornaliero in conservazione | media | — |
| [STO-1](tasks/STO-1.md) | Fornitore S3 in UE per gli allegati | umano | — (serve l'umano: la scelta del fornitore in UE) |
| [MOB-1](tasks/MOB-1.md) | App Capacitor iOS/Android | media | — |
| [PUB-1](tasks/PUB-1.md) | `publiccode.yml` completo e Developers Italia | umano | — (fatta in parte l'8/11: serve il repository pubblico, poi validatore e catalogo) |
| [TS-1](tasks/TS-1.md) | TypeScript 7 | media | — |
| [DOC-11](tasks/DOC-11.md) | Programmazione di team della primaria e di sezione dell'infanzia | media | — |
| [DOC-15](tasks/DOC-15.md) | Un modulo compilabile da un collegamento, per chi non ha un account | difficile | — |
| [DOC-17](tasks/DOC-17.md) | Importare un .docx della scuola come punto di partenza di un modello | difficile | — |
| [DOC-19](tasks/DOC-19.md) | Richieste e segnalazioni ordinarie come modelli: acquisti, guasti, esperti esterni | media | — |
| [DOC-20](tasks/DOC-20.md) | Segnalazioni riservate: infortunio, bullismo, disagio | difficile | — |
| [DOC-21](tasks/DOC-21.md) | Bozza delle parti descrittive proposta dall'AI, senza nomi | difficile | — |
| [ORD-21](tasks/ORD-21.md) | Infanzia: osservazioni, profilo in uscita e scheda di passaggio | media | — |
| [ORD-22](tasks/ORD-22.md) | Infanzia: obbligo vaccinale come requisito d'accesso | difficile | — |
| [ORD-23](tasks/ORD-23.md) | CPIA: periodi didattici, gruppi di livello e iscrizioni durante l'anno | difficile | — |
| [ORD-24](tasks/ORD-24.md) | CPIA: il Patto formativo individuale | difficile | — |
| [ORD-26](tasks/ORD-26.md) | Libri di testo per ordine: tetti di spesa e cedole librarie | media | — |
| [ORD-27](tasks/ORD-27.md) | Disciplina e uscite secondo l'ordine | difficile | — |
| [ORD-32](tasks/ORD-32.md) | Esame del primo ciclo: i candidati privatisti | media | — |
| [A11Y-18](tasks/A11Y-18.md) | Stampa con il tema scuro e lingua delle email | facile | — |
| [SEC-14](tasks/SEC-14.md) | Nessuno timbra né accredita ore per sé | facile | — |
| [SEC-15](tasks/SEC-15.md) | Trigger di annullamento su `textbook_cap_motivations` | facile | — |
| [SEC-16](tasks/SEC-16.md) | Strumenti esterni: ambiti, revoca, attribuzione | media | — |
| [SEC-18](tasks/SEC-18.md) | File: archivi Office veri, storage fuori dal repository | media | — |
| [SEC-19](tasks/SEC-19.md) | Dipendenze, CI e contenitori | facile | — |
| [SEC-20](tasks/SEC-20.md) | Uscire revoca le notifiche push del dispositivo | facile | — |
| [SEC-21](tasks/SEC-21.md) | Esportazione dei dati e tempi di conservazione | difficile | — |
| [LEZ-15](tasks/LEZ-15.md) | «Lezioni»: leggere le bozze di arthistory (entrambi) | media | — |
| [LEZ-16](tasks/LEZ-16.md) | «Lezioni»: il piano di arthistory, programma e profilo del docente (entrambi) | facile | — |
| [LEZ-17](tasks/LEZ-17.md) | «Lezioni» da solo: browser, file e Drive (da solo) | media | — |
| [LEZ-18](tasks/LEZ-18.md) | «Lezioni»: «Segna l'argomento» dalla Regia, e dove siamo arrivati (dentro il registro) | difficile | — |
| [LEZ-19](tasks/LEZ-19.md) | «Lezioni»: la vista degli studenti come materiale della Didattica (dentro il registro) | media | — |
| [LEZ-28](tasks/LEZ-28.md) | «Lezioni»: il testo di studio nella vista degli studenti (dentro il registro) | umano | — (serve una decisione dell'umano) |
| [LEZ-29](tasks/LEZ-29.md) | «Lezioni»: chi legge una presentazione oltre l'autore? (dentro il registro) | umano | — (serve una decisione dell'umano) |
| [LEZ-30](tasks/LEZ-30.md) | «Lezioni»: legare l'ora alla presentazione, basta «versione usata»? (dentro il registro) | umano | — (serve una decisione dell'umano) |
| [LEZ-31](tasks/LEZ-31.md) | «Lezioni»: modelli di scheda e preset per altre materie e ordini, chi li scrive? (entrambi) | umano | — (serve una decisione dell'umano) |
| [LEZ-33](tasks/LEZ-33.md) | «Lezioni»: il racconto, la voce del browser e le pause (entrambi) | media | — |
| [LEZ-35](tasks/LEZ-35.md) | «Lezioni»: la lezione rapida a scorrimento (entrambi) | media | — |
| [LEZ-36](tasks/LEZ-36.md) | «Lezioni»: esportare in PPTX, senza note (entrambi) | media | — |
| [LEZ-38](tasks/LEZ-38.md) | «Lezioni»: un PDF o una presentazione in bozza di lezione (dentro il registro) | difficile | — |
| [LEZ-39](tasks/LEZ-39.md) | «Lezioni»: le regole della scuola e la schermata dei parametri (dentro il registro) | media | — |
| [LEZ-40](tasks/LEZ-40.md) | La mappa dei concetti: un genere del cassetto, da sola o dentro una lezione (entrambi) | media | — |
| [LEZ-41](tasks/LEZ-41.md) | «Lezioni»: l'AI propone le pause e il parlato (dentro il registro) | difficile | — |
| [TOOL-56](tasks/TOOL-56.md) | Il cassetto: appunti del docente (dentro il registro) | media | — |
| [TOOL-57](tasks/TOOL-57.md) | Appunti sugli studenti: dove e con quali regole? (dentro il registro) | umano | — (serve una decisione dell'umano) |
| [TOOL-33](tasks/TOOL-33.md) | «Verifica»: i giochi di ripasso (motore, elenco, editor, tabellone a squadre) (entrambi) — messa da parte dall'umano il 21/11 | difficile | — |
| [TOOL-34](tasks/TOOL-34.md) | «Verifica»: platform, linea del tempo ed escape room (entrambi) — messa da parte dall'umano il 21/11 | difficile | — |
| [LEZ-34](tasks/LEZ-34.md) | «Lezioni»: i tre giochi sulla slide (due carte, linea del tempo, punti) (entrambi) — messa da parte dall'umano il 21/11 | media | — |
| [LEZ-37](tasks/LEZ-37.md) | «Lezioni»: dalle pause un mazzo di ripasso di «Verifica» (dentro il registro) — messa da parte dall'umano il 21/11 | media | — |

## Chiuse

| Voce                                                                                                                                                                                              | Data       |
|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------|
| PWA-1: Icone PNG 192/512 per l'installazione                                                                                                                                                      | 2026-10-21 |
| Monorepo, livelli, RLS, audit, health, PWA                                                                                                                                                        | 2026-10-17 |
| Modello dati completo del registro core con RLS, atti immutabili, validità dell'anno                                                                                                              | 2026-10-19 |
| Accesso con password, struttura SPID/CIE, metodi per ruolo, contesto scuola per richiesta                                                                                                         | 2026-10-19 |
| Endpoint del registro core e webapp per docenti e famiglie                                                                                                                                        | 2026-10-20 |
| API: cruscotto del docente, agenda e verifiche, comunicazioni con presa visione, colloqui, orario, scrutini e crediti, PEI/PDP                                                                    | 2026-10-20 |
| Firme con ruolo, supplenze autorizzate, compiti con data di consegna                                                                                                                              | 2026-10-20 |
| Ritardi e uscite con ora effettiva e autorizzazione; orario delle ore; minuti ricavati                                                                                                            | 2026-10-20 |
| Fuori classe ma presente; appello dell'ora                                                                                                                                                        | 2026-10-20 |
| Scelta sulla religione, esoneri, permessi permanenti                                                                                                                                              | 2026-10-20 |
| Annotazioni del registro di classe, comunicazioni lette in classe                                                                                                                                 | 2026-10-20 |
| Provvedimenti disciplinari con organo, tipo, date, note collegate, visibilità ristretta                                                                                                           | 2026-10-20 |
| Ore di Educazione civica e orientamento dalle lezioni; ore di PCTO per studente                                                                                                                   | 2026-10-20 |
| Lista di evacuazione; note sanitarie ristrette con lettura registrata                                                                                                                             | 2026-10-20 |
| Misure compensative e dispensative strutturate nel PEI/PDP, elenco per i docenti                                                                                                                  | 2026-10-20 |
| Calendario scolastico: festività, chiusure per scuola/plesso/classe, monte ore e cruscotto che ne tengono conto                                                                                   | 2026-10-21 |
| Esiti dello scrutinio finale, carenze, recupero e settembre, tabellone, pagella (dati), verbale, coordinatore per classe                                                                          | 2026-10-21 |
| Corsi di recupero, sportelli e potenziamento con iscrizioni, presenze ed esito, collegati alle carenze                                                                                            | 2026-10-21 |
| Più tutori, tutore escluso dal giudice, studenti maggiorenni, deleghe al ritiro                                                                                                                   | 2026-10-21 |
| Moduli e consensi con risposta, versione, scadenza, stato per classe, collegati alle comunicazioni                                                                                                | 2026-10-21 |
| Uscite didattiche e viaggi d'istruzione con partecipanti, accompagnatori, autorizzazioni, effetto su presenze e firme                                                                             | 2026-10-21 |
| Assenze del personale, ore scoperte, cruscotto delle supplenze con banca delle ore, supplenze nel cruscotto                                                                                       | 2026-10-21 |
| Messaggi tra docente e famiglia con presa visione, orari della scuola, segnalazione alla dirigenza                                                                                                | 2026-10-21 |
| Notifiche: outbox degli eventi e preferenze per utente e canale (consegna ancora da fare)                                                                                                         | 2026-10-21 |
| Allegati con storage locale e S3, tipo vero del file, permessi dell'atto collegato                                                                                                                | 2026-10-21 |
| Documenti del docente e del consiglio di classe in versioni con stato (piano di lavoro, programma svolto, relazione finale, 15 maggio)                                                            | 2026-10-21 |
| Organi collegiali: convocazioni, componenti con i rappresentanti, presenze, verbali approvati, registro degli eletti                                                                              | 2026-10-21 |
| Segreteria: storico delle iscrizioni, trasferimenti, ritiri, cambi di classe, passaggio al nuovo anno, importazioni ed esportazioni CSV                                                           | 2026-10-21 |
| Statistiche e allarmi: assenze rispetto al limite, rischio di dispersione, distribuzione dei voti, ore non firmate per docente                                                                    | 2026-10-21 |
| Prenotazione di aule e risorse con conflitti rifiutati dal database                                                                                                                               | 2026-10-21 |
| Libri di testo: adozioni e conferme con ISBN validato, decise dal collegio                                                                                                                        | 2026-10-21 |
| Certificazione delle competenze di fine biennio con modello configurabile                                                                                                                         | 2026-10-21 |
| Ruoli del personale (ATA, collaboratore del DS, referenti) con capacità per ruolo e `GET /me/permissions`                                                                                         | 2026-10-21 |
| Circolari numerate per anno con bozza, firma del DS, presa visione con scadenza, adesione allo sciopero e destinatari per plesso                                                                  | 2026-10-21 |
| PFI con tutor, GLO con verbale, approvazione e firma della famiglia di PEI/PDP/PFI, versione in vigore approvata, scadenze di legge parametriche con elenco per presidenza e referente inclusione | 2026-10-21 |
| Collegio dei docenti e consiglio d'istituto: delibere numerate con numero legale e votazione palese, collegate agli atti che autorizzano                                                          | 2026-10-21 |
| Protocollo informatico con titolario, impronta del documento, annullamento autorizzato e registro giornaliero                                                                                     | 2026-10-21 |
| Albo online con periodo di pubblicazione e archivio storico, Amministrazione trasparente a sezioni, pagine pubbliche senza accesso                                                                | 2026-10-21 |
| Sportello del personale: ferie, permessi, congedi, malattia e scioperi con protocollo automatico, decisione di DS o DSGA, assenze e banca delle ore generate                                      | 2026-10-21 |
| Pagamenti pagoPA: avvisi per studente, classe o partecipanti di un'uscita, interfaccia verso il partner con driver finto, pagamento simulato, annullamento e stato per classe                     | 2026-10-21 |
| Verifiche: limiti della scuola cambiati dall'API dalla presidenza, con la delibera (`POST /school/assessment-limits`)                                                                             | 2026-10-21 |
| Ruoli di dirigenza e DSGA assegnati solo dal dirigente                                                                                                                                            | 2026-10-21 |
| Interfaccia web completa: cruscotto, registro di classe, voti, agenda, comunicazioni, colloqui, orario, scrutini, PEI/PDP, segreteria, famiglie e studenti, ⌘K, evacuazione | 2026-10-21 |
| Test end-to-end della webapp con Playwright e axe (manca solo la CI) | 2026-10-21 |
| Formato degli errori uniforme con `requestId` UUID e `x-request-id`, codici stabili per gli errori HTTP (API-1) | 2026-10-21 |
| Un ufficio assegna solo i ruoli di cui ha i poteri, nessuno a sé stesso (RUO-3, revisione di sicurezza) | 2026-10-21 |
| Log in JSON con `requestId` e modello di rotta, senza dati personali (API-2) | 2026-10-21 |
| Pagine pubbliche leggibili da ogni sito senza credenziali, 429 oltre `PUBLIC_RATE_LIMIT` (ALBO-1, ALBO-2) | 2026-10-21 |
| Comunicazioni inviate da me (`GET /me/communications/sent`), vista «Inviate» nella webapp (WEBAPI-1) | 2026-10-21 |
| Tutori di uno studente nella scheda della segreteria (`GET /students/:id/guardians`, già nell'API) (WEBAPI-2) | 2026-10-21 |
| Collegare uno studente al suo account (`POST /students/:id/account`), anche dalla scheda della segreteria (WEBAPI-3) | 2026-10-21 |
| Argomenti e compiti delle lezioni per famiglie e studenti (`GET /students/:id/lessons`), nella giornata della famiglia (WEBAPI-4) | 2026-10-21 |
| Classe dello studente in `GET /me/students`, mostrata alla famiglia (WEBAPI-5) | 2026-10-21 |
| Maggiore età e diritto di giustificare in `GET /me/students` (WEBAPI-9) | 2026-10-21 |
| Orario e agenda del docente su tutte le classi (`GET /me/timetable`, `GET /me/agenda`) (WEBAPI-8) | 2026-10-21 |
| Soglia della sufficienza delle medie per scuola (`pass_mark`, `POST /school/grade-settings`) nel cruscotto (CAL-8) | 2026-10-21 |
| Medie per periodo e statistiche di classe (`GET /classes/:id/averages`) (WEBAPI-7) | 2026-10-21 |
| Media della classe e materie sotto la soglia calcolate dall'API (WEBAPI-10) | 2026-10-21 |
| Cruscotto della segreteria (`GET /office/today`): ore non firmate di ieri, giustificazioni in ritardo, genitori mai entrati, classi senza coordinatore (WEBAPI-6) | 2026-10-21 |
| Dati particolari solo con la capacità `students.special` (mai il DSGA) (SEC-1) | 2026-10-21 |
| Letture rifiutate di note sanitarie e piani registrate in `audit_log` (`SchoolActions.recordingRefusal`) (REG-16) | 2026-10-21 |
| Segnale «c'è una nota sanitaria» nella lista di evacuazione, senza il contenuto (REG-15) | 2026-10-21 |
| Token di sessione solo nel cookie `HttpOnly`, mai nei corpi di `/api/auth/*` (AUTH-5) | 2026-10-21 |
| Metodi di accesso della scuola dall'API: password tolta a dei ruoli del personale (`POST /school/sign-in-settings`) (CAL-7) | 2026-10-21 |
| Arrotondamento delle proposte e carenze massime dall'API (`/school/scrutiny-settings`) (CAL-3) | 2026-10-21 |
| Soglie di rischio delle statistiche per scuola (`/school/risk-settings`) (CAL-4) | 2026-10-21 |
| Preavviso delle convocazioni e studenti per accompagnatore dall'API (`/school/organisation-settings`) (CAL-5) | 2026-10-21 |
| Ore annue di Educazione civica e orientamento per scuola (`/school/hours-settings`) (REG-11) | 2026-10-21 |
| Valore di «+» e «-» dall'API (`/school/grade-scale-settings`), solo per i voti nuovi (CAL-6) | 2026-10-21 |
| Numero legale e parità degli organi come regole della scuola (`/school/deliberation-settings`) (DEL-3) | 2026-10-21 |
| Limiti del CCNL come parametri della scuola (`/school/staff-leave-settings`) (PERS-3) | 2026-10-21 |
| Registrazioni di protocollo riservate (DS, DSGA, chi registra e chi è indicato), domande del personale riservate (PROT-6) | 2026-10-21 |
| Codice fiscale dello studente aggiunto o corretto (`POST /students/:id/tax-code`), valore vecchio e motivo in `audit_log` (SEG-4) | 2026-10-21 |
| SPID/CIE collegato alla persona per codice fiscale, nessun accesso a identità sconosciute (`matchIdentity`) (AUTH-2) | 2026-10-21 |
| Passaggio di consegne tra dirigenti (`POST /school/principal-handover`); la reggenza senza uscente è AUTH-7 (AUTH-6) | 2026-10-21 |
| Uscita anticipata collegata alla delega usata (`pickupDelegationId`), solo deleghe valide dello studente (REG-2) | 2026-10-21 |
| Atto dell'albo dal documento già protocollato, stessa impronta, senza ricaricarlo (ALBO-4) | 2026-10-21 |
| Delibera approvata all'albo in un passo, una volta (`POST /albo/deliberations/:id`) (DEL-4) | 2026-10-21 |
| Chi deve un PEI o un PDP prima di averne una versione (`student_plan_needs`, `POST /students/:id/plan-needs`) (PLAN-3) | 2026-10-21 |
| Giorni di lezione aggiuntivi (`calendar_extra_days`, `POST /calendar-extra-days`) nel calendario, nel monte ore e nel cruscotto (CAL-1) | 2026-10-21 |
| Monte minimo PCTO per tipo di istituto (`courses.pcto_track`, `requiredMinutes`) (REG-13) | 2026-10-21 |
| Orientamento extracurricolare nelle classi I e II (`extracurricular_activities`), contato nel monte della classe (REG-12) | 2026-10-21 |
| Allegati dei piani con l'accesso ristretto del piano (test); la conservazione passa a PLAN-7 (umano) (PLAN-2) | 2026-10-21 |
| Ricorso all'organo di garanzia con decisione registrata una volta (`disciplinary_appeals`) (REG-9) | 2026-10-21 |
| Ore svolte dagli accompagnatori fuori orario, per docente e uscita (`trip_companion_hours`) (TRIP-2) | 2026-10-21 |
| Personale assegnato a un plesso (`memberships.campus_id`) e raggiunto dalle circolari del plesso (`include: ['staff']`) (COM-3) | 2026-10-21 |
| Circolare di plesso letta in classe solo nelle classi di quel plesso (COM-4) | 2026-10-21 |
| Orari delle ore per plesso (`slot_times.campus_id`), usati per i minuti di ritardi e uscite e per la lista di evacuazione (TT-1) | 2026-10-21 |
| Fascicoli sulla classificazione del titolario, numerati, con le registrazioni collegate (PROT-4) | 2026-10-21 |
| Atti in due versioni: pubblica quella oscurata, l'originale (`public_notice_original`) solo per l'ufficio (ALBO-6) | 2026-10-21 |
| La firma del DS protocolla la circolare in uscita; la firma digitale del PDF ha la sua decisione (COM-5) | 2026-10-21 |
| Worker delle notifiche: legge la coda dentro `withTenant()`, una riga una volta, ricontrolla il destinatario (NOT-1) | 2026-10-21 |
| Riepilogo giornaliero delle notifiche all'ora della scuola, un messaggio per persona e canale (NOT-4) | 2026-10-21 |
| Invito con link monouso a scadenza per i docenti importati senza password (SEG-2) | 2026-10-21 |
| Minuti dei permessi brevi da recuperare entro due mesi, scaduti dopo (`owed` nella banca delle ore) (PERS-6) | 2026-10-21 |
| contratto per persona (`staff_contracts`, 0114/0115), limiti personali e saldo (`GET /staff-requests/balance`) (PERS-4) | 2026-10-21 |
| tetti per anno di corso (`/school/textbook-caps-settings`, 0116), avviso nell'elenco della classe e in `GET /textbook-adoptions/costs` (TXB-1) | 2026-10-21 |
| ritiro entro il 15 marzo fuori dallo scrutinio; dopo, nello scrutinio con l'anno non valido (`withdrawalEffect`) (SEG-3) | 2026-10-21 |
| elaborato di cittadinanza (`citizenship_essays`, 0117/0118) richiesto e sufficiente per l'esito di settembre con comportamento 6 (SCR-5) | 2026-10-21 |
| gruppo `religion_alternative` solo per chi l'ha scelta, cattedra sul gruppo e `GET /study-groups/:id/roll-call` (REG-5) | 2026-10-21 |
| moduli `allGuardians`: risposta di ogni genitore in `consent_guardian_answers` (0119/0120), richiesta in attesa finché non rispondono tutti (CON-1) | 2026-10-21 |
| classe fuori solo oltre la quota della scuola (`trip_class_away_percent`, 100 per default, 0121), accompagnatori assenti nelle ore dell'uscita (TRIP-3) | 2026-10-21 |
| job `e2e` in `.github/workflows/ci.yml` (Playwright contro l'API e un database migrato); provato in locale su porte libere, mai eseguito su GitHub (manca il remoto, INF-1) (WEBT-1) | 2026-10-21 |
| email per SMTP dal worker (`NOTIFY_TRANSPORT=email`, client senza dipendenze con STARTTLS obbligatorio), tentativi fino a `failed` provati con un server finto (NOT-2) | 2026-10-21 |
| 73 controlli di permesso negato in 23 file e2e, uno per ogni riga dell'elenco; nessun bug trovato (TEST-1) | 2026-10-21 |
| SCR-W1: gruppi di classe in segreteria (`/segreteria/gruppi`) | 2026-10-21 |
| SCR-W2: trasferimento o ritiro e percorso a scuola nella scheda della segreteria | 2026-10-21 |
| SCR-W3: annullare PCTO, provvedimenti e note sanitarie dalla scheda dello studente | 2026-10-21 |
| SCR-W4: annullare un compito assegnato e un fuori classe dal registro di classe | 2026-10-21 |
| SCR-W5: giustificazione accettata in deroga dal coordinatore | 2026-10-21 |
| SCR-W6: lista di evacuazione a un orario esatto | 2026-10-21 |
| SCR-W7: lezioni di un gruppo (religione, lingue) nel registro | 2026-10-21 |
| SCR-W8: circolari con bozza, firma del DS, numero, presa visione, adesioni e sollecito | 2026-10-21 |
| SCR-W9: protocollo con registrazione, impronta, ricerca, annullamento, titolario e registro giornaliero | 2026-10-21 |
| SCR-W10: albo online con pubblicazione, archivio, annullamento e pagina pubblica | 2026-10-21 |
| SCR-W11: Amministrazione trasparente con sezioni, contenuti sostituibili e data di aggiornamento | 2026-10-21 |
| SCR-W12: sportello del personale (domande, decisione, ore scoperte in supplenze) | 2026-10-21 |
| WEB-9: personale con ore scoperte, sportello e menu dalle capacità dei ruoli nuovi | 2026-10-21 |
| SCR-W13: pagamenti pagoPA con avvisi per classe, studente o uscita e stato per classe | 2026-10-21 |
| SCR-W14: organi collegiali con convocazione, presenze, verbale per punto e delibere | 2026-10-21 |
| SCR-W15: PFI dei tutorati con versioni, approvazione e firma della famiglia | 2026-10-21 |
| WEB-6: PEI, PDP e PFI con versioni, approvazione, firma della famiglia e misure per i docenti | 2026-10-21 |
| SCR-W16: documenti del docente in versioni, consegna e approvazione | 2026-10-21 |
| WEB-11: documenti, organi collegiali, verbali e delibere | 2026-10-21 |
| UI-1: controlli nuovi (select, data, ora, checkbox) in tutte le schermate; resta nativa solo la scelta multipla dei destinatari | 2026-10-27 |
| AUTH-3: pulsanti SPID e CIE con i loghi ufficiali (licenza del logo CIE da verificare) | 2026-10-26 |
| PWA-2: icone maskable a tutto quadrato con il disegno nella zona sicura | 2026-10-26 |
| SCR-W21: scelta della password dal link dell’invito | 2026-10-26 |
| SCR-W18: pagelle per la famiglia, da leggere e da scaricare in PDF | 2026-10-26 |
| SCR-W22: elenco dei moduli e consensi con le risposte per classe e per studente | 2026-10-26 |
| SCR-W17: messaggi tra famiglie e docenti con presa visione, segnalazione e orari | 2026-10-21 |
| SCR-W19: famiglia, persone autorizzate e consensi delle uscite nella scheda della segreteria | 2026-10-21 |
| SCR-W20: autorizzazioni e moduli dal telefono della famiglia | 2026-10-21 |
| WEB-8: uscite e viaggi con proposta, approvazione, autorizzazioni, accompagnatori e avvisi di pagamento | 2026-10-21 |
| WEB-1: cruscotto del docente (ore da firmare, giustificazioni, studenti a rischio) | 2026-10-21 |
| WEB-2: registro di classe completo | 2026-10-21 |
| WEB-3: agenda e verifiche con il limite, comunicazioni con presa visione, colloqui | 2026-10-21 |
| WEB-12: circolari, protocollo, albo e trasparenza con le pagine pubbliche | 2026-10-21 |
| WEB-4: orario, calendario scolastico e parametri della scuola | 2026-10-21 |
| WEB-5: esiti dello scrutinio finale, carenze, recupero e corsi (la pagella per la famiglia è SCR-W18) | 2026-10-21 |
| WEB-7: famiglie con deleghe, moduli, messaggi e notifiche; tutore escluso dalla segreteria | 2026-10-21 |
| WEB-10: segreteria con importazioni CSV e anteprima, esportazione, cambio di classe, passaggio d’anno con anteprima | 2026-10-21 |
| WEB-13: statistiche, prenotazioni, libri di testo e certificazione delle competenze | 2026-10-21 |
| REG-1: Ora effettiva e autorizzazione obbligatorie per ritardi e uscite | 2026-10-21 |
| REG-4: Sciopero e assemblea tolgono le ore da firmare | 2026-10-21 |
| REG-7: Supplente che svolge la propria materia | 2026-10-21 |
| REG-10: Provvedimenti: comunicazione alla famiglia ed effetto sulla frequenza | 2026-10-21 |
| REG-14: Lista di evacuazione per plesso o per scuola | 2026-10-21 |
| COM-1: Paginazione di `GET /me/communications` | 2026-10-21 |
| COM-2: Sciopero: servizi garantiti comunicati alle famiglie | 2026-10-21 |
| MEE-1: Orari dei colloqui ricorrenti | 2026-10-21 |
| TT-3: Importazione dell'orario da un software d'orario | 2026-10-21 |
| REC-1: Prenotazione degli sportelli dagli studenti | 2026-10-21 |
| TRIP-1: Accompagnatore in più per studenti con disabilità | 2026-10-21 |
| SEG-1: Copia di cattedre e orario al nuovo anno | 2026-10-21 |
| RUO-1: Vista del referente PCTO | 2026-10-21 |
| RUO-2: Elenco del solo personale | 2026-10-21 |
| PERS-7: Ferie dei docenti nei periodi di lezione e visita fiscale | 2026-10-21 |
| PLAN-1: Vocabolario delle misure comuni | 2026-10-21 |
| PROT-2: Segnatura di protocollo | 2026-10-21 |
| PROT-3: PEC in entrata e in uscita | 2026-10-21 |
| ALBO-3: Referto di avvenuta pubblicazione | 2026-10-21 |
| ALBO-5: Scadenza dei dati di Amministrazione trasparente | 2026-10-21 |
| STO-2: Antivirus sugli allegati | 2026-10-21 |
| PAG-4: Esito del pagamento notificato dal partner | 2026-10-21 |
| PAG-5: Riconciliazione periodica e posizioni orfane | 2026-10-21 |
| PAG-7: Rate (acconto e saldo) e stato per uscita | 2026-10-21 |
| SCR-4: PDF della pagella | 2026-10-21 |
| CAL-2: Lezioni e assenze rifiutate nei giorni di chiusura | 2026-10-21 |
| WEBAPI-16: pagelle di uno studente per la famiglia | 2026-10-21 |
| WEBAPI-11: componenti di un gruppo di classe | 2026-10-23 |
| WEBAPI-12: codice meccanografico della scuola per i collegamenti pubblici | 2026-10-23 |
| WEBAPI-13: verbale delle sedute diviso per punto all'ordine del giorno | 2026-10-23 |
| WEBAPI-14: studenti di cui sono tutor PFI | 2026-10-23 |
| WEBAPI-15: indirizzo e plesso di una classe già creata | 2026-10-23 |
| WEBAPI-17: moduli e consensi di uno studente per la segreteria | 2026-10-23 |
| WEBAPI-18: parametri della scuola in lettura | 2026-10-23 |
| ORG-1: organigramma dell'anno (incarichi, coordinatori, dipartimenti e commissioni) | 2026-10-27 |
| COMP-1: budget del MOF (assegnazioni, variazioni motivate, voci della contrattazione) | 2026-11-03 |
| COMP-2: nomine del DS sul budget, protocollate, accettate o rifiutate dal personale nel registro | 2026-11-03 |
| PERS-8: fascicolo del personale (stato giuridico con la storia, titoli, fascicolo personale nel protocollo) | 2026-11-04 |
| CONF-1: chi decide ferie e permessi lo sceglie la scuola (ATA: DSGA o dirigente; docenti: dirigente o vicario su delega del solo dirigente) | 2026-11-08 |
| CONF-2: la soglia «vicino al limite di assenze» la sceglie la scuola (0,80 predefinito) | 2026-11-08 |
| CONF-3: le notifiche di chi non ha scelto le decide la scuola (persona, poi scuola, poi suggerimento del registro) | 2026-11-08 |
| CONF-4: chi pubblica le comunicazioni per ambito lo sceglie la scuola (referente di plesso, coordinatore di classe, personale) | 2026-11-08 |
| CONF-5: le categorie di nota le sceglie la scuola (conta come disciplinare, visibile alle famiglie, ordine) | 2026-11-08 |
| CONF-6: gli accompagnatori in più per gli studenti con disabilità nelle uscite li sceglie la scuola (1 per studente predefinito, vuoto = nessuno in automatico) | 2026-11-08 |
| CONF-7: i giorni di pubblicazione all'albo per tipo di atto li sceglie la scuola (15 predefinito, chi pubblica può ancora indicarli per il singolo atto) | 2026-11-08 |
| CONF-8: quali registri delle delibere legge tutto il personale lo sceglie la scuola (collegio, consiglio e giunta predefiniti; mai il GLO) | 2026-11-08 |
| REG-6: i tipi di verifica che contano nei limiti li sceglie la scuola (tutti predefiniti); una verifica di gruppo conta solo per i suoi studenti | 2026-11-08 |
| CONF-10: il modello del verbale dello scrutinio e le parole degli esiti li sceglie la scuola (vuoto = il testo del registro) | 2026-11-08 |
| CONF-9: il preavviso di convocazione si sceglie per tipo di organo (vuoto = quello della scuola) | 2026-11-08 |
| SUB-4: cruscotto delle supplenze per plesso («verifica la sede») e ore a disposizione con il tipo (ora «D», potenziamento, progetto) | 2026-11-07 |
| SUB-6: anticipi, entrate posticipate e uscite anticipate nel cruscotto delle supplenze, con avviso alle famiglie tramite il registro (tutto scelto dalla scuola) | 2026-11-08 |
| SUB-7: supplenze ibride, la scuola sceglie registro, foglio o tutti e due per presa visione e firma dell'ora; «firmato sul foglio» segnato dalla segreteria, foglio che segna le firme già fatte, scansione del giorno | 2026-11-08 |
| ORA-5: desiderata dei docenti dal registro (`/personale/desiderata`), con scadenza, tipi accolti e giorni minimi del giorno libero scelti dalla scuola; esito con il motivo sull'orario pubblicato e in ogni bozza | 2026-11-08 |
| SUB-8: avviso alle famiglie quando l'ultima entrata o uscita della classe si annulla, avviso anche dalle annotazioni (`POST class-events`), chi anticipa firma la propria materia o come supplente (scelta della scuola) | 2026-11-08 |
| ORA-6: lezioni contemporanee fra classi nel generatore (religione e alternativa, lingue a classi aperte, articolazioni): gruppi della scuola in `timetable_parallel_sets`, stessa ora in tutte le classi, docente condiviso contato una volta | 2026-11-08 |
| UI-2: cambiare classe senza uscire dalla sezione del registro (selettore e ⌘K «4B agenda», con e2e) | 2026-11-08 |
| SUB-1: avviso al supplente (subito, anche email) con presa visione, visibile nel cruscotto | 2026-11-07 |
| ORA-4: nella bozza dell'orario scambio a mano di due ore della stessa classe, ore bloccate, «Rigenera» che le tiene, bozze ferme «in corso» di nuovo in coda | 2026-11-08 |
| PERS-5: deleghe datate del dirigente (`principal_delegations`, revoca con motivo), integrate con la scelta `deputy` di CONF-1; fondamento della decisione salvato, nel registro delle azioni e nel protocollo; la scuola sceglie a chi delegare e se serve il protocollo | 2026-11-08 |
| REG-3: chi ha firmato la lezione corregge l'argomento entro i giorni scelti dalla scuola (0 = il giorno stesso), il testo precedente resta in `lesson_topic_revisions`                | 2026-11-08 |
| PERS-1: notifiche dello sportello del personale a chi decide (anche il delegato in vigore) e al richiedente, solo l'id; la scuola sceglie se avvisare il dirigente delle domande delegate al vicario | 2026-11-08 |
| PERS-2: allegati alla domanda del personale (`staff_request`): allega il richiedente finché la domanda attende, leggono lui e chi la decide (CONF-1 o delega datata in vigore, PERS-5), non la segreteria | 2026-11-08 |
| FAM-1: lo studente maggiorenne sceglie per area (registro, comunicazioni) che cosa vedono i genitori; vale l'ultima scelta, le precedenti restano; finché non sceglie vale la regola della scuola, che decide se farlo scegliere | 2026-11-08 |
| SCR-3: tabellone pubblicato alle famiglie dopo lo scrutinio finale chiuso, una volta, da chi presiede; solo nome ed esito, mai voti; la scuola sceglie come compare il giudizio sospeso e per quanti giorni resta visibile | 2026-11-08 |
| SCR-2: giudizi di religione e dell'attività alternativa nello scrutinio, scritti dal loro docente con la scala della scuola, fuori dalla media; la pagella non li mostra ancora | 2026-11-08 |
| SCR-1: chi presiede il consiglio ricalcola medie e proposte dello scrutinio aperto con i voti messi o annullati dopo l'apertura; la scuola sceglie se le proposte scritte dal docente restano o sono sostituite; blocco «Scrutini» nei parametri | 2026-11-08 |
| MEE-3: colloqui online con il collegamento visto solo dal docente e da chi ha prenotato; promemoria a chi prenota quando lo sceglie la scuola (giorni prima e ora, default il giorno prima alle 18:00), tolto se si annulla | 2026-11-08 |
| MEE-2: colloqui generali, un pomeriggio con tutti i docenti delle classi; quanti colloqui con lo stesso docente per figlio lo sceglie la scuola (solo la presidenza ne dà un altro a un pomeriggio) | 2026-11-08 |
| PRV-2: strumenti esterni con OAuth 2 e PKCE, voti proposti dal compositore confermati dal docente, mai i punti a studenti e famiglie; «Manda al registro» nel compositore (`tools/verifiche` a c7f2a9e) il 18/11 | 2026-11-18 |
| PRV-1: la prova del compositore allegata alla verifica in agenda, riservata a docente e presidenza finché il docente non la mostra alla classe (da quando lo sceglie la scuola) | 2026-11-08 |
| TT-2: monte ore personale dello studente (`student_annual_minutes`, dall'amministrazione con motivo e atto), limite delle assenze e statistiche calcolati su di esso; motivi ammessi e atto obbligatorio scelti dalla scuola | 2026-11-08 |
| REC-2: dichiarazione formale della famiglia di non avvalersi del corso di recupero (`recovery_opt_outs`, una per carenza, ritiro con motivo); la carenza dichiarata non si iscrive al corso; studente maggiorenne e termine scelti dalla scuola | 2026-11-08 |
| PERS-9: graduatorie d'istituto importate con anteprima, posti e convocazioni in ordine con le regole della scuola, email dal worker; l'accettazione crea l'account con invito, contratto, protocollo VII.1 e cattedra | 2026-11-08 |
| PERS-11: certificati di servizio e dichiarazioni dal fascicolo, protocollati in uscita e riservati, PDF informatico con impronta o su carta come sceglie la scuola; il tipo `certificate` dello sportello lo evade la segreteria | 2026-11-08 |
| PERS-12: decreti di assenza (PDF protocollato in uscita, riservato, nel fascicolo, uno per domanda) e conteggi per tipo di contratto nel saldo (comporto, fasce di retribuzione, primi giorni trattenuti, ferie e anzianità perse) con le regole della scuola | 2026-11-08 |
| DEL-1: votazione segreta delle delibere con schede bianche e nulle, senza voto del presidente e con la parità respinta; la scuola sceglie se le schede bianche contano                            | 2026-11-08 |
| DEL-2: presenze per punto all'ordine del giorno: chi esce prima di un punto o entra a un punto si segna sulla presenza, ogni delibera conta numero legale e votanti al suo punto, il verbale in bozza dice chi esce ed entra | 2026-11-08 |
| PROT-1: registro giornaliero di protocollo inviato in conservazione una volta per giorno (driver finto, versamento a mano con l'impronta del file versato, un invio riuscito non cambia più); modo, giorni vuoti, scadenza e sabato scelti dalla scuola| 2026-11-08 |
| PROT-5: registro di protocollo di emergenza (DPR 445/2000, art. 63): apertura con la causa, numeri di emergenza propri, alla chiusura riporto in ordine nel protocollo ordinario con il collegamento; prefisso, numerazione e chi autorizza scelti dalla scuola | 2026-11-08 |
| PERS-13: presenze del personale ATA: orario di servizio a turni e rientri, badge, timbrature dal foglio firme, dal file o dall'API del rilevatore o a mano con motivo, mese compensato nella banca delle ore, riposo compensativo dal credito deciso come le domande dello sportello; foglio, rilevatore, franchigia, straordinario e chiusure libere scelti dalla scuola | 2026-11-08 |
| CLI-1: client TypeScript generato dall'OpenAPI (`packages/client`, senza dipendenze), corpi e query descritti dagli schemi zod, allegati come byte, test di aggiornamento di `paths.ts`; aperti 272 risposte non descritte, better-auth, npm                                                                                                                   | 2026-11-08 |
| OPS-1: Dockerfile di produzione per api (con worker e migrazioni) e web (Next.js standalone), utente non root, healthcheck; `docker/compose.production.yml` con ClamAV per l'installazione in proprio; `pnpm docker:check` in `pnpm check`; costruite e avviate con Docker vero; aperti peso dell'immagine api, digest delle immagini di base, ricetta Coolify | 2026-11-08 |
| PUB-1 (in parte): `publiccode.yml` completo (0.4 + estensione it 1.0, descrizioni it/en, categorie valide, dipendenze, piattaforme) e `pnpm publiccode:check` in `pnpm check` con i test dello script; aperti repository pubblico, `TODO` di url e contatti, validatore ufficiale, catalogo                                                                    | 2026-11-08 |
| STAT-1: valutazione d'impatto (GDPR art. 35) del rischio di dispersione, da completare e firmare dalla scuola con il DPO; la scuola sceglie chi vede i segnali di rischio di abbandono (docenti della classe, coordinatore e presidenza, presidenza, nessuno); aperti la registrazione delle letture e l'informativa alle famiglie | 2026-11-08 |
| PROT-7: segnatura di protocollo con codice IPA, AOO e registro scritti dalla scuola (dirigente e DSGA), copiati e fissati su ogni registrazione; timbro, `Segnatura.xml` nel dettaglio e da scaricare | 2026-11-08 |
| PLAN-4: notifica `plan_to_sign` all'approvazione di una versione di PEI, PDP o PFI a chi la firma (tutori che possono agire, lo studente per il suo PFI), solo l'id; i tipi di documento da avvisare scelti dalla scuola | 2026-11-08 |
| PLAN-5: lo studente maggiorenne legge e firma ogni suo piano (`role` della firma), i genitori di un maggiorenne firmano se la scuola lo prevede; presenti all'approvazione dalla riunione, componenti del GLO senza account con la qualifica | 2026-11-08 |
| PLAN-6: promemoria delle scadenze aperte di PEI, PDP e PFI (notifica `plan_deadline`, una volta per scadenza, mai alla famiglia né il contenuto), dal worker ogni giorno e a richiesta della presidenza; giorni prima e destinatari scelti dalla scuola | 2026-11-08 |
| PLAN-8: PFP degli studenti-atleti di alto livello (tipo `pfp`, `student_athletes` con tutor scolastico e tutor sportivo esterno senza accesso, `/studenti-atleti` con lo stato del PFP), motivo sportivo della giustificazione offerto dall'API (`GET students/:id/justification-motives`) con la deroga proposta al coordinatore; livelli, motivo solo per riconosciuti e motivi in deroga scelti dalla scuola | 2026-11-08 |
| PAG-3: avviso pagoPA stampabile (PDF A4 e JSON con codice QR) e ricevuta del pagamento, la scuola come ente creditore in `/school/payment-settings` (DSGA e dirigente); la famiglia apre l'avviso con il QR e scarica PDF e ricevuta; codificatore QR puro nel dominio | 2026-11-08 |
| PAG-6: rimborso di un avviso pagato (`POST payment-notices/:id/refund`, una volta, con motivo, giorno del bonifico, importo e riferimento CRO/TRN; stato `refunded` con il pagamento che resta, `refundedCents` nel riepilogo), scelte della scuola in `/school/refund-settings` (rimborso parziale, riferimento obbligatorio); pulsante «Rimborso» in Pagamenti, blocco in Parametri | 2026-11-08 |
| RES-1: prenotazioni settimanali tutto o niente, risorse con approvazione (in attesa, approvata, rifiutata con motivo), aule nell'orario che bloccano le prenotazioni; durata, settimane, orario e chi approva scelti dalla scuola | 2026-11-08 |
| NOT-3: notifiche push con Web Push (cifratura e VAPID senza dipendenze), browser per persona in `push_subscriptions` solo verso i servizi push noti; testo sul telefono bloccato (tipo di novità o solo «c'è una novità») scelto dalla scuola | 2026-11-08 |
| TXT-4: libri adottati per classe sulla pagina pubblica della scuola (solo gli approvati, mai chi li ha proposti) e CSV delle adozioni per librerie ed editori; pubblicare, prezzi, consigliati e separatore scelti dalla scuola | 2026-11-08 |
| TXT-3: comodato d'uso dei libri: copie con inventario e stato, domande delle famiglie in graduatoria con i criteri della scuola nel suo ordine, soglia ISEE e domanda senza ISEE (fuori o in fondo) scelte dalla scuola, consegne solo su domanda accolta, restituzioni con lo stato, contributi e buoni libri | 2026-11-08 |
| TXT-2: libri della classe per studente e famiglia (obbligatori e consigliati, formato, prezzo, totali, versione digitale), dal registro e dalla lezione per il docente; codici di attivazione visti solo da studente e famiglia; la presidenza sceglie se mostrare i consigliati e tenere i codici | 2026-11-08 |
| TXT-1: formato dei libri (cartaceo con digitale, misto, solo digitale) e tetto ridotto per formato con le riduzioni della scuola; prospetto per anno di corso e indirizzo con esito, in CSV; delibera motivata del collegio           | 2026-11-08 |
| ORG-2: organigramma pubblico in Amministrazione trasparente (solo nomi e incarichi, nella sezione scelta); la presidenza sceglie se pubblicarlo (spento all'inizio), con o senza dirigenza, quali tipi di incarico e in quale sezione | 2026-11-08 |
| COMP-4: rendiconto precompilato dal registro (corsi, sportelli, potenziamenti, PCTO da tutor, ore eccedenti) con le fonti scelte voce per voce e l'arrotondamento della scuola | 2026-11-08 |
| PERS-14: ore eccedenti e attività aggiuntive per docente e mese dagli atti (supplenze firmate non a recupero né anticipazioni, incontri dei corsi scelti dalla scuola), con CSV; ora o minuti per supplenza scelti dalla scuola | 2026-11-08 |
| ORA-4 (prima parte): schermata `/segreteria/orario/generatore` con dati, bozze per classe, docente e aula, pubblicazione | 2026-11-07 |
| ORA-3: bozze dell'orario chieste dalla presidenza e generate dal worker, con il resoconto in italiano | 2026-11-07 |
| ORA-2: dati del generatore dell'orario (settimana, ore delle cattedre con blocco e aule, ore assenti e desiderata dei docenti) | 2026-11-07 |
| ORA-1: motore del generatore dell'orario (vincoli rigidi, profili per tipo di scuola, desiderata, settimana corta) | 2026-11-04 |
| COMP-3: rendiconto delle nomine, verifica del DS, pagamento e prospetto CSV del DSGA (precompilazione dal registro: COMP-4) | 2026-11-04 |
| SUB-3: cruscotto delle supplenze con ore già coperte («Togli»), ore contese e nessuno disponibile in cima | 2026-10-29 |
| SUB-2: foglio firme delle supplenze del giorno (stampa per plesso) e copia in testo | 2026-10-29 |
| SUB-5: il sostegno nelle supplenze (in classe non copre, liberato dallo studente seguito assente, prima i colleghi di sostegno) | 2026-10-29 |
| PERS-10: messe a disposizione da un modulo pubblico (`/scuole/[codice]/mad`, senza accesso: dati, classi di concorso o profili, titoli, curriculum), conferma dall'email con protocollo in entrata riservato, `/segreteria/mad` per cercarle per classe di concorso, convocarle per email e registrare la risposta; scelte della scuola in `/school/mad-settings`; il worker cancella i dati scaduti sul posto| 2026-11-08 |
| HYB-1: mattoni comuni dei flussi ibridi carta/registro: `ActChannel`, `actProgress`, `checkPaperRecord` nel dominio (`paper-or-register.ts`), `PaperRecordSchema`/`ActProgressSchema` nei contratti, `paperRecordColumns()`/`standingRecordIndex()` per le tabelle di carta di ogni flusso, aiuti dell'API in `apps/api/src/common/paper-records.ts`, foglio A4 `PrintSheet` con l'ora di stampa presa al momento della stampa; SUB-7 passato sopra senza cambiare comportamento | 2026-11-08 |
| HYB-2: moduli e uscite tra carta e registro: la scuola sceglie dove si risponde ai moduli (`consent-channel-settings`), tagliandi stampati e registrati dalla segreteria (`respondent_role` `paper`, data del foglio, chi può firmare in quel giorno, annullabili, scansione) che contano per i partecipanti dell'uscita; obbligo di vigilanza degli accompagnatori nel registro o sul foglio, atteso dall'approvazione; elenco stampabile per l'agenzia | 2026-11-08 |
| HYB-3: circolari tra carta e registro: la scuola sceglie dove si prende visione e si dichiara l'adesione (`circularAcknowledgement`, `circularAdhesion`), foglio firme stampabile, «firmato sul foglio» annullabile con motivo, adesioni raccolte su carta, riepiloghi divisi registro/carta, sollecito non a chi ha firmato, scansione `circular_sheet` | 2026-11-08 |
| HYB-4: giustificazioni dal libretto o dal registro, la scuola sceglie (`justificationChannel`): il docente registra libretto o modulo con chi ha firmato e la data, annulla con motivo, allega la scansione `justification`; modulo stampabile con le assenze già scritte; con il solo libretto la famiglia non ha «Giustifica» | 2026-11-08 |
| HYB-5: deleghe al ritiro, permessi permanenti e uscite anticipate della famiglia nel registro o su carta, la scuola sceglie (`family-act-settings`); moduli stampabili; la segreteria registra il modulo firmato con il genitore firmatario e la data; la famiglia chiede in `/famiglia/[sid]/permessi`, la presidenza o il docente decide una volta sola, l'uscita registrata cita la richiesta| 2026-11-08 |
| HYB-6: PEI, PDP, PFI e PFP firmati nel registro o su carta, la scuola sceglie per ciascun piano e quando è «firmato» (`plan-signature-channel-settings`); la segreteria registra il foglio firmato con la data, firme annullabili con motivo; stato per firmatario, stampa per la firma | 2026-11-08 |
| HYB-7: organi collegiali e scrutini tra carta e registro, la scuola sceglie per presenze, verbali e tabellone (`collegial-signature-settings`); «Sono presente» con un tocco e foglio presenze stampabile, presenze dal foglio firmato; firme di presidente e segretario sui verbali e del consiglio sul tabellone, nel registro o «firmato su carta» con data e scansione; la prima firma chiude il verbale | 2026-11-08 |
| HYB-8: provvedimenti e note tra carta e registro, la scuola sceglie per presa visione, ricorso e «visto» delle note (`discipline-paper-settings`); presa visione e «visto» nel registro con data e ora, lettera con ricevuta e «consegnato e firmato», ricorso su carta o PEC con il giorno di presentazione, «visto sul diario» del docente, annullabili con motivo, scansioni | 2026-11-08 |
| HYB-9: domande del personale su carta, la scuola sceglie dove si presentano e dove si decidono (`staff-leave-settings`: `submissionChannel`, `decisionChannel`); la segreteria registra il modulo con la data di consegna (conta per il preavviso), protocollato e deciso come gli altri, «decisa su carta» con chi ha firmato e la data, anche per le domande nate nel registro; annullamento con motivo, scansione, modulo stampabile con il saldo | 2026-11-08 |
| HYB-10: colloqui e pagella tra carta e registro, la scuola sceglie (`meeting-report-card-settings`: `meetingBooking`, `reportCardReceipt`); il docente o la segreteria prenotano per un genitore, elenco del giorno stampabile con firma, «colloquio avvenuto»; presa visione della pagella nel registro, consegna firmata registrata dalla segreteria (anche dello studente maggiorenne), riepilogo della classe | 2026-11-08 |
| HYB-11: registro di classe su carta, la scuola sceglie dove si firmano le ore e chi salva l'appello di evacuazione (`paper-register-settings`); foglio del giorno stampabile nella scheda «Ore», «firmata sul foglio» registrata dalla segreteria (conta nei cruscotti, non diventa la firma del docente), scansione del foglio; appello al punto di raccolta con i mancanti, collegato alla prova, riepilogo dell'anno in `/statistiche` | 2026-11-08 |
| REG-9: le assenze di uno studente nelle ore della materia del docente («Nelle mie ore» nella scheda, elenco stampabile, ore sul nome nell'appello e nei voti, ore per materia nella pagella), scelta della scuola `subject-absence-settings`; aperti: famiglie, tabellone dello scrutinio, statistiche per materia | 2026-11-08 |
| ORD-1: l'ordine di scuola sta sulla classe (il plesso dà il valore iniziale), vocabolario `SCHOOL_LEVELS`, unicità delle classi con l'ordine; decisione in `docs/decisions.md`                    | 2026-11-20 |
| ORD-2: ordini di scuola come dati su classi e plessi (migrazione 0286, non solo additiva, approvata), anni di corso per ordine, sezioni dell'infanzia senza anno, contratti e segreteria; restano ORD-4, ORD-7, ORD-20, ORD-26 | 2026-11-20 |
| DOC-1: modelli di documento della scuola con versioni solo in aggiunta e ritiro con motivo (migrazioni 0284-0285, RLS), ordini di scuola da `SCHOOL_LEVELS`; resta DOC-27                         | 2026-11-20 |
| SUB-9: foglio delle supplenze del giorno per i collaboratori scolastici, link per plesso con codice, «classe vigilata da me» (migrazioni 0287-0288); resta il punto 6 in TOOL-2                   | 2026-11-20 |
| TOOL-0: base degli strumenti: `packages/ui`, `packages/tool-kit`, tre app statiche (`apps/verifica`, `apps/supplenze`, `apps/orario`), collegamento OAuth con PKCE, `GET /client/me` e `POST /client/disconnect`, sei permessi (migrazione 0289) | 2026-11-20 |
| TOOL-4: «Verifica», compositore e correttore nuovi (`packages/test-paper`, `GET /client/grading`), da sola o collegata; restano TOOL-7, TOOL-10, TOOL-11                                          | 2026-11-20 |
| TOOL-2: «Supplenze», il cruscotto del giorno da solo con `coverDay()` del dominio o collegato con `GET /client/cover`; la presidenza collega «Supplenze»; restano TOOL-5, TOOL-12                 | 2026-11-20 |
| TOOL-1: «Orario», il generatore nel browser con import ed export, collegato legge i dati e manda una bozza (`/client/timetable/…`), permessi dell'ufficio; resta TOOL-13                          | 2026-11-20 |
| LEZ-21: le presentazioni sono un genere del cassetto del docente (TOOL-48), accanto a prove, appunti e mappe; niente appunti sugli studenti (TOOL-57); decisione in `docs/decisions.md`           | 2026-11-21 |
