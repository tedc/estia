# SEC-2 — Nessuna password scelta da un amministratore

- Priorità: P0
- Area: Sicurezza › Isolamento tra scuole
- Livello: media
- Chi: —
- File: il contratto `packages/contracts/src/people.ts` (`AddMemberSchema.password`, righe 17-23), la creazione
  dell'utente `apps/api/src/people/people.service.ts` (`findOrCreateUser` righe 503-537, `addMember`
  righe 104-139), l'importazione `apps/api/src/secretariat/secretariat.service.ts` (righe 295-299)
- Esempio: l'invito con il link monouso che già esiste (`sendResetPassword`), provato in
  `apps/web/e2e/password.e2e.ts`
- Controllo: e2e dell'API (`POST /members` con `password` rifiutato; la persona riceve sempre l'invito;
  l'aggancio di un utente esistente a una nuova scuola è in `audit_log`), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, A2), gravità alta.
Chi aggiunge una persona del personale può sceglierne la password. Utenti e credenziali sono globali.
Se la persona entra poi come docente in una seconda scuola, la segreteria della prima conosce ancora la
password e, poiché per impostazione predefinita il personale accede con la password, entra nella
seconda scuola come quel docente: voti, assenze e note dei minori di un'altra scuola, a suo nome. La
seconda scuola non ne sa niente. Docenti su più istituti e supplenti lo rendono un caso comune.

Fatto quando:

1. `password` non c'è più in `AddMemberSchema` né in `prepareMember`: la credenziale nasce solo
   dall'invito monouso che la persona usa da sé. I client che la mandano ricevono un errore stabile.
2. Le credenziali già scelte da un amministratore sono marcate e chiedono il cambio al prossimo accesso
   (o sono invalidate, con un invito nuovo). Scelta in `docs/decisions.md`.
3. Quando un utente esistente viene agganciato a una nuova scuola: riga in `audit_log` e avviso alla
   persona per email. Il consenso della persona è trattato in SEC-8.
4. La webapp non offre più il campo password quando si aggiunge una persona.
