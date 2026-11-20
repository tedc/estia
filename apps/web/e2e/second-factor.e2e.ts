import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

/** The six digits an authenticator app shows now for its key (RFC 6238, SHA-1, 30 s). */
function totpNow(base32: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of base32.replace(/=+$/, '').toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = (mac[mac.length - 1] as number) & 0x0f;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/**
 * SEC-4: a member of the personnel turns on the authenticator app from «Sicurezza», keeps the
 * recovery codes, and from then on the sign-in asks the code after the password. Turned off at
 * the end. The collaboratrice scolastica of the demo school: only the phone project signs her in.
 */
test.describe('secondo fattore', () => {
  test('si attiva dal profilo, poi l’accesso chiede il codice', async ({ page }) => {
    await signInWithPassword(page, demo().assistantEmail);
    await expect(page).not.toHaveURL(/\/accedi/);
    await page.goto('/sicurezza');
    await expect(page.getByRole('heading', { name: 'Sicurezza dell’accesso' })).toBeVisible();
    await expect(page.getByText('solo password', { exact: true })).toBeVisible();
    await expectAccessible(page);

    await page.getByLabel('La tua password, per attivarlo').fill(demo().password);
    await page.getByRole('button', { name: 'Attiva il secondo fattore' }).click();
    await expect(
      page.getByRole('img', { name: 'Codice QR per l’app di autenticazione' }),
    ).toBeVisible();
    const key = (await page.locator('code').first().textContent()) ?? '';
    expect(key).toMatch(/^[A-Z2-7]+=*$/);
    await expectAccessible(page);
    await page.getByLabel('Codice di 6 cifre').fill(totpNow(key));
    await page.getByRole('button', { name: 'Conferma e attiva' }).click();
    await expect(page.getByRole('heading', { name: 'Codici di riserva' })).toBeVisible();
    await expect(page.getByText('secondo fattore attivo', { exact: true })).toBeVisible();
    await expectAccessible(page);

    // A new sign-in: the password, then the code of the app.
    await page.context().clearCookies();
    await signInWithPassword(page, demo().assistantEmail);
    await expect(page.getByLabel('Codice dell’app')).toBeVisible();
    await expectAccessible(page);
    await page.getByLabel('Codice dell’app').fill('000000');
    await page.getByRole('button', { name: 'Entra' }).click();
    await expect(page.getByText(/Il codice non è giusto/)).toBeVisible();
    await page.getByLabel('Codice dell’app').fill(totpNow(key));
    await page.getByRole('button', { name: 'Entra' }).click();
    await expect(page).not.toHaveURL(/\/accedi/);

    // Turned off again, on record, for the tests that follow.
    await page.goto('/sicurezza');
    await page.getByLabel('La tua password, per spegnerlo').fill(demo().password);
    await page.getByRole('button', { name: 'Spegni il secondo fattore' }).click();
    await expect(page.getByText('solo password', { exact: true })).toBeVisible();
  });
});
