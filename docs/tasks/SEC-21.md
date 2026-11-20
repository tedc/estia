# SEC-21 — Esportazione dei dati e tempi di conservazione

- Priorità: P2
- Area: Privacy › Diritti degli interessati
- Livello: difficile
- Chi: —
- File: il profilo `apps/api/src/me/me.controller.ts`, il worker `apps/api/src/worker.ts` (righe 48-85, l'unica
  cancellazione è `eraseDueMad`), `docs/data-model.md` (riga 362), `docs/compliance/gdpr.md`,
  `docs/rules/privacy-ai.md`
- Esempio: la cancellazione delle MAD in `apps/api/src/worker/mad.ts`; la scheda umana `docs/tasks/PLAN-7.md`
  per la conservazione dei piani
- Controllo: e2e dell'API (la segreteria chiede l'esportazione di uno studente e riceve JSON e PDF con atti,
  piani, consensi e registro delle letture; la richiesta è registrata; un docente riceve 403; il worker
  cancella le righe scadute e lascia `actorKind: 'system'`), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B24, B25). Non c'è
modo di dare a una persona la copia dei suoi dati (art. 15 e 20 GDPR): la segreteria deve raccoglierli a
mano entro un mese, e chi ha letto i dati particolari dipende da SEC-11. I tempi di conservazione non
sono definiti per quasi nessuna tabella (`docs/data-model.md` lo dice) e il worker non cancella niente
oltre alle MAD. I tempi vanno decisi con il DPO: il codice prepara il meccanismo.

Fatto quando:

1. `POST /students/:id/data-export` (presidenza e segreteria, registrato), costruito dal worker, produce
   JSON e PDF; una variante per il personale e per gli studenti maggiorenni dal proprio profilo.
2. `docs/compliance/gdpr.md` dice come si rispondono accesso e portabilità.
3. `docs/data-model.md` ha una colonna di conservazione per gruppo di tabelle, con valori iniziali che la
   scuola cambia (un gruppo di `apps/api/src/school-settings/criteria.ts`), da confermare con il DPO.
4. Il worker cancella ogni giorno le righe scadute (notifiche inviate, iscrizioni push revocate,
   graduatorie scadute, dati particolari N anni dopo l'uscita dello studente), pseudonimizza dove l'atto
   va tenuto e registra ogni passaggio come `actorKind: 'system'`.
5. Una scheda per gruppo di tabelle che resta da fare.
