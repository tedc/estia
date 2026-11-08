'use client';

import { DownloadSimpleIcon, PrinterIcon, QrCodeIcon, ReceiptIcon } from '@phosphor-icons/react';
import { PaymentNoticeDocumentSchema, PaymentReceiptSchema } from '@registro/contracts';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Dialog, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { euro, formatDate, formatInstant } from '@/lib/format';
import { groupedNoticeCode as grouped, QR_QUIET_ZONE, qrPath } from '@/lib/qr';

/** The QR code drawn from its rows of «1» and «0», with the quiet zone of four modules. */
export function QrCode({
  rows,
  label,
  size = 200,
}: {
  rows: string[];
  label: string;
  size?: number;
}) {
  const n = rows.length + 2 * QR_QUIET_ZONE;
  return (
    <svg
      viewBox={`0 0 ${n} ${n}`}
      width={size}
      height={size}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      style={{ background: '#fff', borderRadius: 4 }}
    >
      <path d={qrPath(rows)} fill="#000" />
    </svg>
  );
}

/**
 * The pagoPA notice on screen (to pay from the phone with the QR code or the code) and as a PDF
 * to print or keep: the same data, from `GET /payment-notices/:id/document`.
 */
export function NoticeDialog({ noticeId, onClose }: { noticeId: string; onClose: () => void }) {
  const { call, download } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call(`/payment-notices/${noticeId}/document?format=json`, {
        schema: PaymentNoticeDocumentSchema,
      }),
    [call, noticeId],
  );
  return (
    <Dialog title="Avviso di pagamento pagoPA" onClose={onClose} wide>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data && !error ? <Loading rows={4} /> : null}
      {data ? (
        <div className="cols" style={{ gap: 20, alignItems: 'start' }}>
          <div>
            <QrCode
              rows={data.qrRows}
              label={`Codice QR dell’avviso ${grouped(data.noticeCode)}: inquadralo con l’app di pagamento`}
            />
            <p className="label" style={{ maxWidth: 220 }}>
              <QrCodeIcon aria-hidden size={14} /> Inquadra il codice con l’app IO, della banca o di
              un altro canale pagoPA.
            </p>
          </div>
          <dl className="wide" style={{ margin: 0 }}>
            <dt className="label">Oggetto del pagamento</dt>
            <dd>{data.description}</dd>
            <dt className="label">Importo</dt>
            <dd>
              <strong className="num">{euro(data.amountCents)}</strong> entro il{' '}
              {formatDate(data.dueOn)}
            </dd>
            <dt className="label">Destinatario</dt>
            <dd>
              {data.debtor.name}, <span className="num">{data.debtor.taxCode}</span>
            </dd>
            <dt className="label">Ente creditore</dt>
            <dd>
              {data.creditor.name}, codice fiscale{' '}
              <span className="num">{data.creditor.taxCode}</span>
              {data.creditor.info ? <div className="label">{data.creditor.info}</div> : null}
            </dd>
            <dt className="label">Codice avviso</dt>
            <dd className="num">{grouped(data.noticeCode)}</dd>
            {data.creditor.cbillCode ? (
              <>
                <dt className="label">Codice CBILL</dt>
                <dd className="num">{data.creditor.cbillCode}</dd>
              </>
            ) : null}
          </dl>
        </div>
      ) : null}
      {data ? (
        <div className="actions" style={{ marginTop: 16 }}>
          <button
            type="button"
            className="btn accent"
            onClick={() =>
              void toast.run(
                () =>
                  download(
                    `/payment-notices/${noticeId}/document`,
                    `avviso-${data.noticeCode}.pdf`,
                  ),
                'Avviso scaricato',
              )
            }
          >
            <PrinterIcon aria-hidden size={16} /> Scarica il PDF da stampare
          </button>
          <p className="label">
            Stampato, si paga in posta, in banca, dal tabaccaio o in ricevitoria.
          </p>
        </div>
      ) : null}
    </Dialog>
  );
}

/** The receipt of a paid notice on screen and as a PDF, from `GET /payment-notices/:id/receipt`. */
export function ReceiptDialog({ noticeId, onClose }: { noticeId: string; onClose: () => void }) {
  const { call, download } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call(`/payment-notices/${noticeId}/receipt?format=json`, { schema: PaymentReceiptSchema }),
    [call, noticeId],
  );
  return (
    <Dialog title="Ricevuta di pagamento" onClose={onClose}>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data && !error ? <Loading rows={4} /> : null}
      {data ? (
        <>
          <dl style={{ margin: 0 }}>
            <dt className="label">Pagamento di</dt>
            <dd>{data.debtor.name}</dd>
            <dt className="label">Oggetto</dt>
            <dd>{data.description}</dd>
            <dt className="label">Importo pagato</dt>
            <dd>
              <strong className="num">{euro(data.amountCents)}</strong>, il{' '}
              {formatInstant(data.paidAt)}
            </dd>
            <dt className="label">Codice avviso</dt>
            <dd className="num">{grouped(data.noticeCode)}</dd>
            {data.paymentReference ? (
              <>
                <dt className="label">Riferimento del pagamento</dt>
                <dd className="num">{data.paymentReference}</dd>
              </>
            ) : null}
            <dt className="label">Ente creditore</dt>
            <dd>{data.creditor.name}</dd>
          </dl>
          <div className="actions" style={{ marginTop: 16 }}>
            <button
              type="button"
              className="btn accent"
              onClick={() =>
                void toast.run(
                  () =>
                    download(
                      `/payment-notices/${noticeId}/receipt`,
                      `ricevuta-${data.noticeCode}.pdf`,
                    ),
                  'Ricevuta scaricata',
                )
              }
            >
              <DownloadSimpleIcon aria-hidden size={16} /> Scarica la ricevuta in PDF
            </button>
          </div>
          <p className="label">
            <ReceiptIcon aria-hidden size={14} /> La ricevuta telematica pagoPA resta anche nel
            canale con cui hai pagato.
          </p>
        </>
      ) : null}
    </Dialog>
  );
}
