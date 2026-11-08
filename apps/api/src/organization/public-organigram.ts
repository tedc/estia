import type { PublicOrganigram } from '@registro/contracts';
import { schoolYears, type TenantTransaction } from '@registro/db';
import { publicOrganigram, schoolYearOn } from '@registro/domain';
import { publicOrganigramOf } from '../school-settings/criteria';
import { assignmentsOn, leadershipOn, organigramDate } from './organization.service';

/**
 * The organigram of the school year running on `today` as Amministrazione trasparente shows it
 * (ORG-2): null when the school does not publish it or has no school year; otherwise names and
 * assignments of the kinds the presidenza chose, nothing else.
 */
export async function publicOrganigramIn(
  tx: TenantTransaction,
  today: string,
): Promise<PublicOrganigram | null> {
  const choice = await publicOrganigramOf(tx);
  if (!choice.published) return null;
  const years = await tx
    .select({
      id: schoolYears.id,
      label: schoolYears.label,
      startsOn: schoolYears.startsOn,
      endsOn: schoolYears.endsOn,
    })
    .from(schoolYears);
  const year = schoolYearOn(years, today);
  if (!year) return null;
  const on = organigramDate(year, today);
  const chart = publicOrganigram(
    {
      leadership: await leadershipOn(tx, on),
      assignments: await assignmentsOn(tx, year.id, on),
    },
    choice,
  );
  return chart ? { ...chart, schoolYearLabel: year.label } : null;
}
