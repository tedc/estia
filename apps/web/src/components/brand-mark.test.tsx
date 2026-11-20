import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrandMark } from './brand-mark';

describe('BrandMark', () => {
  it.each([undefined, 34])('renders the shared decorative asset at size %s', (size) => {
    const html = renderToStaticMarkup(
      size === undefined ? <BrandMark /> : <BrandMark size={size} />,
    );
    expect(html).toContain('src="/icon.svg"');
    expect(html).toContain('class="mark"');
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(`width="${size ?? 24}"`);
    expect(html).toContain(`height="${size ?? 24}"`);
    expect(html).not.toContain('/_next/image');
    expect(html).not.toContain('<svg');
  });
});
