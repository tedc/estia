# UI-4 — «Appello»: un tasto che sa dove sei adesso

- Priorità: P1
- Area: Webapp › Giornata del docente
- Livello: media
- Chi: —
- File: `apps/api/src/today/today.service.ts` (la giornata del docente), le supplenze in
  `apps/api/src/substitutions/substitutions.service.ts`, le uscite della classe in `apps/api/src/class-events/`,
  `todayInItaly` in `apps/api/src/common/access.ts`; nella webapp la barra in alto di
  `apps/web/src/components/shell.tsx`, la palette `apps/web/src/components/palette.tsx`,
  `apps/web/src/app/(app)/oggi/page.tsx`, il registro di classe `apps/web/src/app/(app)/classi/[id]/page.tsx` (`?ora=`)
- Esempio: la riga del tempo di «Oggi» che già segna l'ora «Adesso»
- Controllo: test del dominio sui casi qui sotto, e2e dell'API con l'ora finta, e2e della webapp con
  `expectAccessible`, poi `pnpm check`

Chiesto dall'umano il 14/11: «un tasto appello che riconosca dove si trova il prof in quel momento e
dove debba farlo (se non è in supplenza) sarebbe una figata». Il 18/11: «forse intendevo dire se
non è a disposizione»: la scheda tiene tutti e due i casi.

Fatto quando:

1. **Un tasto «Appello»** sempre in vista (barra in alto, «Oggi», e «appello» nella palette ⌘K; sul
   telefono in basso, a portata di pollice) porta con un tocco all'appello dell'ora giusta, con l'ora già
   scelta: `/classi/<id>?ora=<n>`.
2. **L'ora giusta la decide l'API** (`GET /me/now`, così la usano anche app e strumenti) con il giorno e
   l'ora italiani, nell'ordine:
   - una **supplenza** assegnata per quest'ora vince sull'orario (la classe del collega assente);
   - un **anticipo** (SUB-6) porta all'ora anticipata;
   - poi l'**orario** in vigore oggi, con i gruppi (religione, articolazioni) e le compresenze
     (ITP, sostegno nella classe dello studente);
   - se la classe è **fuori** (uscita, PCTO, entrata posticipata, uscita anticipata) il tasto lo dice
     invece di aprire un appello vuoto, e propone dove andare (per esempio l'ora liberata a disposizione);
   - **fra un'ora e l'altra** o prima della campanella, l'ora che sta per cominciare, da quanti minuti
     prima lo sceglie la scuola (valore iniziale: 10);
   - **ora a disposizione** (SUB-4, con il tipo scelto dalla scuola) e nessuna supplenza assegnata:
     niente appello, il tasto dice «A disposizione (tipo), 3ª ora» e dove stare se la scuola lo indica;
     appena la presidenza assegna una supplenza per quell'ora, il tasto passa alla classe da coprire
     (con la notifica della supplenza);
   - **nessuna lezione adesso**: lo dice, con la prossima ora del giorno e il plesso;
   - **due possibilità** (per esempio due ore nello stesso momento per un errore d'orario): le mostra
     tutte e due, non sceglie a caso.
3. **Il tasto mostra già la risposta**: «Appello 4ª B, 3ª ora» o «Supplenza 2ª A, 3ª ora» o «Nessuna
   lezione: alle 11:10 in 5ª A», con il plesso se la scuola ne ha più d'uno.
4. **Firma e appello insieme**: dall'appello aperto così, la firma dell'ora (REG-17) è a un tocco.
5. Funziona sul telefono come sul computer; con la tastiera c'è una scorciatoia (per esempio `A` nella
   barra) dichiarata nell'aiuto.
