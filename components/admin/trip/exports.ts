import type { jsPDF as JsPdfType } from 'jspdf';
import { formatDeparture, scheduleLabel } from '@/lib/recurrence';
import {
  addonsOf, ageGender, dueOf, emailOf, isCancelled, isGoing, isPartner, money, nameOf, paidHow, paidWith, people, peopleIn,
  phoneOf, standing, travellers, type Booking,
} from './booking';

/** The lists an admin can take away from a trip. Every one covers the date on screen. */
export interface Source { trip: any; bookings: Booking[]; date: string }

/** Nothing to put in the file. Shown as it is. */
export class NothingToExport extends Error {}
const some = <T,>(list: T[], why: string) => { if (!list.length) throw new NothingToExport(why); return list; };

const live = (s: Source) => s.bookings.filter((b) => !isCancelled(b));
/** Everyone who travels, a partner's people included: the lists label them. */
const travelling = (s: Source) => s.bookings.filter((b) => isGoing(b) || (isPartner(b) && !isCancelled(b)));
const sum = (list: Booking[], of: (b: Booking) => number) => list.reduce((total, b) => total + of(b), 0);
const shortId = (b: Booking) => String(b.id).slice(0, 8).toUpperCase();
const waited = (b: Booking) => Math.floor((Date.now() - new Date(b.created_at).getTime()) / 86_400_000);
const day = (value: string) => new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const everyone = (b: Booking) => travellers(b).map((p) => p.name + (ageGender(p) ? ` (${ageGender(p)})` : ''));
const extras = (b: Booking) => addonsOf(b).map((a) => `${a.name || 'Add-on'}${a.selected_passenger_names?.length ? ` (${a.selected_passenger_names.join(', ')})` : ''}`);
const addonMoney = (b: Booking) => sum(addonsOf(b), (a) => Number(a.addon_total) || 0);

