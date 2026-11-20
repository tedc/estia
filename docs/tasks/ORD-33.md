# ORD-33 — La schermata dei parametri per ordine di scuola

- Priorità: P1
- Area: Parametri della scuola › Ordini di scuola
- Livello: media
- Chi: —
- File: la schermata `apps/web/src/app/(app)/segreteria/parametri/page.tsx` e i suoi blocchi in
  `apps/web/src/app/(app)/segreteria/parametri/`, i contratti dei parametri in `packages/contracts/src/`
- Esempio: il blocco `apps/web/src/app/(app)/segreteria/parametri/scrutiny-settings-block.tsx`
- Controllo: test dei componenti, e2e della webapp con una scuola di due ordini e `expectAccessible`, poi
  `pnpm check`

Deciso dall'umano il 20/11: un registro solo, regole per ordine con i valori della legge, la scuola
cambia ciò che la legge lascia a lei. Separata da ORD-3, che fa dominio, tabella e API. Dopo ORD-3.

Fatto quando:

1. **Un blocco per ogni ordine attivo** nella scuola mostra le regole dell'ordine (ORD-3); una scuola con
   un ordine solo vede la schermata di oggi.
2. **Ciò che fissa la legge** si vede ma non si cambia, con la norma scritta accanto; ciò che è «da
   verificare» (ORD-30) è segnato come tale.
3. **Ciò che la scuola cambia** si salva per ordine; «torna al valore iniziale» riporta alla legge o al
   valore della scuola.
4. Accessibile da tastiera, `lang="it"`, contrasto AA.
