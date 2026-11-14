# UI-3 — Lo studente a portata di clic, senza lasciare la pagina

- Priorità: P1
- Area: Webapp › Registro di classe
- Livello: media
- Chi: —
- File: un componente nuovo in `apps/web/src/components/` (pannello dello studente), i nomi degli studenti
  in `apps/web/src/components/register/roll-call.tsx`, `apps/web/src/app/(app)/classi/[id]/voti/page.tsx`,
  `apps/web/src/app/(app)/classi/[id]/note/page.tsx`, `apps/web/src/app/(app)/classi/[id]/studenti/page.tsx`,
  `apps/web/src/app/(app)/classi/[id]/scrutinio/page.tsx`, `apps/web/src/app/(app)/oggi/page.tsx`; i blocchi
  di `apps/web/src/app/(app)/studenti/[id]/page.tsx` da riusare
- Esempio: la scheda dello studente (`apps/web/src/app/(app)/studenti/[id]/page.tsx`) e `Dialog` di
  `apps/web/src/components/ui.tsx`
- Controllo: e2e della webapp (apre il pannello dall'appello e dai voti, cambia scheda, passa allo studente
  dopo con la tastiera, chiude e resta dov'era) con `expectAccessible`, poi `pnpm check`

Chiesto dall'umano il 14/11: «deve essere facile per ogni docente navigare nel proprio studente senza
dover impazzire con avanti e dietro tra le varie pagine del registro. se clicco devo poter scegliere di
vedere le valutazioni etc».

Oggi il nome di uno studente porta alla sua scheda, una pagina lunga: per tornare all'appello o ai voti
si torna indietro e si perde il punto. Fatto quando:

1. **Un clic sul nome apre un pannello laterale** sopra la pagina in cui si è (appello, voti, note,
   elenco, scrutinio, «Oggi»), che non la sostituisce: chiuso il pannello si è esattamente dove si era,
   con quello che si stava scrivendo.
2. **Schede nel pannello**, scelte con un tocco: Voti (della mia materia, con un passaggio a tutte),
   Assenze (tutte e «Nelle mie ore» di REG-9), Note, Verifiche e compiti, Piano (PEI, PDP, PFI, solo a chi
   può vederlo), Famiglia (contatti e colloqui), Riepilogo (medie, ore perse, segnali di rischio). Si apre
   sulla scheda che ha senso per la pagina: dai voti su Voti, dall'appello su Assenze.
3. **Studente prima e dopo** nell'ordine della classe, con i tasti e con le frecce, senza chiudere il
   pannello: si scorre la classe uno per uno.
4. **Indirizzo che si può tornare**: il pannello aperto sta nell'indirizzo della pagina (per esempio
   `?studente=…&vista=voti`), così «indietro» lo chiude invece di cambiare pagina e un collegamento lo
   riapre uguale.
5. **«Apri la scheda intera»** porta alla pagina dello studente di oggi, per chi vuole tutto.
6. Le stesse regole di chi vede cosa dell'API: il pannello mostra solo quello che la persona può vedere
   (il docente le sue materie e le sue classi, il coordinatore tutta la classe).
7. Sul telefono il pannello occupa lo schermo e si chiude con il gesto indietro; tastiera e lettori di
   schermo come in ogni `Dialog` (focus dentro, Esc chiude, il focus torna sul nome).
