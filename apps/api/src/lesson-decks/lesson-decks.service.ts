import { Injectable } from '@nestjs/common';
import type { LessonDeckUploaded, UploadLessonDeck } from '@registro/contracts';
import { badRequest, unprocessable } from '../common/api-errors';
import { DrawerService } from '../drawer/drawer.service';
import type { SchoolContext } from '../school-context/school-context';

/**
 * Presentations of «Lezioni» in the teacher's drawer (LEZ-6, plan docs/plans/2026-11-21-lezioni.md
 * §5). They have no tables of their own: items of genre `lesson_deck` of TOOL-48, with its
 * versions, withdrawal, conflict code and single reader. Here only what a file adds: an upload
 * becomes the next version of the item it was exported from, merged slide by slide, or a new
 * item; a download carries `deckId` and `basedOn` so that it can come back.
 */
@Injectable()
export class LessonDecksService {
  constructor(private readonly drawer: DrawerService) {}

  /** Who uploads is the author: the version is theirs, and another teacher's item is not found. */
  async upload(ctx: SchoolContext, input: UploadLessonDeck): Promise<LessonDeckUploaded> {
    const { file } = input;
    if (file.deckId !== undefined) {
      if (file.basedOn === undefined)
        throw badRequest(
          'lesson_deck_based_on_missing',
          'Il file indica la presentazione ma non la versione da cui parte (basedOn).',
        );
      const item = await this.drawer.get(ctx, file.deckId);
      if (item.genre !== 'lesson_deck')
        throw unprocessable(
          'lesson_deck_not_a_deck',
          'L’elemento del cassetto indicato dal file non è una presentazione.',
        );
      const saved = await this.drawer.newVersion(
        ctx,
        file.deckId,
        { basedOn: file.basedOn, content: file },
        'upload',
      );
      return { ...saved, created: false };
    }
    const title = input.title ?? (file.title?.trim() || 'Presentazione senza titolo');
    const saved = await this.drawer.create(ctx, {
      genre: 'lesson_deck',
      title: title.slice(0, 200),
      folder: input.folder,
      classGroupId: input.classGroupId,
      classLevel: input.classLevel,
      topics: input.topics,
      isTemplate: false,
      content: file,
    });
    return { ...saved, created: true };
  }

  /** The file of a version, ready to work on elsewhere: it says which item and version it is. */
  async file(ctx: SchoolContext, id: string, version?: number): Promise<Record<string, unknown>> {
    const item = await this.drawer.get(ctx, id);
    if (item.genre !== 'lesson_deck')
      throw unprocessable('lesson_deck_not_a_deck', 'Questo elemento non è una presentazione.');
    const found = await this.drawer.version(ctx, id, version);
    return { ...found.content, deckId: id, basedOn: found.version };
  }
}
