import type { PaymentNoticeDocument, PaymentReceipt } from '@registro/contracts';
import { formatNoticeCode } from '@registro/domain';
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib';
import { A4, encodable, euroText, italianDate, italianInstant } from '../common/pdf';

const INK = rgb(0, 0, 0);
const MUTED = rgb(0.3, 0.3, 0.3);
const RULE = rgb(0.6, 0.6, 0.6);
const LEFT = 48;
const RIGHT = 547;

interface Writer {
  page: PDFPage;
  regular: PDFFont;
  bold: PDFFont;
  text: (
    text: string,
    x: number,
    y: number,
    options?: { font?: PDFFont; size?: number; muted?: boolean },
  ) => void;
  /** Wraps the text within `width`; returns the y under the last line. */
  paragraph: (
    text: string,
    x: number,
    y: number,
    width: number,
    options?: { font?: PDFFont; size?: number; muted?: boolean },
  ) => number;
  rule: (y: number) => void;
}

async function start(title: string): Promise<{ pdf: PDFDocument; w: Writer }> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setLanguage('it-IT');
  pdf.setProducer('Registro elettronico');
  const page = pdf.addPage(A4);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const text: Writer['text'] = (value, x, y, options = {}) => {
    const font = options.font ?? regular;
    page.drawText(encodable(font, value), {
      x,
      y,
      size: options.size ?? 10,
      font,
      color: options.muted ? MUTED : INK,
    });
  };
  const paragraph: Writer['paragraph'] = (value, x, y, width, options = {}) => {
    const font = options.font ?? regular;
    const size = options.size ?? 10;
    let line = '';
    let at = y;
    for (const word of encodable(font, value).split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(next, size) > width) {
        text(line, x, at, options);
        at -= size * 1.35;
        line = word;
      } else line = next;
    }
    if (line) {
      text(line, x, at, options);
      at -= size * 1.35;
    }
    return at;
  };
  const rule = (y: number) =>
    page.drawLine({ start: { x: LEFT, y }, end: { x: RIGHT, y }, thickness: 0.5, color: RULE });
  return { pdf, w: { page, regular, bold, text, paragraph, rule } };
}

/** The QR code, square of `side` points with its lower-left corner at (x, y), quiet zone included. */
function drawQr(page: PDFPage, rows: readonly string[], x: number, y: number, side: number) {
  const modules = rows.length + 8;
  const unit = side / modules;
  page.drawRectangle({ x, y, width: side, height: side, color: rgb(1, 1, 1) });
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++)
      if (row[c] === '1')
        page.drawRectangle({
          x: x + (c + 4) * unit,
          y: y + side - (r + 5) * unit,
          width: unit,
          height: unit,
          color: INK,
        });
  });
}

/**
 * The pagoPA notice on one A4 page, after the sections of the «Avviso di pagamento» of the PagoPA
 * specifications: the object, creditor and recipient, how much and by when, where to pay, and
 * the payment slip with the QR code, the codice avviso and the codice fiscale of the creditor.
 * Printed, it is paid at a bank, post office or shop; kept as a file, from a payment app.
 */
