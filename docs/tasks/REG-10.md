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

Da sentire con l'umano (docente) se i valori iniziali degli elenchi vanno bene; restano comunque
scelte della scuola.
