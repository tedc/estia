# Generatore dell'orario (4/11/2026)

Richiesta dell'umano del 4/11: un generatore dell'orario che tenga conto **sempre** di tutti i
vincoli, che accolga i **desiderata** dei docenti solo nelle scuole che li accettano (ingresso alla
seconda ora, giorno libero, uscita entro un'ora), con le **priorità del tipo di scuola** (tecnici,
professionali e artistici danno la precedenza ai laboratori) e con la **settimana corta** (niente
sabato), con o senza pomeriggi.

## Il motore (ORA-1, fatto)

`packages/domain/src/timetable-solver.ts`, funzione pura `solveTimetable()`, deterministica a parità
di seme. Non sa nulla del database: riceve classi, «lezioni» (una cattedra con le ore settimanali,
uno o più docenti insieme, il blocco preferito, le aule ammesse), docenti (ore in cui non ci sono,
massimo di ore al giorno, desiderata), aule e la settimana.

1. **Scheletro della classe**: le ore della settimana si dividono fra i giorni il più possibile
   uguali, le giornate lunghe nei giorni con il pomeriggio. Un giorno comincia sempre dalla prima
   ora e non ha buchi: gli studenti non hanno ore vuote.
2. **Riempimento**: dentro lo scheletro della classe, prima i laboratori e i blocchi.
3. **Ricerca locale** (ricottura simulata): scambia due ore della stessa classe, così le ore di
   ogni classe non cambiano mai; tiene lo scambio se il costo scende (all'inizio, a volte, anche se
   sale, per uscire dai vicoli ciechi).

| Regola                                                   | Tipo                         |
|----------------------------------------------------------|------------------------------|
| un docente in una classe sola per ora                    | rigida                       |
| ore in cui il docente non c'è (altra scuola, part time)  | rigida                       |
| massimo di ore al giorno del docente                     | rigida                       |
| un'aula a una classe per ora (abbinamento sulle ammesse) | rigida                       |
| massimo di ore della stessa materia al giorno            | rigida                       |
| blocchi di laboratorio interi e attaccati                | preferenza, pesata per tipo  |
| ore buche dei docenti                                    | preferenza                   |
| stessa materia a ore singole due volte nello stesso giorno | preferenza, pesata per tipo |
| desiderata (giorno libero, ingresso dalla 2ª, uscita entro) | preferenza, se la scuola li accoglie |

I pesi predefiniti stanno in `PROFILE_WEIGHTS` (liceo, tecnico, professionale, artistico); la
scuola può cambiarli (`weights`). Prima di generare, il motore dice cosa è impossibile in partenza
(`setup`): ore della classe che non entrano nella settimana, docente con più ore di quelle
disponibili, aule insufficienti per le lezioni che le usano.

**Prova del 4/11** (dati inventati: 20 classi da 32 ore, 56 docenti, compresenze ITP, 9 aule,
settimana corta con due pomeriggi, un terzo dei docenti con un desiderata): orario valido in circa
2 secondi (300 000 mosse) e migliore in circa 9 (1 500 000). Con il profilo tecnico 1 blocco
spezzato su 140, con il profilo liceo 33: i pesi fanno il loro lavoro.

## Cosa manca, in schede

| Scheda | Che cosa                                                                                         |
|--------|--------------------------------------------------------------------------------------------------|
| ORA-2  | fatto il 7/11 (`timetable-generator`), i dati: ore settimanali delle cattedre, blocco e aule, impostazioni della settimana, desiderata   |
| ORA-3  | fatto il 7/11 (`drafts`, worker), l'API: dalla base dati all'ingresso del motore, generazione nel worker, bozza con il resoconto   |
| ORA-4  | la schermata: impostazioni, bozza per classe, docente e aula, ritocchi, pubblicazione             |
| ORA-5  | i desiderata dal registro: il docente li scrive entro una data, il DS vede quanti sono accolti   |
| ORA-6  | lezioni contemporanee fra classi (religione e alternativa, lingue a classi aperte, articolazioni) |
| ORA-7  | il generatore da solo per chi resta su Argo o Spaggiari: importa i loro fogli, esporta l'orario  |

La pubblicazione scrive `timetable_entries` da una data e chiude le righe vecchie (`valid_to`):
l'orario ha già la sua storia, il generatore non la riscrive.

## Fuori, per ora

Il sostegno non si genera: segue gli studenti e si mette dopo, sulle ore della classe. Gli orari su
più scuole (docenti in due istituti) entrano come ore in cui il docente non c'è.

## Per chi usa Argo o Spaggiari (ORA-7)

Idea dell'umano del 4/11: il generatore usabile anche dalle scuole che restano sul loro registro. È
la porta d'ingresso migliore: la scuola prova una parte del progetto senza cambiare tutto. Nessuno
dei due registri ha un'API pubblica per l'orario (Spaggiari usa il suo ODIweb e strumenti di terzi
con un codice di esportazione; Argo importa da Darwin): si passa dai **file** che già esportano e
importano, e in parallelo si chiede un'integrazione da partner.
