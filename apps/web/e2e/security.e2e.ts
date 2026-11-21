import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// The security headers of the pages and the sign-in form that never sends a password in the
// address (SEC-13 of the security audit of 20/11).

for (const path of ['/', '/accedi', '/collega']) {
  test(`${path} manda CSP con nonce, niente cornici, niente X-Powered-By`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    const headers = response.headers();
    const csp = headers['content-security-policy'] ?? '';
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    for (const directive of [
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ])
      expect(csp).toContain(directive);
    expect(csp).toMatch(/connect-src 'self' http/);
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('same-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
    expect(headers['x-powered-by']).toBeUndefined();
  });
}

test('/scegli-password non manda il referrer', async ({ request }) => {
  const response = await request.get('/scegli-password?token=prova');
  expect(response.headers()['referrer-policy']).toBe('no-referrer');
});

test('il modulo di accesso va in POST, aspetta la pagina pronta e toglie la password dall’indirizzo', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errors.push(m.text());
  });
  await page.goto('/accedi?email=a%40example.test&password=segreta-per-la-prova');
  await expect(page).toHaveURL(/\/accedi$/);
  const form = page.locator('form.form');
  await expect(form).toHaveAttribute('method', 'post');
  await expect(page.getByRole('button', { name: 'Accedi' })).toBeEnabled();
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test('nel profilo il docente vede dove è entrato ed esce dagli altri dispositivi (SEC-5)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().teacherEmail);
  await page.waitForURL(/\/oggi$/);
  await page.goto('/notifiche');
  const block = page.getByRole('region', { name: 'Dove sei entrato' });
  await expect(block.getByText('questo dispositivo')).toBeVisible();
  await expect(block.getByRole('button', { name: 'Esci da tutti i dispositivi' })).toBeVisible();
  await expectAccessible(page);
});

test('dopo troppe password sbagliate l’accesso aspetta e lo dice (SEC-3)', async ({ page }) => {
  // An invented address of nobody: the counter is per email written, whether it exists or not.
  const email = `nessuno-${Date.now()}@example.test`;
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  const alert = page.getByRole('alert').filter({ hasText: /\S/ });
  let locked = false;
  for (let attempt = 0; attempt < 8 && !locked; attempt++) {
    await page.getByLabel('Password').fill(`sbagliata-${attempt}-per-la-prova`);
    await page.getByRole('button', { name: 'Accedi' }).click();
    await expect(alert.first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Accedi' })).toBeEnabled();
    locked = /Troppi tentativi/.test((await alert.first().textContent()) ?? '');
  }
  expect(locked).toBe(true);
  await expect(alert.first()).toContainText('riprova tra');
  await expectAccessible(page);
});

test('uscire spegne le notifiche push di questo dispositivo (SEC-20)', async ({ page }) => {
  // A browser with a push subscription, simulated: the register is told, then the browser.
  const endpoint = `https://push.example.test/e2e-${Date.now()}`;
  let unsubscribed = false;
  await page.exposeFunction('registroE2eUnsubscribed', () => {
    unsubscribed = true;
  });
  await page.addInitScript((pushEndpoint) => {
    const subscription = {
      endpoint: pushEndpoint,
      unsubscribe: async () => {
        await (
          window as unknown as { registroE2eUnsubscribed: () => Promise<void> }
        ).registroE2eUnsubscribed();
        return true;
      },
    };
    Object.defineProperty(ServiceWorkerContainer.prototype, 'getRegistration', {
      value: async () => ({ pushManager: { getSubscription: async () => subscription } }),
    });
  }, endpoint);
  await signInWithPassword(page, demo().teacherEmail);
  await page.waitForURL(/\/oggi$/);
  const told = page.waitForRequest(
    (r) => r.url().endsWith('/me/push-subscriptions/remove') && r.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Esci' }).first().click();
  expect((await told).postDataJSON()).toEqual({ endpoint });
  await page.waitForURL(/\/accedi$/);
  expect(unsubscribed).toBe(true);
});
