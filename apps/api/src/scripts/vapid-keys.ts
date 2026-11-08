import { generateVapidKeys } from '../worker/web-push';

/**
 * Prints a new VAPID key pair for `.env` (NOT-3): `pnpm --filter @registro/api vapid-keys`.
 * One pair per environment; changing it later makes every browser subscribe again.
 */
const keys = generateVapidKeys();
process.stdout.write(`VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`);
