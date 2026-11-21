import type { PaymentNoticeDocument, PaymentReceipt } from '@registro/contracts';
import { formatNoticeCode } from '@registro/domain';
import { euroText, italianDate, italianInstant, type Struct, TaggedPdf } from '../common/pdf';

const LEFT = 48;
const RIGHT = 547;
const COLUMN = 310;
const MARGINS = { top: 40, bottom: 36, left: LEFT, right: 595.28 - RIGHT };

/** The QR code, square of `side` points with its top-left corner at (x, y), quiet zone included. */
function drawQr(pdf: TaggedPdf, rows: readonly string[], x: number, y: number, side: number) {
  const doc = pdf.doc;
  const modules = rows.length + 8;
  const unit = side / modules;
  doc.rect(x, y, side, side).fill('#ffffff');
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++)
      if (row[c] === '1') doc.rect(x + (c + 4) * unit, y + (r + 4) * unit, unit, unit);
  });
  doc.fill('#000000');
}

/** A section with its heading: the small grey capitals of the notice, read as a heading. */
function section(
  pdf: TaggedPdf,
  parent: Struct,
  heading: string,
  y: number,
  fill: (s: Struct, y: number) => number,
  x = LEFT,
  width = RIGHT - LEFT,
  level = 'H2',
) {
  let end = y;
  pdf.group(parent, 'Sect', (s) => {
    const top = pdf.text(
      s,
      level,
      heading,
      { x, y, width },
      { font: 'bold', size: 9, muted: true },
    );
    end = fill(s, top + 4);
  });
  return end;
}

/**
 * The pagoPA notice on one A4 page, after the sections of the «Avviso di pagamento» of the PagoPA
 * specifications: the object, creditor and recipient, how much and by when, where to pay, and
 * the payment slip with the QR code, the codice avviso and the codice fiscale of the creditor.
 * Printed, it is paid at a bank, post office or shop; kept as a file, from a payment app.
 * Tagged (A11Y-15): each column is a section with its heading, read one after the other, and the
 * QR code is a figure with its alternative text.
 */
