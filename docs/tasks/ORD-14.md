# ORD-14 — Consiglio di orientamento della terza media

- Priorità: P1
- Area: Scrutinio › Primo ciclo
- Livello: media
- Chi: —
- File: i documenti degli studenti come in `packages/domain/src/student-plans.ts`, la stampa
  `apps/web/src/components/print-sheet.tsx`, la famiglia in `apps/web/src/app/(app)/famiglia/`
- Esempio: un modello di documento della scuola (DOC-1) con il ciclo bozza → inviato → approvato di
  `packages/domain/src/documents.ts`
- Controllo: test di dominio, e2e dell'API e della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola, e niente documenti fatti a mano fuori dal registro.
Il consiglio di orientamento della 3ª media ha un modello nazionale (DM 229/2024): oggi si compila su un
.docx. Dopo ORD-2.

Fatto quando:

1. **Il modello** del consiglio di orientamento è un modello di documento (DOC-1) con i campi del modello nazionale (da
   verificare sul testo, ORD-30); la scuola può aggiungere campi.
2. **Il consiglio di classe lo compila** per ogni alunno di 3ª, con i dati del registro già scritti
   (classe, anno, percorso); lo approva allo scrutinio del primo periodo, o quando la scuola sceglie.
3. **La famiglia lo riceve** nel registro e conferma la presa visione; anche su carta con ricevuta.
4. **Si esporta** in un formato da caricare dove il ministero chiede (da verificare, ORD-30).
5. L'AI può proporre una bozza del testo dai dati del registro; la persona conferma, con `actorKind: 'agent'`.
