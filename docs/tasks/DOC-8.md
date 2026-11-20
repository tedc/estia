# DOC-8 — Programma svolto completo e presa visione dei rappresentanti

- Priorità: P1
- Area: Documenti › Programma svolto
- Livello: media
- Chi: —
- File: la bozza di oggi in `apps/api/src/documents/documents.service.ts` e `taughtProgrammeDraft` in
  `packages/domain/src/documents.ts`; lezioni, firme, compiti e tag in `packages/db/src/schema/register.ts`
  (`lessons`, `lesson_signatures`, `homework_assignments`, `lesson_tags`, `lesson_topic_revisions`)
- Esempio: la bozza dagli argomenti firmati, mese per mese, senza doppioni (oggi)
- Controllo: test del dominio e e2e dell'API (compresenza e supplenza comprese, compiti, tag), poi `pnpm check`

Deciso dall'umano il 20/11: tra i documenti da automatizzare c'è il programma svolto. È il più pesante a fine
anno ed è quasi tutto nel registro. Oggi la bozza prende solo le lezioni firmate dal titolare della cattedra.
Dipende da REG-17 (firma completa: compresenze, sostegno, attività svolte).

Fatto quando:

1. **Fonte completa**: argomenti delle lezioni della cattedra firmate dal titolare, in compresenza e in
   supplenza nella stessa materia (si sceglie se includerle; valore iniziale: sì), con il testo corrente
   dopo le correzioni (REG-3).
2. **In più, se il modello lo chiede**: compiti assegnati, lezioni con tag (educazione civica, orientamento),
   ore svolte rispetto al monte ore, numero delle verifiche.
3. **Raggruppamento** scelto dal modello: per mese (oggi) o per periodo didattico della scuola.
4. **Presa visione dei rappresentanti degli studenti** (superiori), se il modello la chiede: firma nel registro
   o su carta (DOC-6). È prassi delle scuole, non legge: resta una scelta del modello.
5. Diventa un modello iniziale del motore (DOC-1), con la fonte di DOC-2; il tipo `taught_programme` di oggi
   resta compatibile.
