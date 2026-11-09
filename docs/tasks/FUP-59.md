# FUP-59 — Giustificazioni: motivi della scuola, data dell'assenza, libretto

- Priorità: P1
- Area: Assenze (PLAN-8, HYB-4)
- Livello: media
- Chi: —
- File: `apps/web/src/components/family.tsx` (`REASONS`), `apps/web/src/components/justifications.tsx`, `apps/api/src/register/register.service.ts`, `apps/api/src/school-settings/criteria.ts`, `apps/api/src/today/today.service.ts`
- Esempio: le categorie di nota di CONF-5 e le voci motivate di `STUDENT_ATHLETES`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: I motivi di giustificazione fissi in `family.tsx` diventano motivi della scuola, con quattro valori iniziali e una schermata per cambiarli. Il modulo della famiglia chiede i motivi con `?date=` la data dell'assenza, non quella di oggi. Il foglio stampato mostra anche l'anno. `/oggi` segnala le giustificazioni da libretto. Due voci: la giustificazione di carta vale subito o si conferma (all'inizio si conferma, come oggi); lo studente maggiorenne firma da sé il libretto (all'inizio sì).

Aperto da PLAN-8 e HYB-4 (9/11).
