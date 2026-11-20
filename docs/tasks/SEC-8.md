# SEC-8 — Nessun oracolo di identità tra scuole

- Priorità: P1
- Area: Sicurezza › Isolamento tra scuole
- Livello: difficile
- Chi: —
- File: la ricerca globale per email `apps/api/src/people/people.service.ts` (`findOrCreateUser` righe 503-515,
  `addMember` righe 104-124, `listMembers` righe 62-77, `linkStudentAccount`), il contratto
  `packages/contracts/src/people.ts`
- Esempio: l'invito con link monouso già usato per le password (`sendResetPassword`); SEC-2 per la parte delle
  credenziali
- Controllo: e2e dell'API con due scuole (la risposta è la stessa che l'email esista o no; l'utente
  esistente non è iscritto finché non accetta; la scuola B vede il nome che ha scritto lei, non quello
  della scuola A), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M7). L'account unico
su più scuole è una scelta voluta (un genitore con figli in due scuole). Ma chi amministra la scuola A,
aggiungendo un'email, scopre se esiste sulla piattaforma, ne legge il nome scelto da un'altra scuola,
prova un codice fiscale indovinato (la risposta `tax_code_mismatch` lo conferma) e aggancia la persona
alla propria scuola senza consenso. Dati di identità attraversano il confine tra scuole.

Fatto quando:

1. Se l'email è di un utente senza iscrizione in questa scuola, si crea un invito in attesa che la
   persona accetta dopo l'accesso, o il legame avviene solo per codice fiscale SPID/CIE al primo accesso.
2. La risposta di `POST /members` è la stessa che l'email esista o no; il ramo `tax_code_mismatch`
   verso dati di altre scuole sparisce.
3. Il nome mostrato è salvato per iscrizione (migrazione additiva) e gli elenchi restituiscono quello.
4. Stesse regole per `linkStudentAccount` e per il passaggio di consegne della presidenza.
5. La scelta è in `docs/decisions.md`.
