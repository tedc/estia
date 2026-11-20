# SEC-9 — Anagrafe e assenze solo a chi serve

- Priorità: P1
- Area: Sicurezza › Autorizzazione
- Livello: media
- Chi: —
- File: gli elenchi `apps/api/src/people/people.service.ts` (`listMembers` righe 62-77, `listStudents`
  righe 355-368), `STAFF_ROLES` in `apps/api/src/common/access.ts` (riga 20, `standingSubstitution` righe
  69-91 e 208-216), le assenze `apps/api/src/register/register.service.ts` (`listAttendance` righe 482-506),
  la sessione della webapp `apps/web/src/components/session.tsx` (riga 141)
- Esempio: `GET /staff-members`, l'elenco del solo personale (decisione del 21/10 in `docs/decisions.md`)
- Controllo: e2e dell'API (un docente senza cattedre riceve 403 o un elenco vuoto su `GET /students`,
  `GET /members`, `GET /classes/:id/enrollments`; un supplente legge le assenze del solo giorno della
  supplenza; le assenze di una classe precedente non tornano), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M8, B4). Riprodotto
con un docente senza cattedre: legge nome e data di nascita di tutti gli studenti, email e ruoli di
tutti i membri (anche studenti e genitori) e gli iscritti di classi non sue. La webapp carica `/members`
per ogni sessione del personale. Per le assenze, il controllo guarda solo la data `to`: con una sola
supplenza, anche futura, si legge lo storico della classe da inizio anno; il join sulle iscrizioni non
ha date e riporta anche eventi di classi precedenti.

Fatto quando:

1. `GET /students`, `GET /members` e `GET /classes/:id/enrollments` sono della segreteria e della
   presidenza, o filtrati sulle classi dove il docente ha una cattedra o una supplenza quel giorno.
   Stessa regola per i membri dei gruppi di studio.
2. La webapp carica `/staff-members` per i docenti al posto di `/members`.
3. In `listAttendance` ogni data del periodo è controllata: con una supplenza il periodo si restringe al
   giorno della supplenza, con una cattedra alle date della cattedra.
4. Il join sulle iscrizioni tiene conto di `startsOn` e `endsOn`.
