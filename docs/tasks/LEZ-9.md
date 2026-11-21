# LEZ-9 — «Lezioni»: la Regia, muro, poi e i riquadri del gobbo

- Priorità: P1
- Area: Strumenti separati › Lezioni (app)
- Modo: entrambi
- Livello: media
- Chi: —
- File: la pagina della Regia e i suoi componenti in apps/lezioni
- Esempio: la Regia di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §7); `packages/ui`
- Controllo: test dei componenti (ogni riquadro appare solo se la slide ha quel campo, nell'ordine dato;
  Testo/Parlato scambia il testo), `pnpm check`

Dipende da LEZ-8. L'ordine e i nomi dei riquadri fanno parte di ciò che funziona in arthistory: non sono
decorazione.

Fatto quando:

1. Colonna sinistra: «Sul muro adesso» (la tela vera, scalata; un clic agisce sul muro) e «Poi» con mossa e
   minuti; sull'ultima slide «chiudi richiamando il filo rosso» e «Prima di congedarli:» con i compiti.
2. Colonna destra «Gobbo · solo per te», in quest'ordine: mossa e suggerimento, Testo/Parlato, testo di
   studio, «In aula», «Il guizzo», «Sul libro», «Altre materie», lettura della scheda, date, approfondimenti,
   «Da far esplorare» (le risorse, che si aprono in una finestra), collegamenti, la pausa con la risposta e
   l'opzione giusta segnata, «Se te lo chiedono».
3. Il testo di studio rende il Markdown leggero; il carattere della Regia è leggibile da in piedi.
