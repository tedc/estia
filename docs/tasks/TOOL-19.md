# TOOL-19 — «Verifica»: aprire le prove del vecchio strumento

- Priorità: P1
- Area: Strumenti separati › Verifica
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

Fatto quando:

1. «Apri file» riconosce un file del vecchio strumento e lo converte in una prova nuova, con un riepilogo di
   quello che non si è potuto portare (tipo o campo che il modello nuovo non ha ancora: TOOL-20..TOOL-26).
2. Dal Drive si sceglie un file vecchio (selettore del Drive o cartella «Verifiche»): la copia convertita si
   salva come file nuovo dello strumento, l'originale non si tocca.
3. La conversione è una funzione pura, testata, che non perde testo: un campo che non sa mettere finisce nel
   riepilogo, non sparisce.
