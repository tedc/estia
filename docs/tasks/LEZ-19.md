# LEZ-19 — «Lezioni»: la vista degli studenti come materiale della Didattica

- Priorità: P2
- Area: Strumenti separati › Lezioni (registro)
- Modo: dentro il registro
- Livello: media
- Chi: —
- File: i materiali di DID-1; il modulo della presentazione dell'API (LEZ-6); `projectDeck` di LEZ-2
- Esempio: `docs/tasks/DID-1.md`; la tabella «dove va ogni parte» del piano `docs/plans/2026-11-21-lezioni.md` §4
- Controllo: e2e (uno studente vede le slide senza note; una famiglia vede il segnaposto al posto di
  un'immagine art. 70-bis; una presentazione con una licenza sconosciuta non si pubblica e dice perché),
  `pnpm check`

Dipende da DID-1, LEZ-12 e LEZ-28.

Fatto quando:

1. Un materiale di DID-1 punta a una versione, con «slide», «dispensa» o tutte e due, e le slide scelte.
2. Il server costruisce la vista con `projectDeck()` per studenti o famiglie; il testo di studio solo se il docente
   lo include (LEZ-28).
3. Pubblicare chiede a ogni immagine mostrata una base diversa da «nessuna» e una licenza diversa da
   «sconosciuta»; i crediti in fondo.
4. Le risorse «Da far esplorare» possono diventare materiali della classe con il QR, per casa.
