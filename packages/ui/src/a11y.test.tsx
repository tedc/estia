import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Block, Scroll } from './blocks';
import { Checkbox, DateField, fieldOfError, SelectField } from './fields';
import { errorText, ToastArea } from './toast';

// The fixes of the accessibility audit of 20/11 (A11Y-5, A11Y-8, A11Y-13, A11Y-14) that the
// markup shows; focus and announcements are tried in apps/web/e2e/a11y-components.e2e.ts.

describe('A11Y-8: errors on the field, messages that stay, required fields marked', () => {
  it('marks a required field with «(obbligatorio)», not read out twice', () => {
    const html = renderToStaticMarkup(
      <DateField label="Giorno" name="date" required defaultValue="2026-11-20" />,
    );
    expect(html).toContain('<span class="f-required" aria-hidden="true"> (obbligatorio)</span>');
    expect(renderToStaticMarkup(<DateField label="Giorno" name="date" />)).not.toContain(
      'obbligatorio',
    );
    // A hidden label says nothing more.
    expect(
      renderToStaticMarkup(<DateField label="Giorno" name="date" required hideLabel />),
    ).not.toContain('obbligatorio');
  });

  it('marks a native required field too, from the shared style sheet', () => {
    const css = readFileSync(new URL('./styles/controls.css', import.meta.url), 'utf8');
    expect(css).toMatch(
      /\.field:has\(> :is\(input, select, textarea\)\[required\]\)::after \{[^}]*content: "\(obbligatorio\)" \/ "";/,
    );
  });

  it('shows the error of the API under the field, linked and marked invalid', () => {
    const html = renderToStaticMarkup(
      <SelectField
        label="Ruolo"
        name="role"
        options={[['teacher', 'Docente']]}
        error="Questo ruolo lo assegna il dirigente."
      />,
    );
    expect(html).toContain('data-invalid="true"');
    expect(html).toContain('Questo ruolo lo assegna il dirigente.');
    const check = renderToStaticMarkup(
      <Checkbox error="Spunta «Lo dichiaro» per inviare.">Lo dichiaro</Checkbox>,
    );
    const id = /<span id="([^"]+)" class="f-error">Spunta/.exec(check)?.[1];
    expect(id).toBeTruthy();
    expect(check).toMatch(new RegExp(`aria-describedby="[^"]*${id}"`));
    expect(check).toContain('aria-invalid="true"');
  });

  it('finds the field an API error concerns', () => {
    const coded = Object.assign(new Error('Esiste già.'), { code: 'already_exists' });
    expect(fieldOfError(coded, { already_exists: 'section' })).toBe('section');
    expect(fieldOfError(coded)).toBeNull();
    const invalid = Object.assign(new Error('taxCode: Invalid string; email: Invalid email'), {
      code: 'validation_failed',
    });
    expect(fieldOfError(invalid)).toBe('taxCode');
    expect(fieldOfError(new Error('La rete non risponde.'))).toBeNull();
  });

  it('keeps one status and one alert region, never nested, with «Chiudi»', () => {
    const idle = renderToStaticMarkup(
      <ToastArea toast={null} onClose={() => {}} onHold={() => {}} />,
    );
    // Both regions are on the page before any message, so that a message is read out.
    expect(idle).toContain('role="status"');
    expect(idle).toContain('role="alert"');
    expect(idle).not.toContain('aria-live');
    expect(idle).not.toContain('Chiudi');
    const error = renderToStaticMarkup(
      <ToastArea
        toast={{ kind: 'error', text: 'Voto di Verdi Giulia: Voto non valido.', at: 1 }}
        onClose={() => {}}
        onHold={() => {}}
      />,
    );
    expect(error).toContain('<p role="alert" class="toast-text"><span>Voto di Verdi Giulia');
    expect(error).toContain('<p role="status" class="toast-text"></p>');
    expect(error).toContain('aria-label="Chiudi il messaggio"');
    expect(errorText(new Error('Voto non valido.'), 'Voto di Verdi Giulia, orale')).toBe(
      'Voto di Verdi Giulia, orale: Voto non valido.',
    );
  });
});

describe('A11Y-13: Scroll is a named region', () => {
  it('takes the name it is given', () => {
    const html = renderToStaticMarkup(
      <Scroll label="Righe con errori">
        <ul>
          <li>Riga 2</li>
        </ul>
      </Scroll>,
    );
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Righe con errori"');
    expect(html).toContain('tabindex="0"');
  });
});

describe('A11Y-14: a count that changes is announced', () => {
  it('puts the hint of a block in a status when it is live', () => {
    const html = renderToStaticMarkup(
      <Block title="Documenti" hint="3 di 12 documenti" liveHint>
        <p>…</p>
      </Block>,
    );
    expect(html).toContain('<span class="hint" role="status">3 di 12 documenti</span>');
    expect(
      renderToStaticMarkup(
        <Block title="Documenti" hint="Ultimi 7 giorni">
          <p>…</p>
        </Block>,
      ),
    ).not.toContain('role="status"');
  });
});
