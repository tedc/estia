'use client';

import {
  PrincipalDelegationSchema,
  StaffLeaveSettingsSchema,
  type StaffRequest,
  StaffRequestDecisionSchema,
  StaffRequestSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { CertificateRequestsBlock } from '@/components/staff-certificates';
import { StaffRequestFilesButton, StaffRequestFilesDialog } from '@/components/staff-request-files';
import { periodOf } from '@/components/staff-requests';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatInstant, STAFF_REQUEST_KIND_LABELS } from '@/lib/format';
import { DecreesBlock } from './decrees-block';
import { DelegationsBlock } from './delegations-block';
import { PaperRequestsBlock } from './paper-requests-block';

/**
 * The requests of the personnel desk to decide, as the school chose who decides (CONF-1); by
 * default the principal decides those of the teachers and
 * of the DSGA, the DSGA those of the ATA personnel. An approved absence leaves hours to cover,
 * which the presidenza assigns in «Supplenze».
 */
export default function DecideRequestsPage() {
  const { call, can, me } = useSession();
  const toast = useToast();
  const [rejecting, setRejecting] = useState<StaffRequest | null>(null);
  const [approved, setApproved] = useState<StaffRequest | null>(null);
  const [files, setFiles] = useState<StaffRequest | null>(null);
  const byRole =
    can.has('staff_requests.decide_teachers') ||
    can.has('staff_requests.decide_ata') ||
    can.roles.includes('vice_principal');
  const { data, error, reload } = useLoad(async () => {
    // A collaborator decides only on a dated delegation of the principal in force (PERS-5).
    const delegated =
      !byRole && can.presidenza
        ? (
            await call('/principal-delegations', { schema: z.array(PrincipalDelegationSchema) })
          ).some((d) => d.inForce && d.delegateId === me.user.id)
        : false;
    const decides = byRole || delegated;
    return {
      decides,
      // Where the school decides (HYB-9): only on the signed form, the register buttons go away.
      paperOnly: decides
        ? (await call('/school/staff-leave-settings', { schema: StaffLeaveSettingsSchema }))
            .decisionChannel === 'paper'
        : false,
      queue: decides
        ? await call('/staff-requests/to-decide', { schema: z.array(StaffRequestSchema) })
        : [],
    };
  }, [call, byRole, can.presidenza, me.user.id]);

  async function decide(r: StaffRequest, status: 'approved' | 'rejected', reason?: string) {
    const ok = await toast.run(
      () =>
        call(`/staff-requests/${r.id}/decide`, {
          method: 'POST',
          schema: StaffRequestDecisionSchema,
          body: { status, ...(reason ? { reason } : {}) },
        }),
      status === 'approved' ? 'Domanda accolta' : 'Domanda respinta',
    );
    if (ok) {
      setRejecting(null);
      if (status === 'approved') setApproved(r);
      void reload();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const { decides, paperOnly } = data;
  const queue = [...data.queue].sort((a, b) => a.startsOn.localeCompare(b.startsOn));

  return (
    <>
      <PageHead
        title="Ferie e permessi"
        subtitle="Le domande del personale da decidere, in ordine di data; ogni decisione è protocollata"
        aside={
          <div className="actions">
            <div className="stats">
              <Stat
                label="Da decidere"
                value={queue.length}
                tone={queue.length ? 'amber' : undefined}
              />
            </div>
            <Link className="btn line" href="/personale">
              Le mie domande
            </Link>
            {can.presidenza ? (
              <Link className="btn line" href="/segreteria/supplenze">
                Supplenze
              </Link>
            ) : null}
          </div>
        }
      />
      {approved ? (
        <div className="callout accent" role="status" style={{ marginTop: 20 }}>
          <div style={{ flex: 1 }}>
            {approved.applicantName}: {STAFF_REQUEST_KIND_LABELS[approved.kind]?.toLowerCase()}{' '}
            accolta. Se lascia ore di lezione scoperte, la presidenza le copre in «Supplenze».
          </div>
          <Link className="btn small" href={`/segreteria/supplenze?data=${approved.startsOn}`}>
            Vedi le ore scoperte
          </Link>
        </div>
      ) : null}
      {!decides ? (
        <Empty title="Non decidi domande del personale.">
          Le decide chi ha scelto la scuola in «Parametri»: il dirigente, il vicario o il DSGA. Le
          tue domande sono in «Le mie domande».
        </Empty>
      ) : queue.length === 0 ? (
        <Empty title="Nessuna domanda da decidere.">
          Le nuove domande del personale arrivano qui, già protocollate.
        </Empty>
      ) : (
        <Block title="Da decidere" hint={`${queue.length}`}>
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Chi</th>
                  <th scope="col">Domanda</th>
                  <th scope="col">Quando</th>
                  <th scope="col">Protocollo</th>
                  <th scope="col" className="r">
                    Decisione
                  </th>
                </tr>
              </thead>
              <tbody>
                {queue.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{r.applicantName}</th>
                    <td>
                      {STAFF_REQUEST_KIND_LABELS[r.kind]}
                      {r.reason ? <div className="label">{r.reason}</div> : null}
                    </td>
                    <td className="num">{periodOf(r)}</td>
                    <td className="num">
                      {r.protocolSignature}
                      <div className="label">{formatInstant(r.submittedAt)}</div>
                    </td>
                    <td className="r" style={{ whiteSpace: 'nowrap' }}>
                      <StaffRequestFilesButton request={r} onOpen={() => setFiles(r)} />{' '}
                      {paperOnly ? (
                        <span className="label">si decide sul modulo firmato</span>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn small accent"
                            aria-label={`Accogli la domanda di ${r.applicantName}, ${r.protocolSignature}`}
                            onClick={() => void decide(r, 'approved')}
                          >
                            Accogli
                          </button>{' '}
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Respingi la domanda di ${r.applicantName}, ${r.protocolSignature}`}
                            onClick={() => setRejecting(r)}
                          >
                            Respingi
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        </Block>
      )}
      {can.has('staff.admin') ? <CertificateRequestsBlock /> : null}
      {can.has('staff.admin') ? <DecreesBlock /> : null}
      {can.has('staff.admin') ? <PaperRequestsBlock /> : null}
      {can.presidenza ? <DelegationsBlock /> : null}
      {files ? (
        <StaffRequestFilesDialog request={files} mayAttach={false} onClose={() => setFiles(null)} />
      ) : null}
      {rejecting ? (
        <Dialog
          title={`Respingi la domanda di ${rejecting.applicantName}`}
          onClose={() => setRejecting(null)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = String(new FormData(e.currentTarget).get('reason')).trim();
              void decide(rejecting, 'rejected', reason);
            }}
          >
            <label className="field">
              Motivo (lo legge chi ha fatto la domanda)
              <input name="reason" required minLength={2} maxLength={1000} />
            </label>
            <button type="submit" className="btn danger" style={{ width: 'fit-content' }}>
              Respingi
            </button>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
