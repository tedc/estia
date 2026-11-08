export const APP_CONFIG = Symbol('APP_CONFIG');
export const DATABASE = Symbol('DATABASE');
export const AUTH = Symbol('AUTH');
// The registro_auth connection: users and auth tables only, never school data.
export const AUTH_DATABASE = Symbol('AUTH_DATABASE');
// Where attachment bytes live (src/storage/storage.ts).
export const STORAGE = Symbol('STORAGE');
// The pagoPA payment partner (src/payment-gateway/gateway.ts).
export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
/** The JSON logger (`src/common/logger.ts`). */
export const LOGGER = Symbol('LOGGER');
// The antivirus run on attachments before they are stored (src/storage/virus-scanner.ts).
export const VIRUS_SCANNER = Symbol('VIRUS_SCANNER');
// The school's PEC mailbox (src/protocol/pec-gateway.ts).
export const PEC_GATEWAY = Symbol('PEC_GATEWAY');
// The conservatore of the daily register of protocol (src/protocol/preservation-gateway.ts).
export const PRESERVATION_GATEWAY = Symbol('PRESERVATION_GATEWAY');