export async function paymentNoticePdf(notice: PaymentNoticeDocument): Promise<Uint8Array> {
  const pdf = new TaggedPdf({
    title: `Avviso di pagamento ${notice.noticeCode}`,
    margins: MARGINS,
  });
  const { root } = pdf;
  const amount = euroText(notice.amountCents);
  const due = italianDate(notice.dueOn);
  const code = formatNoticeCode(notice.noticeCode);
  const full = RIGHT - LEFT;

  pdf.text(
    root,
    'H1',
    'AVVISO DI PAGAMENTO',
    { x: LEFT, y: 40, width: 380 },
    { font: 'bold', size: 16 },
  );
  pdf.text(
    root,
    'P',
    'pagoPA',
    { x: RIGHT - 60, y: 41, width: 60 },
    { font: 'bold', size: 14, align: 'right' },
  );
  let y = pdf.text(
    root,
    'P',
    notice.description,
    { x: LEFT, y: 64, width: full },
    { font: 'bold', size: 12 },
  );
  pdf.rule(y + 4);

  // Creditor and recipient side by side: two sections, the first read whole before the second.
  y += 14;
  const creditorEnd = section(
    pdf,
    root,
    'ENTE CREDITORE',
    y,
    (s, top) => {
      let at = pdf.text(
        s,
        'P',
        notice.creditor.name,
        { x: LEFT, y: top, width: 240 },
        { font: 'bold', size: 11 },
      );
      at = pdf.text(s, 'P', `Codice fiscale ${notice.creditor.taxCode}`, {
        x: LEFT,
        y: at + 2,
        width: 240,
      });
      if (notice.creditor.info)
        at = pdf.text(
          s,
          'P',
          notice.creditor.info,
          { x: LEFT, y: at + 2, width: 240 },
          { size: 9 },
        );
      return at;
    },
    LEFT,
    240,
  );
  const debtorEnd = section(
    pdf,
    root,
    'DESTINATARIO AVVISO',
    y,
    (s, top) => {
      const at = pdf.text(
        s,
        'P',
        notice.debtor.name,
        { x: COLUMN, y: top, width: RIGHT - COLUMN },
        { font: 'bold', size: 11 },
      );
      return pdf.text(s, 'P', `Codice fiscale ${notice.debtor.taxCode}`, {
        x: COLUMN,
        y: at + 2,
        width: RIGHT - COLUMN,
      });
    },
    COLUMN,
    RIGHT - COLUMN,
  );
  y = Math.max(creditorEnd, debtorEnd) + 8;
  pdf.rule(y);

  y = section(pdf, root, 'QUANTO E QUANDO PAGARE?', y + 12, (s, top) => {
    let bottom = top;
    pdf.block(s, 'P', () => {
      pdf.paint(amount, { x: LEFT, y: top, width: 150 }, { font: 'bold', size: 18 });
      bottom = pdf.doc.y;
      pdf.paint(
        `entro il ${due}`,
        { x: LEFT + 150, y: top + 5, width: full - 150 },
        { font: 'bold', size: 12 },
      );
    });
    return pdf.text(
      s,
      'P',
      'L’importo è aggiornato al momento del pagamento: potrebbe cambiare per eventuali sgravi, ' +
        'interessi o altre variazioni comunicate dalla scuola.',
      { x: LEFT, y: bottom + 4, width: full },
      { size: 9, muted: true },
    );
  });
  y += 8;
  pdf.rule(y);

  y = section(pdf, root, 'DOVE PAGARE?', y + 12, (s, top) => {
    const online = section(
      pdf,
      s,
      'Sul sito o con le app',
      top + 2,
      (o, at) =>
        pdf.text(
          o,
          'P',
          `Con l’app IO, l’home banking o l’app della tua banca e degli altri canali di pagamento: ` +
            `carte, conto corrente${notice.creditor.cbillCode ? ', CBILL' : ''}.`,
          { x: LEFT, y: at - 2, width: 240 },
          { size: 9 },
        ),
      LEFT,
      240,
      'H3',
    );
    const offline = section(
      pdf,
      s,
      'Sul territorio',
      top + 2,
      (o, at) =>
        pdf.text(
          o,
          'P',
          'Negli uffici postali, in banca, in ricevitoria, dal tabaccaio, al bancomat e al ' +
            'supermercato, con questo avviso stampato.',
          { x: COLUMN, y: at - 2, width: RIGHT - COLUMN },
          { size: 9 },
        ),
      COLUMN,
      RIGHT - COLUMN,
      'H3',
    );
    return Math.max(online, offline);
  });
  y += 8;
  pdf.rule(y);

  // The payment slip: QR code and the data to type in when the QR code cannot be read.
  y = section(pdf, root, 'BANCHE E ALTRI CANALI', y + 12, (s, top) => {
    const qrSide = 150;
    pdf.block(s, 'Figure', () => drawQr(pdf, notice.qrRows, LEFT - 10, top + 4, qrSide), {
      bbox: [LEFT - 10, top + 4, LEFT - 10 + qrSide, top + 4 + qrSide],
      alt: `Codice QR dell’avviso ${code}, da inquadrare con l’app di pagamento: contiene il codice avviso, il codice fiscale dell’ente creditore e l’importo.`,
    });
    const x = LEFT + qrSide + 10;
    const width = RIGHT - x;
    let at = pdf.text(
      s,
      'P',
      'Inquadra il codice QR con la tua app di pagamento o usa i dati qui sotto.',
      { x, y: top + 6, width },
      { size: 9, muted: true },
    );
    at += 8;
    // Each datum as a label and its value, one paragraph each: read in pairs.
    const field = (label: string, value: string, fx = x, fw = width) => {
      pdf.group(s, 'Div', (d) => {
        const end = pdf.text(d, 'P', label, { x: fx, y: at, width: fw }, { size: 8, muted: true });
        at = pdf.text(d, 'P', value, { x: fx, y: end, width: fw }, { font: 'bold', size: 10 }) + 3;
      });
    };
    field('Destinatario', notice.debtor.name);
    field('Ente creditore', notice.creditor.name);
    field('Oggetto del pagamento', notice.description);
    const pair = (a: [string, string], b: [string, string] | null, size: number) => {
      const row = at;
      let end = row;
      for (const [i, item] of [a, b].entries()) {
        if (!item) continue;
        at = row;
        pdf.group(s, 'Div', (d) => {
          const fx = x + i * 200;
          const label = pdf.text(
            d,
            'P',
            item[0],
            { x: fx, y: row, width: 195 },
            { size: 8, muted: true },
          );
          end = Math.max(
            end,
            pdf.text(d, 'P', item[1], { x: fx, y: label, width: 195 }, { font: 'bold', size }),
          );
        });
      }
      at = end + 6;
    };
    pair(['Codice avviso', code], ['Cod. fiscale ente creditore', notice.creditor.taxCode], 12);
    pair(
      ['Importo', amount],
      notice.creditor.cbillCode ? ['Codice CBILL', notice.creditor.cbillCode] : null,
      12,
    );
    return Math.max(at, top + 4 + qrSide);
  });
  y += 8;
  pdf.rule(y);
  pdf.text(
    root,
    'P',
    `Avviso emesso il ${italianInstant(notice.issuedAt)}. IUV ${notice.iuv}. ` +
      'Questo avviso vale anche come documento digitale: conservalo o paga direttamente dall’app.',
    { x: LEFT, y: y + 8, width: full },
    { size: 8, muted: true },
  );
  return pdf.finish();
}

