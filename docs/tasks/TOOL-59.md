# TOOL-59 — Il preside dentro il registro apre uno strumento del cassetto: che cosa vede?

- Priorità: P2
- Area: Strumenti separati › cassetto del docente (decisione)
- Modo: dentro il registro
- Livello: umano
- Chi: — (serve una decisione dell’umano)
- File: `apps/verifica/src/app/inside.tsx`, `apps/lezioni/src/components/drawer/inside.tsx`; `docs/decisions.md`
- Esempio: la decisione 2026-11-22 «Il cassetto del docente: letto solo dall’autore anche nel database»
- Controllo: la decisione in `docs/decisions.md`, poi una scheda per gli strumenti

Il cassetto è solo di chi insegna (`drawer_teachers_only`). Un preside che apre «Verifica» o «Lezioni» dentro il registro vede l’elenco con l’errore «Il cassetto è dei docenti» e non può salvare (revisione di TOOL-49, 22/11). Possibilità: lo strumento lavora da solo (browser e file) per chi non insegna; oppure il preside ha un suo cassetto; oppure lo strumento non si apre.

Fatto quando:

1. L’umano ha scelto, e la scelta è una voce datata in `docs/decisions.md`.
