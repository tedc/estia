# FUP-4 — «Nuova comunicazione» sa che cosa può pubblicare la persona

- Priorità: P1
- Area: Comunicazioni (CONF-4)
- Livello: media
- Chi: —
- File: `apps/api/src/communications/communications.service.ts`, `apps/api/src/communications/publisher.ts`, `packages/domain/src/communications.ts`, `apps/web/src/app/(app)/comunicazioni/nuova/page.tsx`
- Esempio: `mayPublish` con `publisherFor` nel servizio; `GET /me/permissions` per l'idea di un elenco personale
- Controllo: un e2e dell'API con referente di plesso, coordinatore e docente qualsiasi, un e2e web, poi `pnpm check`
- Fatto quando: Un endpoint `GET me/publishable-audiences` dice, per la persona e per ambito (`school`, `campus`, `class`, `people`), se può pubblicare e con quali plessi o classi, calcolato con `mayPublish` e la regola della scuola (nessuna seconda copia della regola). La schermata offre solo gli ambiti e i plessi o le classi che l'API accetterà: un docente non referente non vede più «Un plesso» e non riceve il 403 `site_head_required` per un ambito che la schermata gli offriva.

Aperto da CONF-4 (8/11): oggi la schermata filtra per regola, non per persona.
