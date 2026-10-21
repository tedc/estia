# PWA-2 — Icona maskable con il margine di sicurezza

- Priorità: P2
- Area: Webapp
- Livello: facile
- Chi: —
- File: `apps/web/public/icon-192.png`, `apps/web/public/icon-512.png`, `apps/web/src/app/manifest.ts`
- Esempio: `apps/web/public/icon.svg`
- Controllo: `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: due file nuovi `icon-maskable-192.png` e `icon-maskable-512.png` con il disegno
  dentro il cerchio centrale dell'80% (zona sicura delle icone maskable) e lo sfondo pieno fino ai
  bordi; nel manifest le icone attuali restano `any` e le nuove sono `maskable`

Oggi le stesse PNG sono dichiarate `any` e `maskable`: su Android il sistema ritaglia l'icona e il
disegno, che arriva fino ai bordi, viene tagliato. Per generare le PNG basta `sharp`, che arriva già
con Next.js (non serve aggiungerlo come dipendenza), con un margine attorno all’SVG.
