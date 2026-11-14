# REG-10 — Firma della lezione completa: compresenze, sostegno, attività svolte

- Priorità: P1
- Area: Registro di classe › Firma e argomenti
- Livello: difficile
- Chi: —
- File: firma e cofirma in `apps/api/src/register/register.service.ts` (`createLesson`, `signLesson`,
  `roleOf`), `signatureRoleFor` in `packages/domain/src/lessons.ts`, `SIGNATURE_ROLES` e
  `TEACHING_KINDS` in `packages/domain/src/vocabulary.ts`, le tabelle `lessons`, `lesson_signatures`,
  `lesson_tags` in `packages/db/src/schema/`, la riga dell'ora in
  `apps/web/src/components/register/hours-table.tsx`, le etichette in `apps/web/src/lib/format.ts`
- Esempio: i tipi di ora a disposizione scelti dalla scuola (`apps/api/src/cover/availability-types.service.ts`)
  e i criteri di `apps/api/src/school-settings/criteria.ts`
- Controllo: test del dominio, e2e dell'API (firma del titolare, cofirma di ogni tipo, sostegno fuori
  aula, attività), e2e della webapp con `expectAccessible`, poi `pnpm check`

Chiesto dall'umano il 14/11: «la firma è troppo semplificata. come si firma per le compresenze di
lingua? come si firma per il sostegno? come si mettono le varie attività fatte in classe quando si firma».

## Com'è oggi

Un'ora ha un solo argomento, due spunte (Ed. civica, Orientamento) e i compiti. Chi entra in
compresenza preme «Aggiungi la firma» e mette solo il nome: il ruolo lo deduce il registro dalla
cattedra (titolare, ITP, sostegno, religione, supplenza). Chi non ha una cattedra di quel tipo, per
esempio il docente di conversazione in lingua, il potenziamento o il CLIL, firma come «titolare»; il
docente di sostegno non può scrivere che cosa ha fatto né dire se era fuori aula con lo studente.

## Fatto quando

1. **Tipi di compresenza della scuola.** Oltre ai ruoli che vengono dalla cattedra, la scuola ha un
   elenco suo di tipi di compresenza, con un valore iniziale che si cambia, si rinomina, si ordina e si
   mette fuori uso come i tipi di ora a disposizione: conversazione in lingua straniera, ITP, CLIL,
   potenziamento, progetto. Chi cofirma sceglie il tipo quando la cattedra non lo dice già; il nome
   compare nella riga dell'ora («Prof. X, conversazione in lingua»).
2. **Cosa ho fatto io.** Ogni firma (titolare e cofirma) può avere la sua riga di attività, accanto
   all'argomento comune; chi firma per secondo vede quello che ha scritto il titolare e aggiunge il suo.
   Si corregge come l'argomento (REG-3), con il testo precedente conservato.
3. **Sostegno.** Il docente di sostegno firma l'ora della classe con: in aula oppure fuori aula
   (luogo e studenti che erano con lui, che nell'appello risultano fuori classe per quell'ora, senza
   assenza). Le sue note sull'attività con lo studente sono visibili solo a lui, ai colleghi di
   sostegno, al coordinatore e alla presidenza, mai alla classe né alle altre famiglie; la famiglia
   dello studente le vede se la scuola lo sceglie (valore iniziale: no). Se lo studente è assente,
   l'ora resta firmata e il cruscotto delle supplenze lo sa già (SUB-5).
4. **Attività svolte.** Nella firma, oltre all'argomento, si mettono le attività dell'ora da un elenco
   della scuola (valore iniziale: spiegazione, esercitazione, laboratorio, lavoro di gruppo, verifica
   scritta, interrogazioni, correzione, visione o ascolto, uscita sul territorio, debate), più di una
   per ora; le spunte di oggi (Ed. civica, Orientamento) diventano voci dello stesso elenco con le ore
   che contano per il monte ore. Si possono allegare materiali o collegamenti, visibili alla classe.
