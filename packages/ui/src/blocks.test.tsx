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
});