/**
 * The receipt of a paid notice on one A4 page: what the school recorded from its payment
 * partner. The ricevuta telematica of pagoPA stays with the payer's payment channel. Tagged
 * (A11Y-15): the data are a table of two columns, the label a row header.
 */
export async function paymentReceiptPdf(receipt: PaymentReceipt): Promise<Uint8Array> {
  const pdf = new TaggedPdf({
    title: `Ricevuta di pagamento ${receipt.noticeCode}`,
    margins: MARGINS,
  });
  const { root } = pdf;
  const full = RIGHT - LEFT;
  pdf.text(
    root,
    'H1',
    'RICEVUTA DI PAGAMENTO',
    { x: LEFT, y: 40, width: 380 },
    { font: 'bold', size: 16 },
  );
  pdf.text(
    root,
    'P',
    'pagoPA',
    { x: RIGHT - 60, y: 41, width: 60 },
    { font: 'bold', size: 14, align: 'right' },
  );
  let y = pdf.text(
    root,
    'P',
    receipt.creditor.name,
    { x: LEFT, y: 66, width: full },
    { font: 'bold', size: 12 },
  );
  if (receipt.creditor.taxCode)
    y = pdf.text(root, 'P', `Codice fiscale ${receipt.creditor.taxCode}`, {
      x: LEFT,
      y: y + 2,
      width: full,
    });
  if (receipt.creditor.info)
    y = pdf.text(root, 'P', receipt.creditor.info, { x: LEFT, y: y + 2, width: full }, { size: 9 });
  pdf.rule(y + 6);
  y += 16;
  const rows: [string, string][] = [
    ['Pagamento di', receipt.debtor.name],
    ['Codice fiscale', receipt.debtor.taxCode],
    ['Oggetto del pagamento', receipt.description],
    ['Importo pagato', euroText(receipt.amountCents)],
    ['Pagato il', italianInstant(receipt.paidAt)],
    ['Codice avviso', formatNoticeCode(receipt.noticeCode)],
    ['IUV', receipt.iuv],
  ];
  if (receipt.paymentReference) rows.push(['Riferimento del pagamento', receipt.paymentReference]);
  if (receipt.recordedAt)
    rows.push(['Registrato dalla scuola il', italianInstant(receipt.recordedAt)]);
  pdf.group(root, 'Table', (table) => {
    for (const [label, value] of rows)
      pdf.group(table, 'TR', (tr) => {
        const a = pdf.text(
          tr,
          'TH',
          label,
          { x: LEFT, y: y + 2, width: 165 },
          { size: 9, muted: true },
          { scope: 'Row' },
        );
        const b = pdf.text(
          tr,
          'TD',
          value,
          { x: 220, y, width: RIGHT - 220 },
          { font: 'bold', size: 11 },
        );
        y = Math.max(a, b) + 6;
      });
  });
  pdf.rule(y);
  pdf.text(
    root,
    'P',
    'La scuola attesta di aver ricevuto il pagamento come comunicato dal suo partner pagoPA. ' +
      'La ricevuta telematica pagoPA resta disponibile presso il canale con cui hai pagato.',
    { x: LEFT, y: y + 10, width: full },
    { size: 9, muted: true },
  );
  return pdf.finish();
}
