# ORA-2 — Dati del generatore dell'orario

- Priorità: P1
- Area: Orario › Generatore (`docs/plans/2026-11-04-generatore-orario.md`)
- Livello: difficile (migrazione)
- Chi: —
- File: `packages/db/src/schema/structure.ts` (`teachings`), una tabella nuova per i desiderata, le
  impostazioni della scuola (`apps/api/src/school-settings/`)
- Esempio: i parametri della scuola (`/segreteria/parametri`) e le righe con validità di `staff_contracts`
- Controllo: i test del database e del modulo, poi `pnpm check`
- Fatto quando: una cattedra ha le **ore settimanali** (anche per la compresenza `lab_codocent`), il
  **blocco** preferito (1, 2 o 3) e le **aule ammesse** (risorse di tipo laboratorio o palestra); la
  scuola ha le **impostazioni dell'orario** (giorni, ore del mattino, giorni e ore del pomeriggio,
  profilo liceo/tecnico/professionale/artistico, se accoglie i desiderata, pesi facoltativi); un
  docente ha per l'anno le **ore in cui non c'è** (rigide, le registra la segreteria) e i
  **desiderata** (giorno libero fra alcuni, ingresso dalla 2ª ora, uscita entro un'ora, massimo di
  ore al giorno) con lo stato (inviati, accolti nella bozza)
