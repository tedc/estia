# DOC-20 — Segnalazioni riservate: infortunio, bullismo, disagio

- Priorità: P2
- Area: Documenti › Riservati
- Livello: difficile
- Chi: —
- File: le note di salute (art. 9 GDPR, ogni lettura registrata) in `packages/db/src/schema/health.ts`, il
  protocollo riservato in `apps/api/src/protocol/reserved.ts` (`mayReadReserved`), l'orario della classe per il
  prefill in `packages/db/src/schema/timetable.ts`, `docs/rules/privacy-ai.md`
- Esempio: il protocollo riservato (`apps/api/src/protocol/reserved.ts`)
- Controllo: test RLS e e2e dell'API (solo destinatari e presidenza vedono; nessuna fonte AI; ogni lettura in
  `audit_log`), poi `pnpm check`

Deciso dall'umano il 20/11: automatizzare ogni documento. Alcuni contengono dati delicati: la relazione
sull'infortunio di uno studente o di un dipendente, la segnalazione di bullismo o cyberbullismo al referente
(L. 71/2017, modificata dalla L. 70/2024: da verificare in DOC-22), la segnalazione di disagio al dirigente. Oggi sono .docx mandati per email.

Fatto quando:

1. **Visibilità «riservata»** per un modello (DOC-1): solo chi scrive, i destinatari scelti dalla scuola e la
   presidenza; mai nel cruscotto generale con i dettagli, solo «1 segnalazione da leggere».
2. **Infortunio**: prefill di classe, ora, aula e docente in servizio dall'orario; avviso subito alla segreteria;
   protocollo riservato. I termini della denuncia INAIL sono da verificare (DOC-22) prima di mostrarli.
3. **Bullismo e disagio**: modello con i campi della scuola, protocollo riservato, mai alle famiglie se non per
   scelta della presidenza.
4. **Niente AI** su questi modelli: nessuna fonte passa a un modello AI.
5. Annullamento con motivo come gli altri atti; tempi di conservazione da decidere con il DPO (come PLAN-7).
6. **Carta**: la segnalazione si può fare su carta e la segreteria la registra con la scansione (DOC-6), con la
   stessa visibilità riservata.
