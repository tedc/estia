# ORD-7 — Passaggio d'anno per ordine e continuità fra ordini dello stesso istituto

- Priorità: P1
- Area: Segreteria › Nuovo anno
- Livello: difficile
- Chi: —
- File: il passaggio d'anno in `packages/domain/src/secretariat.ts` (oggi «ammesso in 5ª → diplomato»),
  la schermata `apps/web/src/components/rollover.tsx`, l'anno in `apps/web/src/app/(app)/segreteria/anno/page.tsx`
- Esempio: i test del passaggio d'anno in `packages/domain/src/secretariat.test.ts`
- Controllo: test di dominio (3ª media che esce, 3ª infanzia che va in 1ª primaria, 5ª primaria che va
  in 1ª media dello stesso comprensivo), e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Oggi un alunno di 3ª media passerebbe in una «4ª» che
non esiste. Dopo ORD-3.

Fatto quando:

1. **L'anno finale** viene dalle regole dell'ordine, non da `level === 5`.
2. **Fine ordine nello stesso istituto**: chi finisce l'infanzia o la primaria di un comprensivo riceve
   la proposta di iscrizione alla 1ª dell'ordine successivo; la segreteria conferma la classe. Chi va in
   un'altra scuola esce come oggi.
3. **Chi esce** riceve l'esito giusto per l'ordine: diploma del primo ciclo dopo l'esame, fine
   dell'infanzia, fine della primaria.
4. Il passaggio fra ordini **porta con sé** i documenti di passaggio (scheda dell'infanzia, ORD-21;
   certificazione delle competenze, ORD-15) solo come riferimento, senza copiarli.
5. Ogni passaggio finisce in `audit_log`; un passaggio sbagliato si annulla con motivo.
