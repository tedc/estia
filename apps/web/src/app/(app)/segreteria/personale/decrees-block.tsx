'use client';

import { SealCheckIcon } from '@phosphor-icons/react';
import { StaffDecreeIssuedSchema, StaffRequestSchema } from '@registro/contracts';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { periodOf } from '@/components/staff-requests';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { STAFF_REQUEST_KIND_LABELS, STAFF_REQUEST_STATUS_LABELS } from '@/lib/format';

/**
 * The absences approved or communicated still without a decree (PERS-12): the office issues it,
 * protocolled outgoing and filed in the personal file; the person downloads it from the desk.
 */
export function DecreesBlock() {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/staff-requests/decrees/to-issue', { schema: z.array(StaffRequestSchema) }),
    [call],
  );

  async function issue(id: string) {
    const ok = await toast.run(
      () =>
        call(`/staff-requests/${id}/decree`, {
          method: 'POST',
          schema: StaffDecreeIssuedSchema,
          body: {},
        }),
      'Decreto emesso e protocollato',
    );
    if (ok) void reload();
  }

  return (
    <Block title="Decreti di assenza da emettere" hint={data ? `${data.length}` : undefined}>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : data.length === 0 ? (
        <Empty title="Nessun decreto da emettere.">
          Le assenze accolte e le malattie o gli scioperi comunicati arrivano qui. Se la scuola
          emette il decreto con l’accoglimento («Parametri»), qui restano solo le comunicazioni.
        </Empty>
      ) : (
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Chi</th>
                <th scope="col">Assenza</th>
                <th scope="col">Quando</th>
                <th scope="col">Protocollo</th>
                <th scope="col" className="r">
                  Decreto
                </th>
              </tr>
            </thead>
            <tbody>
              {[...data]
                .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
                .map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{r.applicantName}</th>
                    <td>
                      {STAFF_REQUEST_KIND_LABELS[r.kind]}
                      <div className="label">{STAFF_REQUEST_STATUS_LABELS[r.status]}</div>
                    </td>
                    <td className="num">{periodOf(r)}</td>
                    <td className="num">{r.decisionProtocolSignature ?? r.protocolSignature}</td>
                    <td className="r">
                      <button
                        type="button"
                        className="btn small accent"
                        aria-label={`Emetti il decreto di ${r.applicantName}, ${r.protocolSignature}`}
                        onClick={() => void issue(r.id)}
                      >
                        <SealCheckIcon aria-hidden /> Emetti
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Scroll>
      )}
    </Block>
  );
}