function when({ trip, date }: Source) {
  if (/^\d{4}/.test(date)) return formatDeparture(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (trip.is_recurring) return date === 'none' ? 'No date chosen' : `${scheduleLabel(trip, true)} (all dates)`;
  return [trip.start_date, trip.end_date].filter(Boolean).map((d: string) => formatDeparture(d.slice(0, 10))).join(' to ') || 'No date';
}
const fileName = ({ trip, date }: Source, what: string, ending: string) =>
  `${[trip.title, what, /^\d{4}/.test(date) ? date : ''].filter(Boolean).join(' ').replace(/[^a-z0-9]+/gi, '-')}.${ending}`;

/* ── Spreadsheets ── */
/** A name typed as "=..." must not run as a formula in Excel. */
const cell = (value: unknown) => `"${String(value ?? '').replace(/^[=@]/, "'$&").replace(/"/g, '""')}"`;
function csv(source: Source, what: string, headers: string[], rows: unknown[][]) {
  // The mark in front makes Excel read names and ₹ correctly.
  const text = '\uFEFF' + [headers, ...rows].map((row) => row.map(cell).join(',')).join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8;' }));
  link.download = fileName(source, what, 'csv');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function everyTraveller(s: Source) {
  const rows = some(travelling(s), 'Nobody is travelling yet.').flatMap((b) => travellers(b).map((p, i) => [
    p.name, p.age, p.gender, p.phone, i ? '' : b.emergency_contact_name || '', i ? '' : b.emergency_contact_phone || '',
    b.pickup_point || s.trip.pickup_location || '', b.departure_date || '', standing(b).text, shortId(b),
  ]));
  csv(s, 'Travellers', ['#', 'Name', 'Age', 'Gender', 'Phone', 'Emergency name', 'Emergency phone', 'Pickup', 'Date', 'Status', 'Booking'], rows.map((r, i) => [i + 1, ...r]));
}

export function paidCustomers(s: Source) {
  const list = some(live(s).filter((b) => money(b, s.trip).paid > 0), 'Nobody has paid yet.');
  csv(s, 'Paid customers', ['Name', 'Phone', 'Email', 'Paid (₹)', 'Full price (₹)', 'Paid with', 'Type', 'Booked on', 'Booking'],
    list.map((b) => [nameOf(b), phoneOf(b), emailOf(b), Math.round(money(b, s.trip).paid), Math.round(money(b, s.trip).owed), paidWith(b), paidHow(b), day(b.created_at), shortId(b)]));
}

export function seatLocked(s: Source) {
  const list = some(s.bookings.filter((b) => b.booking_status === 'seat_locked' && !isPartner(b)), 'No seat is locked.');
  csv(s, 'Seat locked', ['Name', 'Phone', 'Email', 'Full price (₹)', 'Paid (₹)', 'To collect (₹)', 'Booked on', 'Booking'],
    list.map((b) => [nameOf(b), phoneOf(b), emailOf(b), Math.round(money(b, s.trip).owed), Math.round(money(b, s.trip).paid), Math.round(dueOf(b, s.trip)), day(b.created_at), shortId(b)]));
}

export function moneySummary(s: Source) {
  some(s.bookings, 'There are no bookings yet.');
  const ours = live(s).filter((b) => !isPartner(b));
  const received = sum(ours, (b) => money(b, s.trip).paid);
  const due = sum(ours, (b) => dueOf(b, s.trip));
  csv(s, 'Money', ['What', 'Value'], [
    ['Received (₹)', Math.round(received)],
    ['Still to collect (₹)', Math.round(due)],
    ['Total expected (₹)', Math.round(received + due)],
    ['Kept from cancelled bookings (₹)', Math.round(sum(s.bookings.filter((b) => isCancelled(b) && !isPartner(b)), (b) => money(b, s.trip).paid))],
    ['People going', people(s.bookings.filter(isGoing))],
    ['Bookings', ours.length],
    ['Seat locked', ours.filter((b) => b.booking_status === 'seat_locked').length],
    ['With a partner', s.bookings.filter((b) => isPartner(b) && !isCancelled(b)).length],
    ['Cancelled or rejected', s.bookings.filter(isCancelled).length],
  ]);
}

/* ── Columns the admin picks, also used for "Everything" ── */
export const COLUMNS = [
  ['name', 'Name', (b: Booking) => nameOf(b)],
  ['phone', 'Phone', (b: Booking) => phoneOf(b)],
  ['email', 'Email', (b: Booking) => emailOf(b)],
  ['age', 'Age', (b: Booking) => String(b.primary_passenger_age ?? '')],
  ['gender', 'Gender', (b: Booking) => travellers(b)[0].gender],
  ['passengers', 'All travellers', (b: Booking) => everyone(b).join('\n')],
  ['pax', 'How many', (b: Booking) => String(peopleIn(b))],
  ['status', 'Status', (b: Booking) => standing(b).text],
  ['date', 'Date', (b: Booking) => b.departure_date || ''],
  ['pickup', 'Pickup', (b: Booking) => b.pickup_point || ''],
  ['addons', 'Add-ons', (b: Booking) => extras(b).join('\n')],
  ['addonsTotal', 'Add-ons (Rs)', (b: Booking) => String(Math.round(addonMoney(b)))],
  ['total', 'Full price (Rs)', (b: Booking, trip: any) => String(Math.round(money(b, trip).owed))],
  ['paid', 'Paid (Rs)', (b: Booking, trip: any) => String(Math.round(money(b, trip).paid))],
  ['remaining', 'To collect (Rs)', (b: Booking, trip: any) => String(Math.round(dueOf(b, trip)))],
  ['paidWith', 'Paid with', (b: Booking) => paidWith(b)],
  ['paidHow', 'Payment type', (b: Booking) => paidHow(b)],
  ['coupon', 'Coupon', (b: Booking) => b.coupon_code || ''],
  ['bookedOn', 'Booked on', (b: Booking) => day(b.created_at)],
] as const;
export type ColumnKey = (typeof COLUMNS)[number][0];
export type Who = 'all' | 'confirmed' | 'seat_locked' | 'pending' | 'addons';
export const WHO: [Who, string][] = [['all', 'Everyone'], ['confirmed', 'Confirmed'], ['seat_locked', 'Seat locked'], ['pending', 'Waiting'], ['addons', 'With add-ons']];

export function everything(s: Source) {
  csv(s, 'All bookings', ['#', ...COLUMNS.map((c) => c[1])],
    some(s.bookings, 'There are no bookings yet.').map((b, i) => [i + 1, ...COLUMNS.map((c) => c[2](b, s.trip).replace(/\n/g, ' | '))]));
}

export async function chosenColumns(s: Source, keys: ColumnKey[], who: Who, kind: 'csv' | 'pdf') {
  const list = some(live(s).filter((b) => who === 'all' || (who === 'addons' ? addonsOf(b).length > 0 : b.booking_status === who)), 'No booking matches that choice.');
  const columns = COLUMNS.filter((c) => keys.includes(c[0]));
  if (kind === 'csv') {
    csv(s, 'My list', ['#', ...columns.map((c) => c[1])], list.map((b, i) => [i + 1, ...columns.map((c) => c[2](b, s.trip).replace(/\n/g, ' | '))]));
    return;
  }
  const totals: [ColumnKey, string, (b: Booking) => number][] = [
    ['total', 'Full price', (b) => money(b, s.trip).owed], ['paid', 'Paid', (b) => money(b, s.trip).paid], ['remaining', 'To collect', (b) => dueOf(b, s.trip)],
  ];
  await pdf(s, {
    title: WHO.find((w) => w[0] === who)![1],
    line: [`${list.length} bookings`, ...totals.filter((t) => keys.includes(t[0])).map((t) => `${t[1]} ${rs(sum(list, t[2]))}`)].join('  •  '),
    file: 'My list',
    upright: columns.length <= 6,
    size: columns.length > 8 ? 7 : 8,
    head: ['#', ...columns.map((c) => c[1])],
    body: list.map((b, i) => [String(i + 1), ...columns.map((c) => c[2](b, s.trip) || '-')]),
    note: totals.some((t) => keys.includes(t[0])) ? 'Confidential: has payment details.' : 'No payment details.',
  });
}

/* ── PDF. Loaded only when asked for. Its built-in font has no ₹, so amounts say Rs. ── */
const rs = (value: number) => `Rs ${Math.round(value).toLocaleString('en-IN')}`;
interface Sheet {
  title: string; line: string; file: string; note: string; head: string[]; body: string[][]; total?: string[];
  widths?: number[]; right?: number[]; size?: number; upright?: boolean;
}
async function pdf(source: Source, sheet: Sheet) {
  const [{ jsPDF }, table] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc: JsPdfType = new jsPDF({ orientation: sheet.upright ? 'portrait' : 'landscape', unit: 'mm', format: 'a4' });
  const [width, height, edge] = sheet.upright ? [210, 297, 12] : [297, 210, 14];
  const { trip } = source;

  doc.setTextColor(27, 22, 48);
  doc.setFont('helvetica', 'bold').setFontSize(17).text(doc.splitTextToSize(`${trip.title || 'Trip'}: ${sheet.title}`, width - edge * 2)[0], edge, 15);
  doc.setFont('helvetica', 'normal').setFontSize(10).text(`${when(source)}  •  ${trip.destination || ''}`, edge, 22);
  doc.text(sheet.line, edge, 28);
  doc.setDrawColor(27, 22, 48).setLineWidth(0.6).line(edge, 32, width - edge, 32);

  const last = sheet.body.length;
  (table.default as any)(doc, {
    head: [sheet.head],
    body: sheet.total ? [...sheet.body, sheet.total] : sheet.body,
    startY: 35,
    margin: { left: edge, right: edge, bottom: 16 },
    theme: 'plain',
    styles: { fontSize: sheet.size || 9, cellPadding: { top: 2.4, bottom: 2.4, left: 1.5, right: 1.5 }, textColor: [27, 22, 48], lineColor: [214, 212, 224], lineWidth: { bottom: 0.2 }, overflow: 'linebreak', valign: 'top' },
    headStyles: { fontStyle: 'bold', textColor: [99, 104, 119] },
    columnStyles: Object.fromEntries(sheet.head.map((_, i) => [i, { ...(sheet.widths && { cellWidth: sheet.widths[i] }), ...(sheet.right?.includes(i) && { halign: 'right' }) }])),
    didParseCell: (data: any) => {
      if (sheet.right?.includes(data.column.index)) data.cell.styles.halign = 'right';
      if (sheet.total && data.section === 'body' && data.row.index === last) data.cell.styles.fontStyle = 'bold';
    },
  });

  const pages = doc.getNumberOfPages();
  const made = new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  doc.setFontSize(8).setTextColor(99, 104, 119);
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.text(`Ghumakkars. ${sheet.note}`, edge, height - 8);
    doc.text(`${made}, page ${page} of ${pages}`, width - edge, height - 8, { align: 'right' });
  }
  doc.save(fileName(source, sheet.file, 'pdf'));
}

/** For the trip leader: who is coming, and not a word about money. */
export async function travelList(s: Source) {
  const list = some(travelling(s), 'Nobody is travelling yet.');
  await pdf(s, {
    title: 'Travel list', line: `${people(list)} travellers, ${list.length} bookings`, file: 'Travel list', note: 'No payment details, safe to print.', size: 9.5,
    head: ['#', 'Lead traveller', 'Phone', 'Pickup', 'All travellers', 'Emergency contact', 'Add-ons', 'Status'],
    widths: [9, 40, 30, 32, 62, 42, 30, 24],
    body: list.map((b, i) => [String(i + 1), nameOf(b), phoneOf(b) || '-', b.pickup_point || '-', everyone(b).join('\n'),
      [b.emergency_contact_name, b.emergency_contact_phone].filter(Boolean).join('\n') || '-', extras(b).join('\n') || '-', isPartner(b) ? 'Partner' : standing(b).text]),
  });
}

/** For follow-up calls: who still owes, the most first. */
export async function toCollect(s: Source) {
  const list = some(s.bookings.filter((b) => dueOf(b, s.trip) > 0).sort((a, b) => dueOf(b, s.trip) - dueOf(a, s.trip)), 'Nothing to collect. Everyone has paid.');
  const due = sum(list, (b) => dueOf(b, s.trip));
  await pdf(s, {
    title: 'Payments to collect', line: `${list.length} bookings, ${rs(due)} to collect`, file: 'To collect', note: 'Confidential: has payment details.', size: 9.5,
    head: ['#', 'Name', 'Phone', 'People', 'Full price', 'Paid', 'To collect', 'Status', 'Booked'],
    widths: [10, 56, 36, 18, 30, 30, 32, 30, 27], right: [3, 4, 5, 6],
    body: list.map((b, i) => [String(i + 1), nameOf(b), phoneOf(b) || '-', String(peopleIn(b)), rs(money(b, s.trip).owed), rs(money(b, s.trip).paid), rs(dueOf(b, s.trip)), standing(b).text, waited(b) ? `${waited(b)} days ago` : 'Today']),
    total: ['', 'Total', '', String(people(list)), rs(sum(list, (b) => money(b, s.trip).owed)), rs(sum(list, (b) => money(b, s.trip).paid)), rs(due), '', ''],
  });
}

export async function fullReport(s: Source) {
  const list = some(live(s), 'There are no bookings yet.');
  const received = sum(list, (b) => money(b, s.trip).paid);
  const due = sum(list, (b) => dueOf(b, s.trip));
  await pdf(s, {
    title: 'Full report', line: `${list.length} bookings  •  ${rs(received)} received  •  ${rs(due)} to collect`, file: 'Full report', note: 'Confidential: has payment details.', size: 8,
    head: ['#', 'Name', 'Phone', 'All travellers', 'Full price', 'Paid', 'To collect', 'Status', 'Pickup', 'Booked'],
    widths: [8, 38, 28, 62, 24, 24, 24, 24, 22, 15], right: [4, 5, 6],
    body: list.map((b, i) => [String(i + 1), nameOf(b), phoneOf(b) || '-', everyone(b).join('\n'), rs(money(b, s.trip).owed), rs(money(b, s.trip).paid), rs(dueOf(b, s.trip)), standing(b).text, b.pickup_point || '-',
      new Date(b.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })]),
    total: ['', 'Total', '', `${people(list)} people`, rs(sum(list, (b) => money(b, s.trip).owed)), rs(received), rs(due), '', '', ''],
  });
}

