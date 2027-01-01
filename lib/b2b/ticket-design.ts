import type { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CONTACT } from '@/lib/contact';
import { C, type RGB, type TicketData, type TicketFonts, cap, niceName, openTicket, statusBadge } from '@/lib/ticket-pdf';
import { brandColour } from './wordmark';

/**
 * The ticket of someone who booked with a B2B seller. The same family as our own ticket (card
 * with a stub, small labels, payment card), but two brands share it: both wordmarks on top, and
 * the stub in the colour of the seller's own logo.
 *
 * The amounts are what the customer pays the SELLER. What the seller pays us is never here.
 * The policy lines are a short form of /refund-policy and /terms: change them together.
 * All sizes are in mm.
 */

const NIGHT: RGB = [35, 14, 78]; // our side of the card
const W = 210, H = 297, M = 14, CW = W - 2 * M;
const PAD = 7;
const STUB = 48, SPLIT = W - M - STUB;
const BOTTOM = H - 17; // keep clear of the footer
const HALF = 88, X2 = W - M - HALF; // two columns

async function ourWordmark(): Promise<string | undefined> {
  try {
    const [{ readFile }, path] = await Promise.all([import('fs/promises'), import('path')]);
    return `data:image/png;base64,${(await readFile(path.join(process.cwd(), 'public', 'ghumakkars-wordmark-v2.png'))).toString('base64')}`;
  } catch {
    return undefined; // our name is then set in letters
  }
}

