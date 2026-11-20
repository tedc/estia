# ORD-18 — Primaria: team dei contitolari, tempo scuola e compresenze

- Priorità: P1
- Area: Struttura › Primaria
- Livello: difficile
- Chi: —
- File: le cattedre e i tipi `TEACHING_KINDS` in `packages/domain/src/vocabulary.ts`, la classe e il monte
  ore annuo in `packages/db/src/schema/structure.ts`, l'orario in `packages/db/src/schema/timetable.ts`, i
  ruoli `ROLES` in `packages/domain/src/vocabulary.ts`
- Esempio: le cattedre in compresenza di oggi (`lab_codocent` e `support` in `TEACHING_KINDS`); la firma
  delle compresenze la completa REG-17, da non duplicare
- Controllo: test di dominio, e2e dell'API e della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. La primaria lavora per team di docenti contitolari,
con tempo scuola di 24, 27, fino a 30 o 40 ore (DPR 89/2009, art. 4); nel tempo pieno la mensa è tempo
scuola. Dopo ORD-2.

Fatto quando:

1. **Il tempo scuola** della classe è un dato (24, 27, 30, 40 ore e altri valori della scuola), per
   primaria e media (tempo normale, prolungato); il monte ore annuo si propone da lì.
2. **Il team**: chi sono i contitolari della classe, chi è il docente prevalente (ruolo in coda a
   `ROLES`), sostegno contitolare, specialisti.
3. **Le compresenze** si firmano come in REG-17 (che le completa per tutti gli ordini); qui solo il
   conto delle ore di compresenza del team, per classe.
4. **La programmazione settimanale del team** è un incontro con presenze e verbale breve, e il
   verbale è un modello di documento della scuola (DOC-11). Le ore dal contratto sono da verificare (ORD-30).
5. **Pluriclassi**: una classe con alunni di più anni, ognuno con il suo anno di corso.