/** Opens the print window over the page itself, so a pop-up blocker can't stop it. */
export function printList(s: Source) {
  const list = some(live(s), 'There are no bookings yet.');
  const safe = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const rows = list.map((b, i) => `<tr><td>${i + 1}</td><td>${safe(nameOf(b))}</td><td>${safe(phoneOf(b))}</td><td>${everyone(b).map(safe).join('<br>')}</td><td>${safe(b.pickup_point)}</td><td>${safe(standing(b).text)}</td><td>${safe([paidWith(b), paidHow(b)].filter(Boolean).join(', '))}</td></tr>`).join('');
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  frame.onload = () => {
    const view = frame.contentWindow!;
    view.onafterprint = () => setTimeout(() => frame.remove(), 100);
    view.focus();
    view.print();
  };
  frame.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safe(s.trip.title)}</title><style>
body{font:12px/1.45 'Segoe UI',system-ui,sans-serif;color:#1b1630;margin:0}h1{font-size:20px;margin:0}p{margin:2px 0 12px;color:#555}
table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:7px 8px 7px 0;border-bottom:1px solid #d6d4e0}th{border-bottom:2px solid #1b1630}tr{break-inside:avoid}@page{margin:12mm}
</style></head><body><h1>${safe(s.trip.title)}</h1><p>${safe(when(s))}. ${people(list)} people, ${list.length} bookings.</p>
<table><thead><tr><th>#</th><th>Name</th><th>Phone</th><th>All travellers</th><th>Pickup</th><th>Status</th><th>Payment</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  document.body.append(frame);
}
