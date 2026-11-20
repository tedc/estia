# ORD-21 — Infanzia: osservazioni, profilo in uscita e scheda di passaggio

- Priorità: P2
- Area: Registro › Infanzia
- Livello: media
- Chi: —
- File: le note e i documenti dello studente (`packages/domain/src/notes.ts`, `packages/domain/src/documents.ts`),
  la stampa `apps/web/src/components/print-sheet.tsx`
- Esempio: il ciclo bozza → inviato → approvato in `packages/domain/src/documents.ts`
- Controllo: test di dominio, e2e dell'API e della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola, e niente documenti fatti a mano fuori dal registro.
L'infanzia non valuta con voti: osserva e documenta. La scheda di passaggio verso la primaria è una prassi
locale, non un modello nazionale (da verificare, ORD-30). Dopo ORD-20.

Fatto quando:

1. **Le osservazioni** per bambino si scrivono quando servono, con il campo di esperienza; le vedono
   solo i docenti della sezione e chi la scuola sceglie.
2. **Il profilo in uscita** e la **scheda di passaggio** sono modelli della scuola (il documento di passaggio di DOC-18), con i dati
   del registro già scritti; i docenti li compilano dalle osservazioni.
3. **La consegna** alla primaria dello stesso istituto è un passaggio interno (ORD-7); verso un'altra
   scuola si stampa o si esporta.
4. La famiglia vede ciò che la scuola sceglie di mostrare.
5. L'AI può proporre una bozza dalle osservazioni, senza nomi al modello; la persona conferma.
