'use client';

import { type CoverSheetHour, CoverSheetSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { CoverSheetView } from '@/components/cover-sheet-view';
import { SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { capitalize, longDate, todayIso } from '@/lib/format';

/** How often the sheet asks again: a minute, as the front desk reads it all morning. */
const REFRESH_MS = 60_000;

/**
 * «Supplenze di oggi» for the collaboratori scolastici and the other ATA profiles the school chose
 * (SUB-9): the sheet of their plesso, in read only, updated by itself; «vigilo io» on a class left
 * without anyone, if the school uses it. The API decides who sees what.
 */
export default function CoverSheetPage() {
  const { call } = useSession();
  const toast = useToast();
  const [campusId, setCampusId] = useState<string | null>(null);
  const { data, error, reload } = useLoad(
    () =>
      call(`/cover-sheet${campusId ? `?campusId=${campusId}` : ''}`, { schema: CoverSheetSchema }),
    [call, campusId],
  );
  const [unmarking, setUnmarking] = useState<CoverSheetHour | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => void reload(), REFRESH_MS);
    const visible = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [reload]);

  async function mark(hour: CoverSheetHour) {
    const ok = await toast.run(
      () =>
        call('/cover-sheet/supervisions', {
          method: 'POST',
          body: { teachingId: hour.teachingId, date: data?.date ?? todayIso(), slot: hour.slot },
        }),
      `Segnato: vigili tu la ${hour.className}`,
    );
    if (ok) void reload();
  }

  return (
    <>
      <PageHead
        title="Supplenze di oggi"
        subtitle={
          data
            ? [capitalize(longDate(data.date)), data.campus ? `Plesso ${data.campus.name}` : null]
                .filter(Boolean)
                .join(' · ')
            : 'Le classi scoperte e chi arriva a coprirle'
        }
        aside={
          data && data.campuses.length > 1 ? (
            <div style={{ minWidth: 200 }}>
              <SelectField
                label="Plesso"
                value={campusId ?? data.campus?.id ?? ''}
                onChange={(value) => setCampusId(value || null)}
                options={data.campuses.map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>
          ) : null
        }
      />
      {error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <CoverSheetView sheet={data} onMark={(h) => void mark(h)} onUnmark={setUnmarking} />
      )}
      {unmarking?.supervision ? (
        <CancelDialog
          title={`Non vigili più la ${unmarking.className}`}
          hint="La presidenza vede che la classe torna da vigilare."
          confirm="Togli il segno"
          onClose={() => setUnmarking(null)}
          onConfirm={async (reason) => {
            const id = unmarking.supervision?.id;
            if (
              id &&
              (await toast.run(
                () =>
                  call(`/cover-sheet/supervisions/${id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Segno tolto',
              ))
            ) {
              setUnmarking(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
