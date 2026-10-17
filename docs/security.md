# Sicurezza

Base per il sistema di gestione della sicurezza delle informazioni (ISO/IEC 27001:2022). La
certificazione riguarda l'**organizzazione** che gestisce il servizio, non solo il codice: questo
documento raccoglie i controlli tecnici che il codice deve già rispettare.

## Controlli già nel codice

| Controllo                               | Dove                                              |
|-----------------------------------------|---------------------------------------------------|
| Isolamento tra scuole (RLS)             | `packages/db/drizzle/0001_rls.sql`, `docs/architecture.md` |
| Minimo privilegio sul database          | ruolo `registro_app`, `docs/rules/database.md`    |
| Registro delle azioni non modificabile  | `audit_log`, solo `INSERT`/`SELECT`               |
| Test isolati dalla produzione           | `packages/db/src/test-guard.ts`                   |
| Configurazione validata all'avvio       | `apps/api/src/config.ts`                          |
| Segreti fuori dal repository            | `.gitignore`, `.env.example`                      |

## Da fare

- Autenticazione forte per i ruoli amministrativi (secondo fattore).
- Cifratura dei backup, prova periodica di ripristino, conservazione in UE.
- Procedura di risposta agli incidenti e notifica al Garante entro 72 ore (GDPR art. 33).
- Analisi delle dipendenze in CI e aggiornamenti periodici.
- Test di penetrazione prima della prima scuola in produzione.

Segnalazioni di vulnerabilità: `SECURITY.md`.
