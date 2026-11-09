# FUP-69 — Campo numerico dei moduli e schema d'uscita delle impostazioni

- Priorità: P2
- Area: Pulizia della webapp (CONF-2, CONF-3, CONF-7)
- Livello: facile
- Chi: —
- File: `apps/web/src/components/fields.tsx`, `packages/contracts/src/school-settings.ts`, `apps/api/src/notifications/school-notification-defaults.service.ts`, `apps/api/src/school-settings/criteria.ts`
- Esempio: `SelectField` e `DateField` in `apps/web/src/components/fields.tsx`
- Controllo: `pnpm check` con la nuova forma dei contratti
- Fatto quando: `NumberField` su React Aria in `fields.tsx` sostituisce i 36 file con `type="number"` nativo, così l'accessibilità segue lo stile comune. `RiskSettingsSchema` si divide in ingresso e uscita, con `attendanceWarningShare` obbligatorio in uscita. La scelta «torna al suggerimento» delle notifiche cancella la riga invece di salvare il modo suggerito, e la presidenza sceglie anche il modo dell'invito (oggi fisso: email subito).

Aperto da CONF-2, CONF-3, CONF-7 (8/11).
