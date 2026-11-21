import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DriveConflictDialog } from './drive-conflict';

const render = (reason: 'changed' | 'gone') =>
  renderToStaticMarkup(
    <DriveConflictDialog
      reason={reason}
      name="Orario 2026-27"
      busy={false}
      onReopen={() => undefined}
      onSaveAsNew={() => undefined}
      onClose={() => undefined}
    />,
  );

describe('a save to Drive refused (TOOL-17)', () => {
  it('says the file changed elsewhere and offers to reopen it or to save a new file', () => {
    const html = render('changed');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Il file nel Drive è cambiato');
    expect(html).toContain('Orario 2026-27');
    expect(html).toContain('non è stato sovrascritto');
    expect(html).toContain('Riapri dal Drive');
    expect(html).toContain('Salva come file nuovo nel Drive');
    // Reopening loses the work of this page: the button says so.
    expect(html).toContain('le modifiche di qui si perdono');
    // The dialog focuses its first button: the safe one, so Enter never drops the work here.
    expect(html.indexOf('Salva come file nuovo nel Drive')).toBeLessThan(
      html.indexOf('Riapri dal Drive'),
    );
  });

  it('when the file is gone, offers only a new file', () => {
    const html = render('gone');
    expect(html).toContain('Il file non c’è più nel Drive');
    expect(html).not.toContain('Riapri dal Drive');
    expect(html).toContain('Salva come file nuovo nel Drive');
  });
});
