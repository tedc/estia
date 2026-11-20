import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { conversations, messageReports, messages, users } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('messages', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('never edits or deletes a message, and handles a report once', async () => {
    const conversation = {
      id: newId('conversation'),
      schoolId: a.school.id,
      studentId: a.student.id,
      staffId: a.teacher.id,
      subject: 'Compiti',
      openedBy: a.teacher.id,
    };
    const message = {
      id: newId('message'),
      schoolId: a.school.id,
      conversationId: conversation.id,
      authorId: a.teacher.id,
      body: 'Buongiorno',
    };
    await run((tx) => tx.insert(conversations).values(conversation));
    expect(await run((tx) => tx.insert(messages).values(message))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(messages).set({ body: 'altro' }).where(eq(messages.id, message.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.delete(messages).where(eq(messages.id, message.id)))).toMatch(
      /permission denied/,
    );
    const report = {
      id: newId('messageReport'),
      schoolId: a.school.id,
      messageId: message.id,
      reportedBy: a.teacher.id,
      reason: 'Tono offensivo',
    };
    await run((tx) => tx.insert(messageReports).values(report));
    const handle = () =>
      run((tx) =>
        tx
          .update(messageReports)
          .set({
            handledAt: new Date(),
            handledBy: a.teacher.id,
            outcome: 'Parlato con la famiglia',
          })
          .where(eq(messageReports.id, report.id)),
      );
    expect(await handle()).toBe('no error');
    expect(await handle()).toMatch(/report already handled/);
    expect(
      await run((tx) =>
        tx
          .insert(conversations)
          .values({ ...conversation, id: newId('conversation'), studentId: b.student.id }),
      ),
    ).toMatch(/foreign key/);
  });

  it('fixes the author name when the message is sent, whatever the insert says (SEC-6)', async () => {
    const conversation = {
      id: newId('conversation'),
      schoolId: a.school.id,
      studentId: a.student.id,
      staffId: a.teacher.id,
      subject: 'Nome',
      openedBy: a.teacher.id,
    };
    await run((tx) => tx.insert(conversations).values(conversation));
    const id = newId('message');
    const [author] = await dbs.owner
      .select({ name: users.displayName })
      .from(users)
      .where(eq(users.id, a.teacher.id));
    await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.insert(messages).values({
        id,
        schoolId: a.school.id,
        conversationId: conversation.id,
        authorId: a.teacher.id,
        authorName: 'Il Dirigente',
        body: 'Buongiorno',
      }),
    );
    const stored = async () =>
      (
        await dbs.owner
          .select({ name: messages.authorName })
          .from(messages)
          .where(eq(messages.id, id))
      )[0]?.name;
    expect(await stored()).toBe(author?.name);
    await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.update(users).set({ displayName: 'Nome nuovo' }).where(eq(users.id, a.teacher.id)),
    );
    expect(await stored()).toBe(author?.name);
    expect(
      await run((tx) =>
        tx.update(messages).set({ authorName: 'altro' }).where(eq(messages.id, id)),
      ),
    ).toMatch(/permission denied/);
    await dbs.owner
      .update(users)
      .set({ displayName: author?.name ?? '' })
      .where(eq(users.id, a.teacher.id));
  });
});
