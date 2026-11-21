# TOOL-57 — Appunti sugli studenti: dove e con quali regole?

- Priorità: P2
- Area: Registro › Dati personali degli studenti (decisione)
- Modo: dentro il registro
- Livello: umano
- Chi: — (serve una decisione dell'umano)
- File: `docs/decisions.md`; `docs/rules/privacy-ai.md` (dati particolari, conservazione); `docs/data-model.md`
  (durata di conservazione); `docs/compliance/gdpr.md`
- Esempio: il confine della decisione 2026-11-21 «Il cassetto del docente» in `docs/decisions.md`; il «taccuino»
  di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §10, fuori dal piano)
- Controllo: la decisione in `docs/decisions.md`, poi le schede che ne vengono

Il cassetto del docente (TOOL-48, TOOL-56) tiene appunti di didattica, mai appunti sugli studenti. Ma i docenti
gli appunti su uno studente li prendono (com'è andata l'interrogazione, che cosa gli serve, che cosa ha detto la
famiglia): oggi su carta, in un quaderno o in un file personale, come il «taccuino» di arthistory. Sono dati
personali di minori, a volte particolari (salute, BES/DSA), e chiedono regole che il cassetto non ha.

Domande per l'umano:

- Servono nel registro, o bastano le annotazioni che ci sono già (note, osservazioni, PDP e PEI)?
- Se servono: chi li legge (solo l'autore, il consiglio di classe, il coordinatore), per quanto tempo si tengono
  (fine dell'anno, fine del ciclo) e se la famiglia o lo studente maggiorenne li vede con una richiesta di accesso
  (art. 15 GDPR).
- I dati particolari restano esclusi, o vanno nelle tabelle separate con audit di ogni lettura
  (`docs/rules/privacy-ai.md`)?
- Chi li cancella alla scadenza, e come si concilia con «mai perdere un atto» (sono atti o appunti personali?).

Fatto quando:

1. L'umano ha scelto, e la scelta è una voce datata in `docs/decisions.md`.
2. Se servono nel registro, una scheda nuova con tabella, RLS, conservazione in `docs/data-model.md` e test.
