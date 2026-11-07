# PRV-2 — I punteggi di «Correggi» come proposte di voto nel registro

- Priorità: P3
- Area: Registro di classe › Voti, con lo strumento `tools/verifiche`
- Livello: umano (scelte di privacy), poi difficile
- Chi: —
- File: da decidere; nel compositore `Correggi.tsx` (in `tools/verifiche`, che non si modifica da qui)
- Esempio: i voti per verifica di `apps/api/src/register/` e l'idea «l'AI propone, la persona decide»
  di `docs/rules/privacy-ai.md`
- Controllo: —
- Fatto quando: l'umano ha deciso come i punteggi passano al registro e la scheda è stata riscritta

Oggi «Correggi» non salva nulla e non conosce i nomi degli studenti: è una scelta voluta. Per portare
i voti nel registro serve deciderne una delle due: (a) il registro esporta l'elenco della classe e
il compositore lo usa solo nel browser, poi restituisce un file `studente;punti;voto proposto` che il
docente carica nella verifica e conferma voto per voto; (b) il compositore chiama l'API del registro
con l'accesso del docente (OAuth). La (a) non fa uscire dati dal registro verso un servizio esterno
ed è la candidata; la (b) richiede client registrati e consenso. In entrambi i casi il voto lo
conferma il docente, uno per uno o tutti insieme, e resta un atto del registro.
