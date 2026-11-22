---
description: Scrive una presentazione di «Lezioni» in un file, e la controlla finché non ci sono ERRORE
---
Scrivi una presentazione di «Lezioni» su: $ARGUMENTS
(argomento, materia e anno di corso; se ne manca uno, chiedilo prima di scrivere).

1. Leggi `docs/formats/lezioni.md` per intero: è l'unica fonte del formato. Prendi l'esempio di quella pagina
   come modello di forma, non di contenuto.
2. Scegli il preset: `storia-arte` per la storia dell'arte, `generic` per tutto il resto. Usa le sezioni, le
   mosse, le misure e i modelli di scheda di quel preset (tabella dei codici e «Le regole sono dati» nella
   stessa pagina; i valori sono in `packages/lesson-deck/src/presets.ts`).
3. Scrivi un solo file JSON, `"format": 1`, in una cartella fuori dal repository o nella cartella che ti è
   stata indicata (mai dentro `docs/`, `apps/` o `packages/`). Per ogni slide: un `id` corto e diverso
   (`s1`, `s2`, …), sezione, titolo, mossa, minuti, il testo proiettato, i punti chiave, il testo di studio
   (`notes.study`, scritto come un libro: non parla alla classe né al docente) e, se servono, le note private.
4. **Niente nomi di studenti né dati veri di persone.** Le immagini solo con una licenza e una base note
   (`public_domain`, `cc0`, `cc_by`, `cc_by_sa` con `basis: "licence"`), con didascalia, autore e fonte; se
   non le conosci, lascia la slide senza immagini. Mai `pickedBy: "teacher"`: le immagini le sceglie il docente.
5. Controlla il file:

   ```sh
   pnpm --filter @registro/lezioni check-deck <percorso/del/file.json>
   ```

   Correggi ogni riga **ERRORE** e ripeti il controllo finché non ce n'è più nessuna. Le righe **AVVISO** sono
   consigli: correggile se puoi farlo senza inventare, altrimenti lasciale e dille nel riassunto.
6. Chiudi con il percorso del file, il numero di slide e di minuti e gli AVVISO rimasti. Non caricare il file
   nel registro, non fare commit: lo apre e lo carica il docente.
