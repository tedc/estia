import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  Block,
  documentTitle,
  Empty,
  ErrorNote,
  Loading,
  PageHead,
  PageState,
  Segmented,
  Stepper,
} from './blocks';
import { Checkbox, SelectField } from './fields';
import { messageOf } from './toast';

describe('blocks', () => {
  it('links a section to its heading for screen readers', () => {
    const html = renderToStaticMarkup(
      <Block title="Salvataggio">
        <p>testo</p>
      </Block>,
    );
    const id = /aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<h2 id="${id}">Salvataggio</h2>`);
  });

  it('says what is missing and announces errors and loading', () => {
    expect(renderToStaticMarkup(<Empty title="Niente qui">Apri un file.</Empty>)).toContain(
      '<strong>Niente qui</strong>Apri un file.',
    );
    expect(renderToStaticMarkup(<ErrorNote error="Non riuscito" />)).toContain('role="alert"');
    const loading = renderToStaticMarkup(<Loading text="Apro il file…" />);
    expect(loading).toContain('role="status"');
    expect(loading).toContain('Apro il file…');
  });

  it('names the browser tab after the heading and its context (A11Y-2)', () => {
    expect(documentTitle(['Voti', '4ª B'], 'Estia')).toBe('Voti · 4ª B | Estia');
    expect(documentTitle(['  Albo\n online ', null, undefined], 'Estia')).toBe(
      'Albo online | Estia',
    );
    expect(documentTitle(['4ª B', '4ª B'], 'Estia')).toBe('4ª B | Estia');
    expect(documentTitle([], 'Orario')).toBe('Orario');
    expect(renderToStaticMarkup(<PageHead title={<b>Voti</b>} docTitle="Voti" />)).toContain(
      '<h1 class="title" data-title="Voti"><b>Voti</b></h1>',
    );
  });

  it('offers «Riprova» only when trying again may help (A11Y-2)', () => {
    const retry = () => {};
    expect(renderToStaticMarkup(<ErrorNote error="Rete assente" retry={retry} />)).toContain(
      'Riprova',
    );
    for (const status of [401, 403, 404])
      expect(
        renderToStaticMarkup(<ErrorNote error="Non puoi" status={status} retry={retry} />),
      ).not.toContain('Riprova');
    expect(renderToStaticMarkup(<ErrorNote error="Errore" status={500} retry={retry} />)).toContain(
      'Riprova',
    );
  });

  it('keeps the h1 of the page in every state (A11Y-2)', () => {
    const h1 = '<h1 class="title">Strumenti</h1>';
    const loading = renderToStaticMarkup(<PageState title="Strumenti" loading />);
    expect(loading).toContain(h1);
    expect(loading).toContain('role="status"');
    const failed = renderToStaticMarkup(
      <PageState title="Strumenti" error="Non hai il permesso." status={403} retry={() => {}} />,
    );
    expect(failed).toContain(h1);
    expect(failed).toContain('role="alert"');
    expect(failed).not.toContain('Riprova');
    const empty = renderToStaticMarkup(
      <PageState title="Strumenti" empty={{ title: 'Nessuno strumento.' }}>
        <p>elenco</p>
      </PageState>,
    );
    expect(empty).toContain(h1);
    expect(empty).toContain('Nessuno strumento.');
    expect(empty).not.toContain('elenco');
    expect(renderToStaticMarkup(<PageState title="Strumenti">elenco</PageState>)).toContain(
      'elenco',
    );
  });

  it('groups pressed buttons under a legend', () => {
    const html = renderToStaticMarkup(
      <Segmented
        label="Vista"
        value="a"
        options={[
          ['a', 'Giorno'],
          ['b', 'Settimana'],
        ]}
        onChange={() => {}}
      />,
    );
    expect(html).toContain('<legend class="sr-only">Vista</legend>');
    expect(html).toContain('aria-pressed="true">Giorno');
    expect(html).toContain('aria-pressed="false">Settimana');
    const stepper = renderToStaticMarkup(
      <Stepper
        unit="Giorno"
        current="Oggi"
        masculine
        onPrevious={() => {}}
        onNext={() => {}}
        onCurrent={() => {}}
      />,
    );
    expect(stepper).toContain('aria-label="Giorno successivo"');
  });
});

describe('fields', () => {
  it('carry their label and their name, as native controls do', () => {
    const select = renderToStaticMarkup(
      <SelectField
        label="Formato"
        name="format"
        options={[
          ['json', 'JSON'],
          ['csv', 'CSV'],
        ]}
        defaultValue="json"
      />,
    );
    expect(select).toContain('Formato');
    expect(select).toContain('name="format"');
    // Only the label of the choice in the button: its hint would widen the field at 320 px.
    const hinted = renderToStaticMarkup(
      <SelectField
        label="Ordine"
        options={[{ value: 'a', label: 'Per arrivo', hint: 'Prima chi ha confermato prima.' }]}
        defaultValue="a"
      />,
    );
    const value = /<span[^>]*class="f-value"[^>]*>(.*?)<\/span>/.exec(hinted)?.[1];
    expect(value).toBe('Per arrivo');
    const check = renderToStaticMarkup(<Checkbox name="remember">Ricorda</Checkbox>);
    expect(check).toContain('Ricorda');
    expect(check).toContain('name="remember"');
  });
});

describe('toast', () => {
  it('shows the message of the error, or a generic one', () => {
    expect(messageOf(new Error('La rete non risponde.'))).toBe('La rete non risponde.');
    expect(messageOf('?')).toBe('Operazione non riuscita.');
  });
});

describe('styles', () => {
  it('read only theme variables the tokens declare', () => {
    const tokens = readFileSync(new URL('./styles/tokens.css', import.meta.url), 'utf8');
    const declared = new Set([...tokens.matchAll(/(--[a-z-]+):/g)].map((m) => m[1]));
    // Set by React Aria on the popover of a select: the width of its button.
    declared.add('--trigger-width');
    for (const file of ['controls.css', 'blocks.css', 'base.css']) {
      const css = readFileSync(new URL(`./styles/${file}`, import.meta.url), 'utf8');
      const used = [...css.matchAll(/var\((--[a-z-]+)/g)].map((m) => m[1]);
      expect(
        used.filter((v) => !declared.has(v)),
        file,
      ).toEqual([]);
    }
  });

  it('give every control a border of at least 3:1 and a visible focus (A11Y-3, A11Y-4)', () => {
    const tokens = readFileSync(new URL('./styles/tokens.css', import.meta.url), 'utf8');
    const [light, dark] = tokens.split('@media screen and (prefers-color-scheme: dark)');
    for (const theme of [light, dark]) {
      const value = (name: string) =>
        new RegExp(`${name}: (#[0-9a-f]{6})`).exec(theme ?? '')?.[1] ?? '';
      for (const ground of ['--bg', '--surface'])
        expect(contrast(value('--control-border'), value(ground))).toBeGreaterThanOrEqual(3);
    }
    const controls = readFileSync(new URL('./styles/controls.css', import.meta.url), 'utf8');
    // The base rule of `.field input` must weigh less than its focus rule.
    expect(controls).toContain('.field input:where(:not([type="checkbox"])');
    expect(controls).not.toMatch(/\.field input:not\(/);
    expect(controls).toMatch(
      /\.f-field \{\n {2}display: grid;\n {2}grid-template-columns: minmax\(0, 1fr\)/,
    );
    for (const rule of [
      '.f-option[data-focused]',
      '.f-cal-day[data-focus-visible]',
      '.f-check[data-focus-visible] .f-box',
      'label.btn:has(> input:focus-visible)',
    ])
      expect(
        new RegExp(
          `${rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{[^}]*outline: 2px solid var\\(--accent\\)`,
        ).test(controls),
        rule,
      ).toBe(true);
  });

  it('keep the light colours on paper: the dark theme is only for the screen (A11Y-18)', () => {
    const tokens = readFileSync(new URL('./styles/tokens.css', import.meta.url), 'utf8');
    expect(tokens).not.toMatch(/@media \(prefers-color-scheme: dark\)/);
    expect(tokens).toContain('@media screen and (prefers-color-scheme: dark)');
  });
});

/** WCAG contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) =>
    [1, 3, 5]
      .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
