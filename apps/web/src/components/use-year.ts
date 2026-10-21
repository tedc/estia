'use client';

import { SchoolYearSchema } from '@registro/contracts';
import { z } from 'zod';
import { todayIso } from '@/lib/format';
import { useSession } from './session';
import { useLoad } from './use-load';

export type SchoolYear = z.infer<typeof SchoolYearSchema>;

/** The school year running today (or the latest one), as the API lists them. */
export function useCurrentYear(): {
  year: SchoolYear | null;
  years: SchoolYear[];
  error: string | null;
  loading: boolean;
} {
  const { call } = useSession();
  const { data, error, loading } = useLoad(
    () => call('/school-years', { schema: z.array(SchoolYearSchema) }),
    [call],
  );
  const today = todayIso();
  const years = data ?? [];
  const year =
    years.find((y) => y.startsOn <= today && today <= y.endsOn) ??
    [...years].sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0] ??
    null;
  return { year, years, error, loading };
}
