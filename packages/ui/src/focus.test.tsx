import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Block, ConfirmDialog } from './blocks';
import { focusWhenReady } from './focus';

afterEach(() => {
  vi.useRealTimers();
});

/** An element as `focusWhenReady` sees it: in the page or not yet, and whether it took focus. */
function fakeElement(connected = true) {
  return { isConnected: connected, focus: vi.fn() } as unknown as HTMLElement & {
    focus: ReturnType<typeof vi.fn>;
  };
}

describe('focusWhenReady', () => {
  it('waits for an element that appears only after the reload, then focuses it', () => {
    vi.useFakeTimers();
    const target = fakeElement();
    let ready = false;
    focusWhenReady(() => (ready ? target : null));
    vi.advanceTimersByTime(200);
    expect(target.focus).not.toHaveBeenCalled();
    ready = true;
    vi.advanceTimersByTime(60);
    expect(target.focus).toHaveBeenCalledTimes(1);
  });

  it('never focuses an element no longer in the page, and stops after its tries', () => {
    vi.useFakeTimers();
    const gone = fakeElement(false);
    const find = vi.fn(() => gone);
    focusWhenReady(find, { tries: 3, every: 10 });
    vi.advanceTimersByTime(1000);
    expect(gone.focus).not.toHaveBeenCalled();
    expect(find).toHaveBeenCalledTimes(3);
  });

  it('can be stopped, as an effect does when the page changes', () => {
    vi.useFakeTimers();
    const target = fakeElement();
    const stop = focusWhenReady(() => target);
    stop();
    vi.advanceTimersByTime(100);
    expect(target.focus).not.toHaveBeenCalled();
  });
});

describe('Block with a heading that takes focus', () => {
  it('uses the given id and lets code focus the heading, out of the Tab order', () => {
    const html = renderToStaticMarkup(
      <Block title="Appello della 2ª ora" headingId="appello">
        <p>testo</p>
      </Block>,
    );
    expect(html).toContain('aria-labelledby="appello"');
    expect(html).toContain('<h2 id="appello" tabindex="-1">Appello della 2ª ora</h2>');
  });
});

describe('ConfirmDialog', () => {
  it('says what happens and that there is no going back, «Lascia com’è» first', () => {
    const html = renderToStaticMarkup(
      <ConfirmDialog
        title="Approva il verbale"
        confirm="Approva il verbale"
        onConfirm={async () => {}}
        onClose={() => {}}
      >
        <p>La versione 2 diventa il verbale approvato.</p>
      </ConfirmDialog>,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('La versione 2 diventa il verbale approvato.');
    expect(html).toContain('Non si torna indietro.');
    expect(html.indexOf('Lascia com’è')).toBeLessThan(html.lastIndexOf('Approva il verbale'));
    // Never `disabled`: a disabled button would drop the focus to the page while the act runs.
    expect(html).not.toContain('disabled=""');
  });
});
