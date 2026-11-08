import { Inject, Injectable } from '@nestjs/common';
import type { PublicTextbooks, PublicTextbooksQuery } from '@registro/contracts';
import { type Database, schoolYears, textbookAdoptions, withTenant } from '@registro/db';
import { publicBookLists } from '@registro/domain';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { publicSchool } from '../albo/public.service';
import { DATABASE } from '../common/tokens';
import { textbookPublicationOf } from '../school-settings/criteria';
import { publishableAdoptions } from './publication';

/**
 * The adopted books by class on the public page of the school, read without signing in: found
 * by the codice meccanografico, read under the tenant policies of that school, only what the
 * teachers' board approved and only as the school chose to publish it.
 */
@Injectable()
export class PublicTextbooksService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async lists(ministryCode: string, query: PublicTextbooksQuery): Promise<PublicTextbooks> {
    const school = await publicSchool(this.db, ministryCode);
    const body = await withTenant(this.db, school.id, async (tx) => {
      const rules = await textbookPublicationOf(tx);
      if (!rules.published)
        return {
          published: false,
          showPrices: rules.showPrices,
          years: [],
          schoolYearId: null,
          classes: [],
        };
      const years = await tx
        .selectDistinct({
          id: schoolYears.id,
          label: schoolYears.label,
          startsOn: schoolYears.startsOn,
        })
        .from(textbookAdoptions)
        .innerJoin(schoolYears, eq(schoolYears.id, textbookAdoptions.schoolYearId))
        .where(and(eq(textbookAdoptions.status, 'approved'), isNull(textbookAdoptions.cancelledAt)))
        .orderBy(desc(schoolYears.startsOn));
      // A year without adopted books (or of nobody) shows nothing, as a year never published.
      const yearId = query.schoolYearId
        ? (years.find((y) => y.id === query.schoolYearId)?.id ?? null)
        : (years[0]?.id ?? null);
      const classes = yearId ? publicBookLists(await publishableAdoptions(tx, yearId), rules) : [];
      return {
        published: true,
        showPrices: rules.showPrices,
        years: years.map((y) => ({ id: y.id, label: y.label })),
        schoolYearId: yearId,
        classes,
      };
    });
    return { school: { name: school.name, ministryCode: school.ministryCode }, ...body };
  }
}
