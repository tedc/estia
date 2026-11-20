# ORD-19 — Mensa: presenze al pasto, conteggio per il comune, diete

- Priorità: P1
- Area: Registro › Mensa
- Livello: difficile
- Chi: —
- File: il modulo nuovo apps/api/src/canteen (nuovo); le note sanitarie in `packages/db/src/schema/health.ts`;
  i consensi in `packages/db/src/schema/consents.ts`; la privacy in `docs/rules/privacy-ai.md`
- Esempio: un modulo con dominio, tabella con RLS ed endpoint (comando `modulo-api`)
- Controllo: test di dominio, test RLS in `packages/db/src/rls.test.ts`, e2e dell'API e della webapp sul
  telefono con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Per infanzia e primaria a tempo pieno, e per la media
a tempo prolungato, la mensa è un flusso di ogni giorno. Nel codice non c'è traccia.

Fatto quando:

1. **Presenza al pasto** dall'appello del mattino: chi è presente mangia, salvo chi esce prima; si
   corregge con un tocco.
2. **Il conteggio dei pasti** per plesso e giorno si manda al comune o alla ditta (stampa, CSV), entro
   un orario che sceglie la scuola.
3. **Le diete** (sanitarie, religiose, etiche): solo il tipo di dieta che serve alla cucina, con il
   consenso della famiglia, visibile solo a chi serve; mai la diagnosi (GDPR, art. 9).
4. **La vigilanza in mensa** è tempo scuola: si vede chi è di turno, come una lezione.
5. Quali classi o plessi hanno la mensa, e in quali giorni, lo sceglie la scuola.