export async function paymentNoticePdf(notice: PaymentNoticeDocument): Promise<Uint8Array> {
  const { pdf, w } = await start(`Avviso di pagamento ${notice.noticeCode}`);
  const { text, paragraph, rule, bold } = w;
  const amount = euroText(notice.amountCents);
  const due = italianDate(notice.dueOn);
  const code = formatNoticeCode(notice.noticeCode);

  text('AVVISO DI PAGAMENTO', LEFT, 790, { font: bold, size: 16 });
  text('pagoPA', RIGHT - 52, 790, { font: bold, size: 14 });
  let y = paragraph(notice.description, LEFT, 768, RIGHT - LEFT, { font: bold, size: 12 });
  rule(y + 4);

  y -= 14;
  text('ENTE CREDITORE', LEFT, y, { font: bold, size: 9, muted: true });
  text('DESTINATARIO AVVISO', 310, y, { font: bold, size: 9, muted: true });
  y -= 16;
  const creditorEnd = paragraph(notice.creditor.name, LEFT, y, 240, { font: bold, size: 11 });
  const debtorEnd = paragraph(notice.debtor.name, 310, y, 237, { font: bold, size: 11 });
  y = Math.min(creditorEnd, debtorEnd);
  text(`Codice fiscale ${notice.creditor.taxCode}`, LEFT, y);
  text(`Codice fiscale ${notice.debtor.taxCode}`, 310, y);
  y -= 14;
  if (notice.creditor.info) y = paragraph(notice.creditor.info, LEFT, y, 240, { size: 9 });
  y -= 6;
  rule(y);

  y -= 22;
  text('QUANTO E QUANDO PAGARE?', LEFT, y, { font: bold, size: 9, muted: true });
  y -= 22;
  text(amount, LEFT, y, { font: bold, size: 18 });
  text(`entro il ${due}`, LEFT + 150, y + 2, { font: bold, size: 12 });
  y -= 18;
  y = paragraph(
    'L’importo è aggiornato al momento del pagamento: potrebbe cambiare per eventuali sgravi, ' +
      'interessi o altre variazioni comunicate dalla scuola.',
    LEFT,
    y,
    RIGHT - LEFT,
    { size: 9, muted: true },
  );
  y -= 8;
  rule(y);

  y -= 22;
  text('DOVE PAGARE?', LEFT, y, { font: bold, size: 9, muted: true });
  y -= 18;
  text('Sul sito o con le app', LEFT, y, { font: bold, size: 10 });
  text('Sul territorio', 310, y, { font: bold, size: 10 });
  y -= 14;
  const online = paragraph(
    `Con l’app IO, l’home banking o l’app della tua banca e degli altri canali di pagamento: ` +
      `carte, conto corrente${notice.creditor.cbillCode ? ', CBILL' : ''}.`,
    LEFT,
    y,
    240,
    { size: 9 },
  );
  const offline = paragraph(
    'Negli uffici postali, in banca, in ricevitoria, dal tabaccaio, al bancomat e al ' +
      'supermercato, con questo avviso stampato.',
    310,
    y,
    237,
    { size: 9 },
  );
  y = Math.min(online, offline) - 8;
  rule(y);

  // The payment slip: QR code and the data to type in when the QR code cannot be read.
  y -= 22;
  text('BANCHE E ALTRI CANALI', LEFT, y, { font: bold, size: 9, muted: true });
  const qrSide = 150;
  const slipTop = y - 10;
  drawQr(w.page, notice.qrRows, LEFT - 10, slipTop - qrSide, qrSide);
  const x = LEFT + qrSide + 10;
  let s = slipTop - 8;
  paragraph(
    'Inquadra il codice QR con la tua app di pagamento o usa i dati qui sotto.',
    x,
    s,
    RIGHT - x,
    { size: 9, muted: true },
  );
  s -= 26;
  const field = (label: string, value: string) => {
    text(label, x, s, { size: 8, muted: true });
    s -= 12;
    s = paragraph(value, x, s, RIGHT - x, { font: bold, size: 10 }) - 3;
  };
  field('Destinatario', notice.debtor.name);
  field('Ente creditore', notice.creditor.name);
  field('Oggetto del pagamento', notice.description);
  text('Codice avviso', x, s, { size: 8, muted: true });
  text('Cod. fiscale ente creditore', x + 200, s, { size: 8, muted: true });
  s -= 15;
  text(code, x, s, { font: bold, size: 12 });
  text(notice.creditor.taxCode, x + 200, s, { font: bold, size: 12 });
  s -= 22;
  text('Importo', x, s, { size: 8, muted: true });
  if (notice.creditor.cbillCode) text('Codice CBILL', x + 200, s, { size: 8, muted: true });
  s -= 15;
  text(amount, x, s, { font: bold, size: 13 });
  if (notice.creditor.cbillCode)
    text(notice.creditor.cbillCode, x + 200, s, { font: bold, size: 12 });
  y = Math.min(s, slipTop - qrSide) - 18;
  rule(y);
  y -= 14;
  paragraph(
    `Avviso emesso il ${italianInstant(notice.issuedAt)}. IUV ${notice.iuv}. ` +
      'Questo avviso vale anche come documento digitale: conservalo o paga direttamente dall’app.',
    LEFT,
    y,
    RIGHT - LEFT,
    { size: 8, muted: true },
  );
  return pdf.save();
}

/**
 * The receipt of a paid notice on one A4 page: what the school recorded from its payment
 * partner. The ricevuta telematica of pagoPA stays with the payer's payment channel.
 */
export async function paymentReceiptPdf(receipt: PaymentReceipt): Promise<Uint8Array> {
  const { pdf, w } = await start(`Ricevuta di pagamento ${receipt.noticeCode}`);
  const { text, paragraph, rule, bold } = w;
  text('RICEVUTA DI PAGAMENTO', LEFT, 790, { font: bold, size: 16 });
  text('pagoPA', RIGHT - 52, 790, { font: bold, size: 14 });
  let y = paragraph(receipt.creditor.name, LEFT, 766, RIGHT - LEFT, { font: bold, size: 12 });
  if (receipt.creditor.taxCode) {
    text(`Codice fiscale ${receipt.creditor.taxCode}`, LEFT, y);
    y -= 14;
  }
  if (receipt.creditor.info)
    y = paragraph(receipt.creditor.info, LEFT, y, RIGHT - LEFT, { size: 9 });
  rule(y);
  y -= 26;
  const row = (label: string, value: string) => {
    text(label, LEFT, y, { size: 9, muted: true });
    y = paragraph(value, 220, y, RIGHT - 220, { font: bold, size: 11 }) - 6;
  };
  row('Pagamento di', receipt.debtor.name);
  row('Codice fiscale', receipt.debtor.taxCode);
  row('Oggetto del pagamento', receipt.description);
  row('Importo pagato', euroText(receipt.amountCents));
  row('Pagato il', italianInstant(receipt.paidAt));
  row('Codice avviso', formatNoticeCode(receipt.noticeCode));
  row('IUV', receipt.iuv);
  if (receipt.paymentReference) row('Riferimento del pagamento', receipt.paymentReference);
  if (receipt.recordedAt) row('Registrato dalla scuola il', italianInstant(receipt.recordedAt));
  rule(y);
  y -= 16;
  paragraph(
    'La scuola attesta di aver ricevuto il pagamento come comunicato dal suo partner pagoPA. ' +
      'La ricevuta telematica pagoPA resta disponibile presso il canale con cui hai pagato.',
    LEFT,
    y,
    RIGHT - LEFT,
    { size: 9, muted: true },
  );
  return pdf.save();
}
