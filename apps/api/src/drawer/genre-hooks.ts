/**
 * What a genre of the drawer may add to the common rules of TOOL-48 (tables, versions, withdrawal,
 * conflict code and reader stay the drawer's). A genre without hooks stores its content as it is,
 * fingerprinted on its canonical JSON. `lesson_deck` (LEZ-6) has hooks: it stores the deck without
 * where the file came from, fingerprints the canonical form of LEZ-4 and merges slide by slide.
 */
export interface DrawerGenreHooks {
  /** What the version keeps of a valid content. */
  store(content: Record<string, unknown>): Record<string, unknown>;
  /** The server's fingerprint of the stored content (sha256, hex). */
  fingerprint(stored: Record<string, unknown>): string;
  /** The version of the tool's file format. */
  contentVersion(stored: Record<string, unknown>): number;
  /**
   * A save based on `base` while `theirs` was saved meanwhile. Without `merge` the save is a
   * conflict; with it, the merged content or the fields to choose.
   */
  merge?(
    base: Record<string, unknown>,
    mine: Record<string, unknown>,
    theirs: Record<string, unknown>,
  ):
    | { ok: true; content: Record<string, unknown> }
    | {
        ok: false;
        conflicts: { slideId: string | null; field: string; id?: string; reason?: string }[];
      };
}
