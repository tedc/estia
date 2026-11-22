---
description: Corregge solo gli ERRORE di check-deck in un file di «Lezioni», senza riscrivere né riordinare
---
Correggi il file di «Lezioni»: $ARGUMENTS

1. Lancia il controllo e leggi le righe:

   ```sh
   pnpm --filter @registro/lezioni check-deck <percorso/del/file.json>
   ```

   Ogni riga dice il tipo (ERRORE o AVVISO), la riga del file, la slide, il campo, il codice e che cosa manca.
   I codici sono spiegati in `docs/formats/lezioni.md` › «I controlli».
2. Correggi **solo le righe ERRORE**, e solo il campo che indicano:
   - `file_invalid`: rimetti a posto la sintassi o il tipo del campo alla riga indicata (una virgola, una
     virgoletta, un numero scritto come testo), senza toccare il resto;
   - `image_basis_missing`, `image_licence_unknown`: se licenza e base dell'immagine sono scritte nella sua fonte
     (didascalia, attribuzione, citazione), riportale; se non lo sono, **non inventarle**: lascia l'ERRORE e
     dillo, perché le sceglie il docente.
3. Non riscrivere testi, non spostare, aggiungere o togliere slide, non cambiare gli `id`, non toccare gli
   AVVISO, `deckId`, `basedOn` e le immagini con `pickedBy: "teacher"`.
4. Ripeti il controllo finché non ci sono più ERRORE che si possono correggere. Chiudi con l'elenco di ciò che
   hai cambiato (riga e campo) e degli ERRORE rimasti. Niente caricamento nel registro, niente commit.
