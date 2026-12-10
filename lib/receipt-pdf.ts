/// <reference lib="es2022.intl" />
// Server-side A4 PDFs, using saved booking amounts and the same ledger as the booking page.
import PDFDocument from 'pdfkit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EVENT_LABEL, SLOT_LABEL, bookingReference, formatINR, prettyDate } from './format';
import { buildLedger, MODE_LABEL, receiptNumberLabel, type PaymentRow } from './payments';

type Amount = number | string;
export interface ReceiptData {
  garden: { name: string; owner_phone?: string | null };
  booking: { id: string; customer_name: string; phone: string; event_type: string; event_date: string; slot: string; guests: number; status: string };
  money: { subtotal: Amount; discount: Amount; total_amount: Amount; advance: Amount; balance_paid: Amount; balance: Amount };
  lines: { item_name: string; quantity: Amount; unit_rate: Amount; line_total: Amount }[];
  payments: PaymentRow[];
}

const fonts = {
  regular: join(process.cwd(), 'node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-latin-400-normal.woff'),
  bold: join(process.cwd(), 'node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-latin-700-normal.woff'),
  hindi: join(process.cwd(), 'node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff'),
  hindiBold: join(process.cwd(), 'node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-700-normal.woff'),
};
const moneyText = (x: Amount) => formatINR(Number(x));
const quarter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 6 });
const ink = '#30201D', muted = '#645853', burgundy = '#720F26', gold = '#B38E43', border = '#DDD4CD';
const W = 503, X = 46, BODY_BOTTOM = 766;
const dev = /[\u0900-\u097F\u20B9]/u;
const runs = (s: string) => s.match(/[\u0900-\u097F\u20B9]+|[^\u0900-\u097F\u20B9]+/gu) ?? [];

