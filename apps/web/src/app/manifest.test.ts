import { describe, expect, it } from 'vitest';
import manifest from './manifest';

describe('manifest', () => {
  it('uses Estia branding without changing the installed app identity or institutional theme', () => {
    expect(manifest()).toMatchObject({
      name: 'Estia - Registro elettronico',
      short_name: 'Estia',
      description: 'Il registro elettronico open source. La scuola, insieme.',
      id: '/',
      scope: '/',
      start_url: '/',
      theme_color: '#17324d',
    });
  });
});
