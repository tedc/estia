# TOOL-27 — «Verifica»: i gesti del compositore (annulla, scorciatoie, inserisci, trascina)

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: media
- Chi: —
- File: `apps/verifica/src/app/workspace.tsx`, `apps/verifica/src/components/sheet-panel.tsx` (`AddExercise`:
  aggiunge solo in fondo), `apps/verifica/src/components/exercise-panel.tsx` («Su»/«Giù», righe 440-443; le righe
  solo «Sposta su», riga 146), la pagina d'aiuto `apps/verifica/src/app/aiuto/page.tsx`
- Esempio: `tools/verifiche/packages/prove/src/compositore/Compositore.tsx` (cronologia `passato`/`futuro`,
  dnd-kit, `chiusi`, scorciatoie) e `tools/verifiche/packages/prove/src/compositore/MenuInserisci.tsx`
- Controllo: test di `apps/verifica` (annulla e ripeti dopo ogni tipo di modifica), e2e da tastiera (inserire
  in un punto, spostare, annullare), poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11 (TOOL-0: «gesti dai vecchi strumenti»).

Fatto quando:

1. **Annulla e ripeti** su ogni modifica della prova (con un limite di passi), dai pulsanti e da ⌘Z / ⇧⌘Z
   (Ctrl su Windows e Linux).
2. **Scorciatoie** del vecchio: ⌘S salva (dentro il registro una versione nuova nell'archivio, TOOL-49; da
   solo dove si salvava l'ultima volta), Esc chiude il pannello, Canc toglie
   l'esercizio scelto con conferma accessibile; elencate nell'aiuto.
3. **Inserisci in un punto**: «+» fra due esercizi e il menu «/» con la ricerca dei tipi.
4. **Trascina per riordinare** esercizi e righe (opzioni, affermazioni, voci), con l'alternativa da tastiera
   che c'è già (anche «Sposta giù» per le righe).
5. **Esercizi chiusi o aperti** nel compositore, ricordati nella copia del browser.
6. L'aiuto non dice più «compositore arriva con la prossima versione» (riga 12) e racconta il compositore vero.