export async function renderReceiptPdf(data: ReceiptData, paymentId?: string): Promise<Buffer | null> {
  const { garden, booking: b, money, lines, payments } = data;
  const ledger = buildLedger(Number(money.total_amount), Number(money.advance), Number(money.balance_paid), payments);
  const paymentLine = paymentId ? ledger.entries.find(e => (e.kind === 'payment' || e.kind === 'voided') && e.payment.id === paymentId) : undefined;
  if (paymentId && (!paymentLine || (paymentLine.kind !== 'payment' && paymentLine.kind !== 'voided'))) return null;
  const detail = paymentLine?.kind === 'payment' || paymentLine?.kind === 'voided' ? paymentLine : undefined;
  const title = detail ? 'Payment receipt' : 'Booking bill';
  const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, info: { Title: title, Author: garden.name } });
  const buffers: Buffer[] = [];
  const bytes = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (buf: Buffer) => buffers.push(buf));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);
  });
  for (const [key, path] of Object.entries(fonts)) doc.registerFont(key, readFileSync(path));
  const face = (s: string, bold: boolean) => dev.test(s) ? (bold ? 'hindiBold' : 'hindi') : (bold ? 'bold' : 'regular');
  const measure = (s: string, size: number, bold: boolean) => runs(s).reduce((sum, r) => sum + doc.font(face(r, bold)).fontSize(size).widthOfString(r), 0);
  const draw = (s: string, x: number, y: number, size = 10, bold = false, color = ink, right?: number) => {
    let pos = right === undefined ? x : right - measure(s, size, bold);
    for (const r of runs(s)) {
      doc.font(face(r, bold)).fontSize(size).fillColor(color).text(r, pos, y, { lineBreak: false, baseline: 'alphabetic' });
      pos += measure(r, size, bold);
    }
  };
  const graphemes = new Intl.Segmenter('hi', { granularity: 'grapheme' });
  const wrap = (s: string, width: number, size: number, bold = false) => {
    const result: string[] = []; let line = '';
    for (const word of s.trim().split(/\s+/u)) {
      if (measure(line ? `${line} ${word}` : word, size, bold) <= width) { line += (line ? ' ' : '') + word; continue; }
      if (line) result.push(line);
      line = '';
      for (const { segment } of graphemes.segment(word)) {
        if (line && measure(line + segment, size, bold) > width) { result.push(line); line = ''; }
        line += segment;
      }
    }
    if (line || !result.length) result.push(line);
    return result;
  };
  const rule = (y: number, color = border) => { doc.moveTo(X, y).lineTo(X + W, y).lineWidth(0.65).strokeColor(color).stroke(); };
  let y = 52;
  const top = () => {
    const names = wrap(garden.name, W, 20, true);
    for (const name of names) { draw(name, X, y, 20, true, burgundy); y += 24; }
    draw(title, X, y + 4, 11, true, muted);
    y += 19; rule(y, gold); y += 20;
  };
  const more = () => { doc.addPage(); y = 53; top(); };
  const ensure = (h: number) => { if (y + h > BODY_BOTTOM) more(); };
  const meta = (label: string, value: string) => {
    const parts = wrap(value, W - 125, 10, true);
    ensure(18 + 13 * parts.length);
    draw(label, X, y, 9, false, muted);
    for (const p of parts) { draw(p, X + 125, y, 10, true); y += 14; }
    y += 3;
  };
  const cols = [X + 309, X + 382, X + W - 9];
  const heading = (label: string, rest: string[]) => {
    doc.rect(X, y - 12, W, 21).fill('#F5F1ED');
    draw(label, X + 9, y, 9, true, muted);
    rest.forEach((v, i) => draw(v, X, y, 9, true, muted, cols[i]));
    y += 23;
  };
  const row = (label: string, cells: string[], section: () => void, dim = false) => {
    const wrapped = wrap(label, 215, 9.5);
    const need = Math.max(22, wrapped.length * 13 + 8);
    if (y + need > BODY_BOTTOM) { more(); section(); }
    let i = 0;
    for (const part of wrapped) {
      if (y + 19 > BODY_BOTTOM) { more(); section(); }
      draw(part, X + 9, y, 9.5, false, dim ? muted : ink);
      if (i++ === 0) cells.forEach((v, col) => draw(v, X, y, 9.5, false, dim ? muted : ink, cols[col]));
      y += 13;
    }
    rule(y - 6); y += 8;
  };
  const sum = (label: string, val: string, strong = false) => {
    if (strong) doc.rect(X + 235, y - 13, W - 235, 22).fill('#F5F1ED');
    draw(label, X + 245, y, 10, strong, strong ? burgundy : ink);
    draw(val, X, y, 10, strong, strong ? burgundy : ink, X + W - 9);
    y += 21;
  };

  top();
  if (detail) {
    const p = detail.payment;
    meta('Receipt number', receiptNumberLabel(p.receipt_no));
    meta('Jama ki tareekh', prettyDate(p.paid_on));
    meta('Kaise mila', MODE_LABEL[p.mode] ?? p.mode);
    if (detail.kind === 'voided') meta('Status', 'Hata di gayi (void). Jama mein shamil nahi.');
    meta('Booking ref', bookingReference(b.id));
    meta('Customer', b.customer_name);
    meta('Function', `${EVENT_LABEL[b.event_type] ?? b.event_type} | ${prettyDate(b.event_date)}`);
    y += 16; ensure(62); rule(y - 12, gold);
    sum(detail.kind === 'voided' ? 'Hatai gayi rakam' : 'Mili rakam', moneyText(p.amount), true);
    if (detail.kind === 'payment') sum('Is payment ke baad baaki', moneyText(detail.balanceAfter), true);
  } else {
    meta('Booking ref', bookingReference(b.id));
    meta('Customer', b.customer_name);
    meta('Phone', b.phone);
    meta('Function', EVENT_LABEL[b.event_type] ?? b.event_type);
    meta('Tareekh aur slot', `${prettyDate(b.event_date)} | ${SLOT_LABEL[b.slot] ?? b.slot}`);
    meta('Mehmaan', quarter.format(b.guests));
    if (b.status !== 'confirmed') meta('Booking status', b.status === 'cancelled' ? 'Cancelled' : 'Hold');
    y += 14;
    const ratesHeading = () => heading('Samaan / service', ['Quantity', 'Rate', 'Rakam']);
    ensure(65); ratesHeading();
    for (const l of lines) row(l.item_name, [quarter.format(Number(l.quantity)), moneyText(l.unit_rate), moneyText(l.line_total)], ratesHeading);
    if (!lines.length) row('Koi rate item nahi.', [], ratesHeading);
    y += 6; ensure(72);
    sum('Kul rate (bina discount)', moneyText(money.subtotal));
    sum('Discount', Number(money.discount) === 0 ? moneyText(0) : `- ${moneyText(money.discount)}`);
    sum('Kul rakam', moneyText(money.total_amount), true);
    y += 12;
    const paymentsHeading = () => heading('Jama / payment', ['Tareekh', 'Mode', 'Rakam']);
    ensure(65); paymentsHeading();
    for (const e of ledger.entries) {
      if (e.kind === 'advance' || e.kind === 'old') {
        row(e.kind === 'advance' ? 'Advance (booking ke time)' : 'Pehle ka jama (ledger se pehle)', ['', '', moneyText(e.amount)], paymentsHeading);
      } else {
        const p = e.payment;
        row(receiptNumberLabel(p.receipt_no) + (e.kind === 'voided' ? ' (hata di gayi)' : ''), [prettyDate(p.paid_on), MODE_LABEL[p.mode] ?? p.mode, moneyText(p.amount)], paymentsHeading, e.kind === 'voided');
      }
    }
    if (!ledger.entries.length) row('Abhi koi payment nahi likhi.', [], paymentsHeading);
    y += 8; ensure(52);
    sum('Kul jama', moneyText(Number(money.advance) + Number(money.balance_paid)));
    sum('Baaki', moneyText(money.balance), true);
  }

  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i + pages.start);
    rule(789, gold);
    if (garden.owner_phone?.trim()) {
      const contact = wrap(`Garden ka contact: ${garden.owner_phone.trim()}`, W - 70, 8);
      contact.slice(0, 2).forEach((line, j) => draw(line, X, 804 + j * 10, 8, false, muted));
    }
    draw(`${i + 1} / ${pages.count}`, X, 804, 8, false, muted, X + W);
  }
  doc.end();
  return bytes;
}
