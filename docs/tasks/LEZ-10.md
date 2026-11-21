# LEZ-10 — «Lezioni»: i comandi della Regia, accessibili

- Priorità: P1
- Area: Strumenti separati › Lezioni (app)
- Modo: entrambi
- Livello: media
- Chi: —
- File: la Regia in apps/lezioni; i suoi e2e
- Esempio: i tasti di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §7 e §8); la regola delle scorciatoie
  del registro in `docs/compliance/audit-accessibilita-2026-11-20.md` (2.1.4)
- Controllo: e2e con `expectAccessible` di `apps/web/e2e/fixtures.ts` (da solo e con la sessione): i tasti non
  agiscono dentro un campo né senza il fuoco nella Regia; l'interruttore li spegne; lo sforamento si legge come
  testo; `pnpm check`

Dipende da LEZ-9.

Fatto quando:

1. Tempo della slide (`mm:ss / minuti′`) e della lezione (parte alla prima azione, non all'apertura), con la
   scritta «+2′ oltre» e non solo il colore; `aria-live` annuncia lo sforamento una volta.
2. Nero, Solo slide (la Regia diventa la proiezione pulita, per uno schermo solo), A−/A+ salvato per aula (nel
   browser), zoom che gira fra immagine e dettagli con la didascalia da museo, la striscia delle slide.
3. Scorciatoie (frecce, spazio, Home, End, B, P, S, V, I, +, −, Esc) solo mentre la Regia ha il fuoco e mai dentro
   i campi; un'impostazione spegne quelle a un tasto (2.1.4); un dialogo `?` le elenca.
4. Ogni comando ha un nome scritto; `aria-live` annuncia il cambio di slide con garbo; il fuoco torna dopo
   zoom e dialoghi.
5. «Apri proiezione» apre la finestra (la Window Management API solo come miglioria, altrimenti 1280×720).
