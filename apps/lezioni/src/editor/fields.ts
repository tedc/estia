/**
 * Where a field of the editor is: the same id for the control and for the check that points at it
 * (`DeckCheck.field` is a path in the file, `images[1].basis`). «Da sistemare» brings the focus to the
 * first control that exists among `fieldCandidates`, from the field itself up to the slide's title.
 */

function segments(path: string): string[] {
  return path
    .split(/[.[\]]+/)
    .filter((s) => s !== '')
    .map((s) => s.replace(/[^A-Za-z0-9_-]/g, '_'));
}

/** The id of a control: `f-deck-title`, `f-s3-images-1-basis`, `f-s3-card-fields-author`. */
export function fieldId(slideId: string | null, path: string): string {
  return ['f', slideId ?? 'deck', ...segments(path)].join('-');
}

/**
 * The ids to try, the most precise first: `images[1].basis`, then `images[1]`, then `images`, then the
 * title (of the slide, or of the presentation for a check on the whole of it).
 */
export function fieldCandidates(slideId: string | null, path: string | null): string[] {
  const parts = path ? segments(path) : [];
  const out: string[] = [];
  for (let n = parts.length; n > 0; n -= 1)
    out.push(['f', slideId ?? 'deck', ...parts.slice(0, n)].join('-'));
  const last = fieldId(slideId, 'title');
  if (!out.includes(last)) out.push(last);
  return out;
}
