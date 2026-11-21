# TOOL-19 — «Verifica»: aprire le prove del vecchio strumento

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi (il convertitore; «Apri file» e il Drive da solo, dentro il registro TOOL-51)
- Livello: difficile
- Chi: —
- File: `packages/test-paper/src/parse.ts` (`parsePaper`), `apps/verifica/src/work.ts` (`migrateWork`, oggi
  solo file `estia-tool`), `packages/tool-kit/src/google-drive.ts` (`listDriveFiles` filtra su `appProperties`
  `estiaTool`, riga 161: i file vecchi non si vedono), un convertitore nuovo in `packages/test-paper/src/`
- Esempio: il formato vecchio, `tools/verifiche/packages/prove/src/regole.ts` (`provaManoSchema`,
  `domandeDaJson`), `tools/verifiche/apps/web/src/lib/file.ts` e `tools/verifiche/apps/web/src/lib/valida.ts`
- Controllo: test del convertitore su file d'esempio **inventati** (uno per tipo di esercizio, uno con figure,
  uno con la semplificata), e2e di `apps/verifica` che apre un file vecchio, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. I docenti hanno le prove del vecchio strumento come `.json`
(«Scarica») e nella cartella «Verifiche» del Drive: il nuovo non le apre, e il Drive non le elenca.
Attenzione: `[[a|b]]` nel vecchio era una scelta dentro il testo, nel nuovo sono risposte accettate
(`packages/test-paper/src/model.ts` riga 61): il convertitore deve tradurlo (vedi TOOL-20 punto 4).

**Modo** (decisione 2026-11-21): il convertitore serve nei due modi e va fatto per primo; «Apri file» e il Drive
sono dello strumento da solo. Dentro il registro le prove vecchie si caricano nell'archivio del registro con lo
stesso convertitore: TOOL-51.

Fatto quando:

1. La conversione è una funzione pura in `packages/test-paper`, testata, che non perde testo: un campo che non
   sa mettere finisce in un riepilogo, non sparisce (tipo o campo che il modello nuovo non ha ancora:
   TOOL-20..TOOL-26). TOOL-51 la usa così com'è.
2. Da solo, «Apri file» riconosce un file del vecchio strumento e lo converte in una prova nuova, con il
   riepilogo di quello che non si è potuto portare.
3. Da solo, dal Drive si sceglie un file vecchio (selettore del Drive o cartella «Verifiche»): la copia
   convertita si salva come file nuovo dello strumento, l'originale non si tocca.
