# CONF-3 — Modalità di notifica predefinite della scuola

- Priorità: P2
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: media
- Chi: —
- File: `DEFAULT_NOTIFICATION_MODES` e `KIND_DEFAULT_MODES` in `packages/domain/src/notifications.ts`, `apps/api/src/common/notify.ts`, `apps/api/src/notifications/`, la schermata dei parametri
- Esempio: le preferenze personali di `apps/api/src/notifications/`; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: oggi sceglie solo la persona; la scuola non può decidere, per esempio, che assenze e ritardi arrivino subito alle famiglie per email. Tabella per scuola `school_notification_defaults(kind, channel, mode)` con RLS, che vale quando la persona non ha scelto; `effectiveMode` e `preferenceMatrix` la ricevono come parametro. Predefinito: le costanti di oggi. La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: tabella `school_notification_defaults` (RLS), `effectiveMode`/`preferenceMatrix` con la scelta della scuola, `GET/POST school/notification-defaults`, blocco «Notifiche alle persone» in Parametri; migrazione da generare (INTEGRATION-NOTES.md).
