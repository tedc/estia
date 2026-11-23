# TOOL-61 — Il cassetto per gli strumenti collegati da fuori: i permessi `drawer.read` e `drawer.write`

- Priorità: P2
- Area: Strumenti separati › collegamento (PRV-2)
- Modo: da solo
- Livello: difficile
- Chi: —
- File: `apps/api/src/client-access/`, `SCOPE_CAPABILITY`, `packages/contracts/src/tools.ts`; una migrazione se i permessi sono un enumerato
- Esempio: i permessi di TOOL-0 (`assessments.read`, `grade_proposals.write`) e `SCOPE_CAPABILITY`
- Controllo: e2e dell’API con un token di uno strumento collegato: legge e scrive solo il cassetto del docente che ha dato il consenso; `pnpm check`

Dentro il registro «Verifica» e «Lezioni» usano il cassetto con la sessione (TOOL-49, LEZ-7). Uno strumento pubblicato da solo e collegato con OAuth (PRV-2) non ha ancora un permesso per il cassetto: le prove e le lezioni restano nel browser e nei file.

Fatto quando:

1. Due permessi nuovi in fondo all’elenco, con la loro capacità (`teaching`).
2. Rotte `/client/drawer/…` con la RLS del proprietario (`asDrawerOwner`), il conflitto 409 e l’unione di `lesson_deck`.
