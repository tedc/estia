# LEZ-36 — «Lezioni»: esportare in PPTX, senza note

- Priorità: P2
- Area: Strumenti separati › Lezioni
- Modo: entrambi
- Livello: media
- Chi: —
- File: apps/lezioni; `projectDeck` di LEZ-2
- Esempio: l'esportazione in Word di `docs/tasks/TOOL-32.md`
- Controllo: test (il file non contiene note private né pagine; le immagini art. 70-bis escluse per iniziale; i crediti in fondo), `pnpm check`

Dipende da LEZ-2 e LEZ-12.

Fatto quando:

1. Un PPTX con titolo, scheda, immagine con il soggetto, punti chiave e testo; le note del relatore spente, accese solo per scelta esplicita e con un avviso.
2. Le immagini art. 70-bis escluse per iniziale; CC BY e CC BY-SA nella slide dei crediti.
