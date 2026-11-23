import type { ProjectedImageSlot } from '@registro/lesson-deck';

/**
 * Where the wall finds an image. An address or an image written in the file is used as it is (only
 * `https:`, `http:` and `data:image/`, an SVG too: an `<img>` never runs it); a file of Commons by
 * its name. An attachment of the register needs the session and comes with LEZ-12: until then the
 * wall draws its frame with the caption.
 */
export function imageUrl(slot: ProjectedImageSlot | undefined): string | null {
  if (slot?.kind !== 'image') return null;
  const ref = slot.ref.trim();
  if (slot.source === 'url') return /^https?:\/\//i.test(ref) ? ref : null;
  if (slot.source === 'embedded')
    return /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(ref) ? ref : null;
  if (slot.source === 'commons' && ref) {
    const name = ref.replace(/^File:/i, '').replace(/ /g, '_');
    return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}?width=1600`;
  }
  return null;
}

/**
 * The alternative text: the caption, or a neutral name when the caption is deferred (it would give
 * the answer away) or missing. Never empty, so no image on the wall is mute (WCAG 1.1.1).
 */
export function imageAlt(slot: ProjectedImageSlot | undefined, index: number): string {
  const caption = slot?.caption.trim() ?? '';
  if (caption) return caption;
  return index === 0 ? 'Immagine principale' : `Dettaglio ${index}`;
}
