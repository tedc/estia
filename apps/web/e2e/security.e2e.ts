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
