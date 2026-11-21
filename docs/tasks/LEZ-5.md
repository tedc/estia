# LEZ-5 — «Lezioni»: i messaggi fra Regia e proiezione, un riduttore puro

- Priorità: P1
- Area: Strumenti separati › Lezioni (pacchetto L0)
- Modo: entrambi
- Livello: facile
- Chi: —
- File: un file nuovo src/presenter.ts in packages/lesson-deck (dopo LEZ-1), con il suo test
- Esempio: i messaggi di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §1 e §7): lo stato mandato dalla
  Regia, le richieste della proiezione che chiedono e non decidono, il battito
- Controllo: test del pacchetto (ogni messaggio su uno stato inventato; il cambio di slide azzera zoom e gioco;
  una richiesta della proiezione non cambia lo stato finché la Regia non la accetta), `pnpm check`

La Regia è l'unica fonte di verità. Con un riduttore puro la Regia, la proiezione e i test usano le stesse
regole, e il canale (BroadcastChannel) resta un dettaglio dell'app.

Fatto quando:

1. Tipi dei messaggi: dalla Regia lo stato (indice, nero, corpo del testo, zoom, stato del gioco) e «chiudo»;
   dalla proiezione «chiedo», «presente», «vai», «corpo», «zoom», «scopri», «chiudo».
2. `reduce(state, message, deck)`: cambio di slide (salta le nascoste), nero, corpo fra 0,7 e 1,8, zoom che
   gira fra immagine e dettagli, carte scoperte; ogni cambio di slide azzera zoom e gioco; la linea del tempo parte
   con la prima tappa scoperta.
3. Le richieste della proiezione diventano proposte che la Regia applica; il battito dice «collegato» o
   «spento» con soglie dichiarate (2,5 s e 7 s come iniziale).
