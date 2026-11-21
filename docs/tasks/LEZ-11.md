# LEZ-11 — «Lezioni»: l'editor, una slide per volta

- Priorità: P1
- Area: Strumenti separati › Lezioni (app)
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: la pagina Scrivi e i suoi componenti in apps/lezioni; i controlli di `packages/ui`
- Esempio: l'editor di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §7); il compositore
  `apps/verifica/src/app/workspace.tsx`
- Controllo: e2e (scrive una presentazione inventata da zero, sposta e nasconde slide, «Da sistemare» porta al
  campo, un'immagine senza licenza si salva ma segna «serve per pubblicare») con `expectAccessible`,
  `pnpm check`

«È più facile per me studiare se scrivo» (il docente di arthistory). Dipende da LEZ-3 e LEZ-7.

Fatto quando:

1. **Intestazione**: titolo, tipo (`lesson` o `rapid`), materia, anno di corso, filo rosso, sommario, compiti,
   preset.
2. **Slide**: nuova dopo la corrente, duplica, sposta con i tasti e trascinando, nascondi, ritira; un modulo per
   slide con sezione, mossa, minuti, testo, punti chiave e i campi del modello di scheda.
3. **Note**: testo di studio con Markdown leggero e anteprima; i riquadri privati (regia, parlato, domande,
   date, approfondimenti, collegamenti, pagine); risorse; pausa.
4. **Immagine**: indirizzo o allegato, didascalia obbligatoria (il soggetto: è il testo alternativo), licenza,
   base, origine, autore, fonte; una scelta del docente si segna `pickedBy: 'teacher'`.
5. **«Da sistemare»** con i risultati di `checkDeck`: ogni voce porta al suo campo; consigli e «serve per
   pubblicare» si distinguono a parole. La barra del tempo e la striscia del ritmo.
6. Nessun salvataggio perso: la copia nel browser tiene ogni modifica, il salvataggio fa una versione (LEZ-7).
