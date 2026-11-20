# ORD-16 — Organi collegiali di ogni ordine: interclasse, intersezione, team

- Priorità: P1
- Area: Organi collegiali
- Livello: difficile
- Chi: —
- File: `BODY_KINDS`, `BODY_MEMBER_ROLES`, `ELECTORAL_CATEGORIES` e `DISCIPLINARY_BODIES` in
  `packages/domain/src/vocabulary.ts`, `packages/domain/src/bodies.ts`, `packages/db/src/schema/bodies.ts`,
  la pagina `apps/web/src/app/(app)/organi/page.tsx`
- Esempio: la voce `glo` aggiunta in coda a `BODY_KINDS`
- Controllo: test di dominio sulla composizione per ordine, e2e dell'API e della webapp con
  `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Oggi c'è solo il consiglio di classe. La primaria ha
il consiglio di interclasse, l'infanzia quello di intersezione (D.Lgs. 297/1994, art. 5); lo scrutinio
della primaria lo fanno i docenti contitolari. Dopo ORD-2.

Fatto quando:

1. In coda a `BODY_KINDS`: **consiglio di interclasse**, **consiglio di intersezione**, **team dei
   docenti contitolari**.
2. **La composizione per ordine** viene dalle regole dell'ordine: rappresentanti dei genitori per
   classe o sezione, nessuno studente nel primo ciclo, il numero dei genitori nel consiglio di classe della
   media. Valori iniziali dalla norma, da verificare in ORD-30.
3. **Le categorie elettorali** ammesse sono per ordine: nessuna elezione di studenti dove non ci sono.
4. Un consiglio di interclasse può raccogliere **classi parallele o un plesso**, a scelta della scuola.
5. Il team si crea **dalle cattedre della classe** in un tocco (ORD-18).