5. **Due righe, non un modulo lungo.** La riga dell'ora resta veloce: argomento e Invio come oggi;
   tipo di compresenza, attività, materiali e sostegno si aprono solo se servono. Famiglie e studenti
   vedono argomento, attività e materiali, non le note del sostegno.
6. **Carta.** Il foglio del giorno di HYB-11 stampa gli stessi campi.

## Parità con ClasseViva, e oltre (14/11)

Chiesto dall'umano: «spaggiari ha molte possibilità quando si firma, dobbiamo essere competitivi».
Dal manuale del docente di ClasseViva (interfaccia PC e iPad, edizione 2017-2018) e dalle istruzioni di
un ITIS di Parma (2017, ripubblicate nel 2023); l'interfaccia di oggi può avere di più, da verificare
con chi la usa. In ClasseViva, firmando:

- si sceglie il **tipo** dell'ora da un menu («Lezione», «Alternanza Scuola Lavoro», compito in classe…),
  e nel registro la testata della colonna mostra il tipo;
- si firmano **più ore insieme**: ora di inizio e «N° ore»;
- «**Supplenza**» è una spunta nella stessa finestra;
- la **compresenza** ha una finestra sua: «Prima», «Seconda» o «Sostegno», fino a tre docenti nell'ora
  (un titolare e due in compresenza), ognuno con materia, ora, numero di ore e argomento suoi;
- un collega firma **dallo stesso computer** dell'aula con le sue credenziali (o badge e PIN), senza che
  chi è entrato esca («usa utente corrente»);
- «**Firma solo per gli studenti selezionati**»: nelle classi articolate o quando una parte della classe è
  in un'attività, si firma due volte, ognuna per i suoi studenti;
- si **allegano materiali** alla lezione;
- l'argomento si integra poi dal giornale del professore, e l'**integrazione** può restare **privata**
  (solo nel registro personale) o andare nel registro di classe;
- «**Codocenza**» mostra gli argomenti degli altri docenti della stessa materia;
- l'agenda del giorno ha una parte **solo per i docenti** e una **per famiglie e studenti**.

In questa scheda vanno tutte, come scelte della scuola dove serve:

7. **Tipo dell'ora** da un elenco della scuola (valore iniziale: lezione, verifica, recupero,
   approfondimento, PCTO, uscita didattica, attività alternativa, assemblea), visibile nella testata
   dell'ora e nelle viste delle famiglie; le voci che contano per un monte ore (PCTO, Ed. civica,
   Orientamento) alimentano i conteggi che esistono già.
8. **Più ore insieme**: firmando la 2ª ora si può dire «e anche la 3ª» quando la cattedra le ha di
   seguito; resta una lezione per ora, con lo stesso argomento.
9. **Fino a quanti docenti** per ora lo decide la scuola (valore iniziale: senza limite); ogni cofirma
   ha materia, tipo di compresenza, argomento e attività suoi.
10. **Firma di un collega dallo stesso dispositivo** senza uscire: con un codice dal suo telefono (QR o
    sei cifre del registro aperto sul suo telefono) o con la sua password; mai con credenziali
    salvate. Ogni firma resta della persona che l'ha fatta, con il dispositivo nell'`audit_log`.
11. **Firma per una parte della classe**: oltre ai gruppi fissi, si scelgono gli studenti dell'ora
    (classi articolate, parte della classe in un'attività); gli altri si firmano con un'altra lezione
    nella stessa ora, e nessuno studente resta senza lezione o ne ha due.
12. **Argomento con una parte privata**: accanto al testo per la classe, una nota visibile solo a chi
    firma (il suo «registro personale»), e la vista dei colleghi della stessa materia nella classe.
13. **Oltre ClasseViva**: l'argomento si riprende dalla lezione prima o dalla programmazione della
    materia; i compiti per la volta dopo si mettono con un tocco nella data della lezione successiva
    della cattedra; tutto si firma anche dal telefono, con la stessa finestra.

Da sentire con l'umano (docente) se i valori iniziali degli elenchi vanno bene; restano comunque
scelte della scuola.
