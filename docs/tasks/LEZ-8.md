# LEZ-8 — «Lezioni»: la tela della proiezione, adattamento e temi

- Priorità: P1
- Area: Strumenti separati › Lezioni (app)
- Modo: entrambi
- Livello: media
- Chi: —
- File: componenti nuovi in apps/lezioni (la tela, la slide proiettata, i temi); un test del contrasto
- Esempio: la tela di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §7); i controlli accessibili di
  `packages/ui`
- Controllo: test dei componenti (una slide lunga segnala lo sforamento invece di scendere sotto il minimo; la
  miniatura ha le stesse misure del muro), test del contrasto dei tre temi, `pnpm check`

Dipende da LEZ-2 e LEZ-5. La proiezione riceve solo slide proiettate.

Fatto quando:

1. **Tela fissa** 1280×720 scalata con una trasformazione, così la miniatura della Regia è identica al muro.
2. **Adattamento** del testo che non scende mai sotto il carattere minimo (corpo 22 px, titolo 34 px a misura di
   tela, come valori iniziali); sotto, la slide si segna «troppo lunga» nell'editor e nella miniatura. Con il corpo
   ingrandito dal docente la slide scorre.
3. Disposizione con immagine (immagine a sinistra, dettagli piccoli sotto, testo a destra) e senza (il testo
   prende tutta la tela, più grande); nessun credito sotto le foto.
4. **Temi** Lavagna, Chiara e Alto contrasto: testo ≥ 4,5:1, testo grande e segni dell'interfaccia ≥ 3:1;
   l'arancio sul verde solo su segni che non sono testo. Movimento ridotto rispettato.
5. La pagina della proiezione: battito, «in attesa della Regia», F per lo schermo intero, i comandi sul muro
   che chiedono alla Regia.
