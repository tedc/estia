# SEC-22 — Verifiche fuori dal repository: produzione, intrusione, ACN

- Priorità: P1
- Area: Sicurezza › Certificazione
- Livello: umano
- Chi: —
- File: il rapporto `docs/compliance/audit-sicurezza-2026-11-20.md`, `docs/compliance/acn.md`,
  `docs/compliance/gdpr.md`, `docs/deploy.md`, `docker/compose.production.yml`, `docs/security.md`
- Esempio: la scheda umana `docs/tasks/PLAN-7.md` (decisione con il DPO)
- Controllo: un verbale per ogni punto sotto, salvato in `docs/compliance/`, e le mancanze trovate
  trasformate in schede

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, sezione 6). L'audit
è stato fatto da agenti sul codice e sull'ambiente di sviluppo. Alcune cose si verificano solo sulla
macchina vera, con fornitori esterni o con persone che hanno un ruolo formale.

Fatto quando:

1. **Produzione**: il proxy davanti all'API manda HSTS e TLS corretto, sovrascrive `X-Forwarded-For`
   (o `TRUST_PROXY` ha i passaggi giusti); le variabili d'ambiente passano SEC-17; il Postgres non è
   raggiungibile da fuori; backup cifrati con un ripristino provato.
2. **SPID e CIE reali**: un accesso con iam-proxy-italia e un fornitore di prova AgID, dopo SEC-1, con
   la verifica che il codice fiscale si salvi e che un'identità diversa con la stessa email sia rifiutata.
3. **Limitatore in produzione**: SEC-3 provato sull'istanza vera dietro il suo proxy.
4. **Test di intrusione di terzi** su un'istanza di prova con dati inventati, dopo le schede P0 e P1;
   i risultati diventano schede.
5. **ACN e AgID**: i requisiti per la qualificazione dei servizi cloud della PA e le misure minime,
   confrontati con `docs/compliance/acn.md` e con questo rapporto; la documentazione richiesta
   (politiche, gestione degli incidenti, continuità).
6. **DPO**: i tempi di conservazione (SEC-21, PLAN-7) e la valutazione dei risultati A1 e A2 rispetto
   all'art. 33 GDPR, se un'istanza è già in uso.
7. `pnpm audit` ripetuto e le dipendenze aggiornate prima di ogni rilascio.
