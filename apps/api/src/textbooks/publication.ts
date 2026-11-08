import { courses, subjects, type TenantTransaction, textbookAdoptions } from '@registro/db';
import type { PublishableAdoption } from '@registro/domain';
import { eq } from 'drizzle-orm';

/**
 * The adoptions of a year as the public lists and the CSV read them: the book, its class and
 * course, its decision; never who proposed or decided it. `publicBookLists` and `adoptionsCsv`
 * keep only the approved ones.
 */
export async function publishableAdoptions(
  tx: TenantTransaction,
  schoolYearId: string,
): Promise<PublishableAdoption[]> {
  const rows = await tx
    .select({
      a: textbookAdoptions,
      subjectName: subjects.name,
      courseName: courses.name,
      courseCode: courses.ministryCode,
    })
    .from(textbookAdoptions)
    .innerJoin(subjects, eq(subjects.id, textbookAdoptions.subjectId))
    .leftJoin(courses, eq(courses.id, textbookAdoptions.courseId))
    .where(eq(textbookAdoptions.schoolYearId, schoolYearId));
  return rows.map(({ a, subjectName, courseName, courseCode }) => ({
    level: a.level,
    section: a.section,
    courseId: a.courseId,
    courseName: courseName ?? null,
    courseCode: courseCode ?? null,
    subjectName,
    kind: a.kind,
    isbn: a.isbn,
    title: a.title,
    authors: a.authors,
    publisher: a.publisher,
    priceCents: a.priceCents,
    required: a.required,
    status: a.status,
    cancelled: a.cancelledAt !== null,
  }));
}