export async function sellerTicket(t: TicketData, fonts: TicketFonts | null): Promise<jsPDF> {
  const [ours, theirs] = await Promise.all([ourWordmark(), brandColour(t.sellerMark)]);
  const { doc, hasFonts, FAM, font, label } = openTicket(fonts);
  const seller = t.bookedWith!;
  const cancelled = t.status === 'cancelled';

  const money = (n: number) => (hasFonts ? '₹' : 'Rs ')
    + n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
  const wrap = (text: string, w: number, max = 9) => (doc.splitTextToSize(text, w) as string[]).slice(0, max);
  const rows = (lines: string[], x: number, y: number, step: number) => {
    lines.forEach((line, i) => doc.text(line, x, y + i * step));
    return y + (lines.length - 1) * step;
  };
  const line = (x1: number, y1: number, x2: number, y2: number, color: RGB = C.line, w = 0.2) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(w);
    doc.line(x1, y1, x2, y2);
  };
  const box = (x: number, y: number, w: number, h: number, r: number, fill: RGB | null, edge?: RGB) => {
    if (fill) doc.setFillColor(...fill);
    if (edge) {
      doc.setDrawColor(...edge);
      doc.setLineWidth(0.3);
    }
    doc.roundedRect(x, y, w, h, r, r, fill && edge ? 'FD' : fill ? 'F' : 'S');
  };
  /** One side of the card: round on its outer edge, straight where the two sides meet. */
  const side = (x: number, y: number, w: number, h: number, left: boolean, fill: RGB) => {
    const r = 4, k = r * 0.5523, s = left ? -1 : 1;
    doc.setFillColor(...fill);
    doc.lines([
      [s * (w - r), 0], [s * k, 0, s * r, r - k, s * r, r], [0, h - 2 * r],
      [0, k, s * (k - r), r, -s * r, r], [-s * (w - r), 0],
    ], left ? x + w : x, y, [1, 1], 'F', true);
  };
  const picture = (png: string, alias: string, x: number, cy: number, w: number, h: number) =>
    doc.addImage(png, 'PNG', x, cy - h / 2, w, h, alias, 'FAST');
  const ratio = (png: string) => {
    const size = doc.getImageProperties(png);
    return size.width / size.height;
  };
  /** The biggest size, from `size` down to `least`, at which the text fits on one line. */
  const fit = (style: 'bold' | 'heavy', text: string, w: number, size: number, least: number, color: RGB) => {
    do font(style, size, color); while (doc.getTextWidth(text) > w && (size -= 0.5) >= least);
  };

  // ── Both brands. They get the same area, so neither looks bigger ──
  const top = () => {
    doc.setFillColor(...C.brand);
    doc.rect(0, 0, SPLIT, 2.2, 'F');
    doc.setFillColor(...theirs);
    doc.rect(SPLIT, 0, W - SPLIT, 2.2, 'F');
    const cy = 16, end = SPLIT - 4;
    let x = M;
    if (ours) {
      picture(ours, 'ours', x, cy, 44, 44 / ratio(ours));
      x += 44;
    } else {
      font('heavy', 17, C.brand);
      doc.text('Ghumakkars', x, cy + 2.1);
      x += doc.getTextWidth('Ghumakkars');
    }
    x += 6;
    line(x - 1.2, cy - 1.2, x + 1.2, cy + 1.2, C.faint, 0.35);
    line(x - 1.2, cy + 1.2, x + 1.2, cy - 1.2, C.faint, 0.35);
    x += 6;
    if (t.sellerMark) {
      const a = ratio(t.sellerMark);
      const w = Math.min(Math.sqrt(300 * a), end - x, 13 * a);
      picture(t.sellerMark, 'seller', x, cy, w, w / a);
    } else {
      fit('heavy', seller, end - x, 17, 13, C.ink);
      if (wrap(seller, end - x).length > 2) font('heavy', 10, C.ink);
      const size = doc.getFontSize(), step = size * 0.42;
      const name = wrap(seller, end - x, 3);
      rows(name, x, cy + size * 0.123 - ((name.length - 1) * step) / 2, step);
    }
    label('E-TICKET', W - M, cy - 1.6, theirs, 'right', 7);
    font('normal', 8.5, C.muted);
    doc.text(`Booked on ${t.bookedOn}`, W - M, cy + 3.6, { align: 'right' });
  };
  top();

  const section = (title: string, y: number) => {
    box(M, y - 3.2, 1.4, 4.2, 0.7, C.brand);
    const w = label(title, M + 4.2, y, C.brandDeep, 'left', 7.5);
    line(M + 4.2 + w + 3.5, y - 1.1, W - M, y - 1.1);
  };
  const room = (y: number, need: number) => {
    if (y + need <= BOTTOM) return y;
    doc.addPage();
    top();
    return 34;
  };

  // ── The card: our side, and the stub in the seller's colour ──
  const hy = 28, hh = 63;
  side(M, hy, SPLIT - M + 0.2, hh, true, NIGHT);
  side(SPLIT, hy, STUB, hh, false, theirs);
  const lx = M + PAD, rx = SPLIT - PAD;

  const badge = statusBadge(t.status);
  font('bold', 6.8, badge.fg);
  const bw = doc.getTextWidth(badge.label) + 0.3 * (badge.label.length - 1) + 7;
  box(rx - bw, hy + 6.2, bw, 5.6, 2.8, badge.bg);
  doc.text(badge.label, rx - bw + 3.5, hy + 9.9, { charSpace: 0.3 });
  label('TRIP TICKET', lx, hy + 9.9, C.brandMuted);

  const sep = hy + 38;
  let size = 21;
  font('heavy', size, C.white);
  let title = wrap(t.tripTitle || 'Trip', rx - lx);
  for (const smaller of [17, 14]) {
    if (title.length <= (smaller === 17 ? 1 : 2)) break;
    font('heavy', (size = smaller), C.white);
    title = wrap(t.tripTitle, rx - lx);
  }
  title = title.slice(0, 2);
  const step = size * 0.4;
  const tall = size * 0.247 + (title.length - 1) * step + (t.destination ? 6.4 : 0);
  let y = rows(title, lx, hy + 12 + (sep - 2 - hy - 12 - tall) / 2 + size * 0.247, step);
  if (t.destination) {
    font('normal', 9.5, C.brandLine);
    doc.text(wrap(t.destination, rx - lx, 1), lx, y + 6.4);
  }

  // Going out and coming back
  line(lx, sep, rx, sep, [84, 60, 140], 0.25);
  const from = new Date(t.departure), to = new Date(t.ret);
  const known = !Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime());
  const weekday = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'long' });
  label('DEPARTS', lx, hy + 44.8, C.brandMuted);
  label('RETURNS', rx, hy + 44.8, C.brandMuted, 'right');
  font('bold', 13, C.white);
  const a = lx + doc.getTextWidth(t.departure) + 5, b = rx - doc.getTextWidth(t.ret) - 5;
  doc.text(t.departure, lx, hy + 51.4);
  doc.text(t.ret, rx, hy + 51.4, { align: 'right' });
  if (known) {
    font('normal', 8, C.brandLine);
    doc.text(weekday(from), lx, hy + 56.4);
    doc.text(weekday(to), rx, hy + 56.4, { align: 'right' });
    // Counted from the two dates. The trip's own text can say "5-6 days".
    const days = Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
    const ly = hy + 49.8;
    doc.setLineDashPattern([1, 1], 0);
    line(a, ly, b, ly, C.brandMuted, 0.3);
    doc.setLineDashPattern([], 0);
    doc.setFillColor(...C.white);
    doc.circle(a, ly, 0.8, 'F');
    doc.circle(b, ly, 0.8, 'F');
    if (days > 0) {
      const text = `${days} ${days === 1 ? 'day' : 'days'}`;
      font('bold', 7.5, C.white);
      const w = doc.getTextWidth(text) + 7;
      box((a + b - w) / 2, ly - 2.7, w, 5.4, 2.7, [84, 48, 168]);
      doc.text(text, (a + b) / 2, ly + 0.95, { align: 'center' });
    }
  }

  // The tear line, and the code on its white tile
  doc.setLineDashPattern([1.3, 1.1], 0);
  line(SPLIT, hy + 5, SPLIT, hy + hh - 5, C.white, 0.35);
  doc.setLineDashPattern([], 0);
  doc.setFillColor(...C.white);
  doc.circle(SPLIT, hy, 3, 'F');
  doc.circle(SPLIT, hy + hh, 3, 'F');
  const sw = STUB - 10, sx = SPLIT + 5, sc = sx + sw / 2;
  box(sx, hy + 5, sw, hh - 10, 2.5, C.white);
  const ref = (cy: number, s: number) => {
    font('heavy', s, NIGHT);
    const w = doc.getTextWidth(t.ref) + 0.6 * (t.ref.length - 1);
    doc.text(t.ref, sc - w / 2, cy, { charSpace: 0.6 });
  };
  if (t.qrDataUrl) {
    doc.addImage(t.qrDataUrl, 'PNG', sc - 14.5, hy + 9, 29, 29);
    label('BOOKING ID', sc, hy + 43.4, C.muted, 'center', 6);
    ref(hy + 49.2, 11.5);
    font('normal', 6, C.muted);
    doc.text('Scan to check this ticket', sc, hy + 54, { align: 'center' });
  } else {
    label('BOOKING ID', sc, hy + 29, C.muted, 'center', 6.5);
    ref(hy + 36.5, 13);
  }

  // ── Where to be, and where we write to ──
  y = hy + hh + 5;
  const cells: [string, string][] = [['PICKUP POINT', t.pickupPoint || 'To be confirmed'], ['EMAIL', t.email || 'Not given']];
  if (t.sellerRef) cells.push(['AGENT BOOKING NO.', t.sellerRef]);
  const wide = cells.length === 3 ? [78, 62, 42] : [98, 84];
  const texts = cells.map(([, v], i) => {
    const w = wide[i] - PAD - 4;
    if (i) {
      fit('bold', v, w, 9.5, 7.5, C.ink);
      // A long address breaks at the @, not in the middle of a word
      const lines = doc.getTextWidth(v) > w && v.includes('@') ? [v.slice(0, v.indexOf('@')), v.slice(v.indexOf('@'))] : wrap(v, w, 2);
      return { size: doc.getFontSize(), lines };
    }
    fit('bold', v, w, 9.5, 9, C.ink);
    return { size: doc.getFontSize(), lines: wrap(v, w, 4) };
  });
  const sh = 15 + (Math.max(...texts.map((x) => x.lines.length)) - 1) * 4.4;
  box(M, y, CW, sh, 3, C.brandSoft);
  let cx = M;
  cells.forEach(([k], i) => {
    if (i) line(cx, y + 3.5, cx, y + sh - 3.5, C.brandLine, 0.25);
    label(k, cx + (i ? 5 : PAD), y + 5.7, C.brand, 'left', 6.5);
    font('bold', texts[i].size, C.ink);
    rows(texts[i].lines, cx + (i ? 5 : PAD), y + 11, 4.4);
    cx += wide[i];
  });
  y += sh + 8.5;

  // ── Travellers, and extras when there are any ──
  const table = (name: string, head: string[], body: string[][], widths: Record<number, any>, after?: (data: any) => void) => {
    y = room(y, 24);
    section(name, y);
    const first = doc.getNumberOfPages();
    autoTable(doc, {
      startY: y + 3, theme: 'plain', margin: { left: M, right: M, top: 30, bottom: H - BOTTOM }, rowPageBreak: 'avoid',
      head: [head], body, columnStyles: widths,
      styles: { font: FAM, fontSize: 9, textColor: C.ink, cellPadding: { top: 2, bottom: 2, left: 3, right: 3 }, lineColor: C.line, lineWidth: { bottom: 0.2 }, valign: 'middle' },
      headStyles: { fillColor: C.brandSoft, textColor: C.brandDeep, fontStyle: 'bold', fontSize: 7, lineWidth: 0 },
      didParseCell: ({ cell, column, table: { columns } }) => {
        cell.styles.cellPadding = { top: 2, bottom: 2, left: column.index ? 3 : PAD, right: column.index === columns.length - 1 ? PAD : 3 };
      },
      willDrawPage: () => { if (doc.getNumberOfPages() > first) top(); },
      didDrawCell: after,
    });
    y = (doc as any).lastAutoTable.finalY + 8.5;
  };
  const people = t.passengers;
  const phone = (p?: string) => String(p || '').replace(/^(\d{5})(\d{5})$/, '$1 $2');
  table(people.length === 1 ? 'TRAVELLER' : `TRAVELLERS (${people.length})`, ['#', 'NAME', 'AGE', 'GENDER', 'MOBILE'], people.map((p, i) => [
    String(i + 1), niceName(p.name) || '—', String(p.age || '—'), cap(p.gender ? String(p.gender) : '') || '—', phone(p.phone) || '—',
  ]), { 0: { cellWidth: 16, textColor: C.faint }, 1: { fontStyle: 'bold' }, 2: { cellWidth: 20 }, 3: { cellWidth: 28 }, 4: { cellWidth: 42 } }, ({ section: part, column, row, cell }) => {
    if (part !== 'body' || column.index !== 1 || !people[row.index]?.isPrimary || people.length < 2) return;
    font('bold', 9, C.ink);
    const x = cell.x + 3 + doc.getTextWidth(cell.text[0]) + 2.5, by = cell.y + cell.height / 2 - 2;
    if (cell.text.length > 1 || x + 12 > cell.x + cell.width) return;
    box(x, by, 11, 4, 2, C.brandSoft);
    font('bold', 5.8, C.brand);
    doc.text('LEAD', x + 5.5 - 0.3, by + 2.75, { align: 'center', charSpace: 0.2 });
  });
  if (t.addons.length) {
    table('EXTRAS', ['EXTRA', 'FOR'], t.addons.map((x) => {
      const who = x.travellers.split(', ');
      return [x.name, who.length > 1 && who.length === people.length ? 'All travellers' : who.map(niceName).join(', ')];
    }), { 0: { fontStyle: 'bold', cellWidth: 80 } });
  }

  // ── Payment, and what to do before the trip ──
  const payW = 110, sideX = M + payW + 6, sideW = CW - payW - 6;
  const priced = t.grandTotal > 0;
  const due = !cancelled && t.remaining > 0;
  const note = cancelled ? '' : !priced ? `${seller} has your price and payment details.`
    : due ? `Pay the balance to ${seller} by the date they give you. An unpaid seat can be released.` : '';
  font('normal', 7.8, C.muted);
  const noteLines = note ? wrap(note, payW - 2 * PAD, 3) : [];
  font('bold', 9, C.ink);
  const agent = wrap(seller, 66, 2);
  const facts: [string, string[], RGB][] = [[cancelled || t.amountPaid > 0 ? 'Paid to' : priced ? 'Pay to' : 'Booked with', agent, C.ink]];
  if (cancelled) facts.unshift(['Status', ['Booking cancelled'], C.red]);
  else if (priced) facts.unshift(['Payment status', [!due ? 'Paid in full' : t.amountPaid > 0 ? 'Part paid, seat locked' : 'Not paid yet'], due ? C.amber : C.green]);
  const factsH = facts.reduce((sum, [, v]) => sum + 6 + (v.length - 1) * 4, 0);
  const payH = 8 + factsH + (priced ? 20.5 : 0) + (noteLines.length ? 3 + noteLines.length * 3.7 : 0) + (priced ? 3 : 0);

  const tips = cancelled ? [
    'This ticket is not valid for travel.',
    `For a refund, contact ${seller}.`,
    'Give your booking ID when you ask about it.',
  ] : [
    'Carry this ticket and a government photo ID: Aadhaar, driving licence or passport.',
    'Reach the pickup point 30 minutes before departure.',
    'Keep your phone on, so the trip captain can reach you.',
  ];
  font('normal', 8, C.body);
  const tipLines = tips.map((tip) => wrap(tip, sideW - 2 * PAD - 4));
  const tipH = 13.6 + tipLines.reduce((sum, l) => sum + l.length * 3.8 + 1.6, 0) - 1.4;
  const colH = Math.max(payH, tipH);
  y = room(y, colH + 5);
  section('PAYMENT AND TRAVEL', y);
  y += 4;
  {
    const px = M + PAD, pr = M + payW - PAD;
    box(M, y, payW, colH, 3, null, C.line);
    let at = y + 8;
    for (const [k, v, color] of facts) {
      font('normal', 9, C.muted);
      doc.text(k, px, at);
      font('bold', 9, color);
      v.forEach((row, i) => doc.text(row, pr, at + i * 4, { align: 'right' }));
      at += 6 + (v.length - 1) * 4;
    }
    if (priced) {
      line(px, at - 2.6, pr, at - 2.6);
      font('heavy', 11, C.ink);
      doc.text('Total price', px, at + 3.4);
      doc.text(money(t.grandTotal), pr, at + 3.4, { align: 'right' });
      const tiles: [string, string, RGB, RGB][] = [
        cancelled ? ['AMOUNT PAID', money(t.amountPaid), C.slate, C.slateSoft] : ['AMOUNT PAID', money(t.amountPaid), C.green, C.greenSoft],
        ...(due ? [['BALANCE DUE', money(t.remaining), C.amber, C.amberSoft] as [string, string, RGB, RGB]] : []),
      ];
      const tw = (pr - px - (tiles.length - 1) * 3) / tiles.length;
      tiles.forEach(([k, v, fg, bg], i) => {
        const x = px + i * (tw + 3);
        box(x, at + 7, tw, 13.5, 2, bg);
        label(k, x + 4, at + 12, fg, 'left', 6);
        font('heavy', 11.5, fg);
        doc.text(v, x + 4, at + 17.4);
      });
      at += 24;
    }
    font('normal', 7.8, C.muted);
    rows(noteLines, px, at + 1.6, 3.7);

    box(sideX, y, sideW, colH, 3, C.brandSoft);
    label(cancelled ? 'BOOKING CANCELLED' : 'BEFORE YOU GO', sideX + PAD, y + 8, C.brand, 'left', 6.5);
    at = y + 13.8;
    for (const lines of tipLines) {
      doc.setFillColor(...C.brand);
      doc.circle(sideX + PAD + 0.7, at - 1.05, 0.6, 'F');
      font('normal', 8, C.body);
      at = rows(lines, sideX + PAD + 4, at, 3.8) + 5.4;
    }
  }
  y += colH + 8.5;

  // ── The policy, in the words that matter ──
  const policy: [string, string[]][] = [
    ['CANCELLATION AND REFUND', [
      `To cancel, ask ${seller} about charges and refunds.`,
      'Not refundable: seat lock, payment fees, supplier costs.',
      'No refund for no-shows, late arrival or unused services.',
      'Full refund if Ghumakkars cancels for an operational reason.',
    ]],
    ['TERMS OF TRAVEL', [
      'Route, stay or timing can change for weather or safety.',
      'Weather cancellation: a new date or trip credit first.',
      'Alcohol, drugs or fighting: removal without a refund.',
      'Look after your own belongings, medicines and health.',
    ]],
  ];
  font('normal', 7.8, C.body);
  const cols = policy.map(([, list]) => list.map((item) => wrap(item, HALF - 4)));
  const listH = Math.max(...cols.map((list) => list.reduce((sum, l) => sum + l.length * 3.6 + 1.5, 0)));
  y = room(y, 9 + 5 + listH - 5.1); // to the last line of text
  section('POLICIES', y);
  y += 9;
  policy.forEach(([name], c) => {
    const x = c ? X2 : M;
    label(name, x, y, C.brandDeep, 'left', 6.5);
    let at = y + 5;
    for (const lines of cols[c]) {
      doc.setFillColor(...C.faint);
      doc.circle(x + 0.6, at - 1, 0.5, 'F');
      font('normal', 7.8, C.body);
      at = rows(lines, x + 4, at, 3.6) + 5.1;
    }
  });
  y += 5 + listH;

  // ── The seller's watermark, only where the page is free ──
  const free = BOTTOM - y;
  if (t.sellerMark && free > 20) {
    const r = ratio(t.sellerMark);
    const h = Math.min(free * 0.6, 40, 110 / r);
    doc.saveGraphicsState();
    doc.setGState(doc.GState({ opacity: 0.08 }));
    picture(t.sellerMark, 'seller', (W - h * r) / 2, y + free / 2, h * r, h);
    doc.restoreGraphicsState();
  }

  // ── Foot of every page. All of it can be pressed ──
  const pages = doc.getNumberOfPages();
  const site = CONTACT.siteUrl;
  const links: [string, string][] = [
    [CONTACT.phoneDisplay, CONTACT.phoneLink], [CONTACT.supportEmail, `mailto:${CONTACT.supportEmail}`],
    ['Refund policy', `${site}/refund-policy`], ['Terms', `${site}/terms`], ['Privacy', `${site}/privacy-policy`], [site.replace('https://', ''), site],
  ];
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    line(M, H - 14, W - M, H - 14);
    let x = M;
    links.forEach(([text, url], n) => {
      font(n > 1 && n < 5 ? 'bold' : 'normal', 7.5, n > 1 && n < 5 ? C.brand : C.muted);
      doc.textWithLink(text, x, H - 9, { url });
      x += doc.getTextWidth(text) + 6;
    });
    font('normal', 7.5, C.muted);
    doc.text(pages > 1 ? `Page ${i} of ${pages}` : `ID ${t.ref}`, W - M, H - 9, { align: 'right' });
  }
  return doc;
}
