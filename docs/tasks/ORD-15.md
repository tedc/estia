# ORD-15 — Certificazione delle competenze di fine primaria e fine primo ciclo

- Priorità: P1
- Area: Scrutinio › Certificazione delle competenze
- Livello: media
- Chi: —
- File: `packages/domain/src/competences.ts` (oggi solo il modello `DM_9_2010_MODEL`), i contratti
  `packages/contracts/src/competences.ts` (anni 1–5 senza ordine), la tabella in
  `packages/db/src/schema/competences.ts`, la pagina `apps/web/src/app/(app)/competenze/page.tsx`
- Esempio: `DM_9_2010_MODEL` e `checkCertificate` in `packages/domain/src/competences.ts`
- Controllo: test di dominio sui modelli nuovi, e2e dell'API e della webapp con `expectAccessible`, poi
  `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. I modelli di certificazione delle competenze di fine
primaria e di fine primo ciclo vengono dal DM 14/2024 (numero e allegati da verificare, ORD-30). Il registro ha già i modelli come dati. Dopo ORD-2.

Fatto quando:

1. **I modelli del DM 14/2024** per fine primaria e fine primo ciclo (e quello del CPIA) stanno nel
   dominio come valori iniziali, accanto al DM 9/2010; il testo delle voci si controlla sull'allegato
   ufficiale (ORD-30), e così se lo stesso decreto cambia anche il modello del biennio.
2. **Il modello sa il suo ordine**, oltre agli anni: in un omnicomprensivo la 5ª primaria e la 5ª
   superiore non si confondono. Il campo nuovo è facoltativo nel contratto.
3. **Quando si compila**: allo scrutinio finale della 5ª primaria; per il primo ciclo solo per chi supera
   l'esame (ORD-31).
4. Le parti INVALSI del modello del primo ciclo si lasciano da completare a chi le riceve, senza
   importare dati individuali.
5. Consegna alla famiglia in registro e su carta; copia alla scuola successiva come riferimento (ORD-7).
