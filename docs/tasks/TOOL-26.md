# TOOL-26 — «Verifica»: il foglio che sta nelle pagine, con l'intestazione e il piede del vecchio

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: `packages/test-paper/src/model.ts` (`PaperHeader`, `SheetLayout`, `DEFAULT_LAYOUT`),
  `apps/verifica/src/components/sheet.tsx` (`Header`), `apps/verifica/src/components/sheet-panel.tsx`,
  `apps/verifica/src/app/verifica.css` (`@page` fisso, riga 674), il QR del registro
  `packages/domain/src/qr-code.ts` (importabile dagli strumenti dopo TOOL-14)
- Esempio: la misura delle pagine `tools/verifiche/packages/prove/src/compositore/misura.ts`; i campi di
  impaginazione in `tools/verifiche/packages/prove/src/regole.ts` righe 500-565 (`fogli`, `spezzaEsercizi`,
  `nonSpezzare`, `margini`, `stacco`, `senzaRientro`, `intestazioneCompatta`, `etichettaNome`, `titoloNascosto`,
  `durataMin`, `firmaOgniFoglio`, `qrUrl`) e `minutiStimati`; il QR in
  `tools/verifiche/packages/prove/src/FoglioProva.tsx` (`CodiceQr`)
- Controllo: test di `packages/test-paper` (tempo stimato, valori iniziali), test di `apps/verifica` sulla
  misura, e2e con la stampa in PDF di Playwright (numero di pagine, nessun esercizio spezzato), poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Oggi il foglio va in stampa così come viene: non si sa in
quante facciate, gli esercizi si spezzano a metà, i margini sono fissi. Per un DSA e per le fotocopie contate
questo conta quanto il contenuto.

Fatto quando:

1. **Facciate**: il docente sceglie in quante facciate deve stare (1-8); lo strumento misura il foglio e dice
   se ci sta, dove cadono le interruzioni, e lascia mettere un'interruzione a mano; un esercizio non si spezza
   (o si spezza solo se il docente lo permette, per esercizio).
2. **Impaginazione DSA** completa: stacco fra gli esercizi, margini (normali, stretti, minimi), senza rientro,
   oltre a carattere, corpo, interlinea e spaziatura di oggi.
3. **Intestazione**: una riga in più scelta dal docente, classe e data già stampate, etichetta del nome
   («Nome e cognome», «Alunno/a»…), intestazione compatta, titolo nascosto.
4. **Durata** sul foglio (minuti) e **tempo stimato** dallo strumento in base agli esercizi, mostrato al
   docente; i minuti per tipo sono valori iniziali modificabili, non fissi.
5. **Nome e firma in fondo a ogni facciata** (acceso o spento) e **QR** facoltativo in fondo al foglio (un
   indirizzo o un testo del docente), con il disegno di `packages/domain/src/qr-code.ts`.
