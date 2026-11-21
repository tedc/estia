# Privacy e AI

Il registro tratta dati di minori, anche particolari (salute, disabilità, BES/DSA). Le regole
qui sono vincoli di codice, non buone intenzioni. Riferimenti: `docs/compliance/gdpr.md`,
`docs/compliance/ai-act.md`.

## Dati personali

- **Minimizzazione**: ogni endpoint restituisce solo i campi che servono a quel ruolo.
- **Mai dati personali nei log**: id sì, nomi, email, voti e testi liberi no.
- **Dati particolari** (PEI, PDP, certificazioni) in tabelle separate, con accesso ristretto e
  audit di ogni lettura. In pratica: chi legge passa da `actions.recordedRead()`
  (`apps/api/src/common/actions.ts`), che scrive una riga senza contenuto (`studentId`, conteggi)
  e registra anche i rifiuti; `specialRelation()` dentro `actions.read()` fa fallire `pnpm check`
  (`scripts/check-special-reads.mjs`). La presidenza consulta le righe con `GET /audit-log`.
- **Conservazione**: ogni tabella ha una durata di conservazione documentata in `docs/data-model.md`.

## Modelli AI (quando arriveranno)

Principi già provati in arthistory, da mantenere:

1. **Registro dei fornitori**: ogni modello è dichiarato con dove tratta i dati, se addestra sui
   contenuti e se può ricevere dati personali. Le capacità sono dichiarate, non dedotte dal nome.
2. **Un solo punto di chiamata**, che controlla i vincoli e **fallisce con un errore chiaro**
   invece di ripiegare in silenzio su un altro fornitore.
3. **Il nome dello studente non arriva mai al modello.** Viaggia in un campo separato e resta
   nel database. Le immagini sono trattate come identificabili.
4. **L'AI propone, la persona conferma.** Un voto, un giudizio o un documento generato è una
   bozza finché un docente non lo conferma; il calcolo del voto lo fa il codice, non il modello.
5. **Tutto tracciato**: ogni chiamata e ogni azione assistita in `audit_log` con
   `actorKind: 'agent'`, modello usato e chi ha confermato.
6. **Solo fornitori con trattamento in UE o con garanzie adeguate**. Esclusi i fornitori
   bloccati dal Garante per il trattamento dei dati degli utenti italiani.
