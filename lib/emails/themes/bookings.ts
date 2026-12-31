import { BRAND } from '@/lib/email-templates';
import { kit, photoUrl, type Theme } from '../parts';
import type { DayPart, MailContent } from '../types';

type Themes = Record<string, Theme>;
type Kit = ReturnType<typeof kit>;

const photo = (c: MailContent, w: number, h: number, more = '') => {
  const src = photoUrl(c.trip?.photo, w * 2, h * 2);
  return src ? `<img src="${src.replace(/"/g, '%22')}" width="${w}" height="${h}" alt="" style="display:block;border:0;width:100%;height:auto;${more}">` : '';
};
/** One page of a wall calendar. */
const day = (d: DayPart, top: string, colour: string, ink = '#1b1036') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border-radius:14px;overflow:hidden;background:#ffffff;">
  <tr><td align="center" style="padding:8px 6px;background:${colour};font-size:14px;font-weight:700;color:#ffffff;">${top}</td></tr>
  <tr><td align="center" style="padding:12px 6px 14px;"><p class="giant-day" style="margin:0;font-size:52px;line-height:1;font-weight:800;letter-spacing:-2px;color:${ink};">${d.day}</p><p style="margin:5px 0 0;font-size:15px;line-height:1.4;font-weight:600;color:${ink};">${d.month} ${d.year}</p><p style="margin:0;font-size:14px;line-height:1.4;color:#625b74;">${d.weekday}</p></td></tr></table>`;
/** Dots on a line, one under the other. */
const line = (k: Kit, steps: { head: string; text?: string; state: 'done' | 'now' | 'next' }[], on: string) => k.table(steps.map((s, i) => `<tr>
  <td width="40" valign="top" align="center" style="width:40px;padding:2px 0 0;"><div style="width:22px;height:22px;line-height:22px;border-radius:12px;font-size:13px;font-weight:700;color:#ffffff;text-align:center;${s.state === 'done' ? `background:${on};` : s.state === 'now' ? 'background:#ffcf3f;' : `background:${k.L.rule};`}">${s.state === 'done' ? '&#10003;' : '&nbsp;'}</div>${i < steps.length - 1 ? `<div style="width:3px;height:34px;margin:4px auto 2px;font-size:0;background:${s.state === 'done' ? on : k.L.rule};">&nbsp;</div>` : ''}</td>
  <td valign="top" style="padding:1px 0 0 12px;"><p style="margin:0;font-size:16px;line-height:1.45;font-weight:${s.state === 'next' ? 500 : 700};color:${s.state === 'next' ? k.L.soft : k.L.ink};">${k.esc(s.head)}</p>${s.text ? k.small(s.text) : ''}</td></tr>`).join(''));

/* ---------- Pending: we are checking the payment ---------- */

export const bookingReceived: Themes = {
  trail: { name: 'Half way up', about: 'A path up the hill, you are in the middle', draw(c) {
    const k = kit(c, { page: '#e3dafa' });
    const names = ['Booked', 'Payment check', 'Confirmed'].map((l, i) => `<td width="${i === 1 ? 40 : 30}%" align="${['left', 'center', 'right'][i]}" style="font-size:14px;line-height:1.4;font-weight:${i === 1 ? 800 : 500};color:${i === 1 ? '#1b1036' : '#6a637c'};">${l}</td>`).join('');
    return k.done(k.band('#efe9fd', k.pair(k.logo(), k.label('#5320ad')), '24px 36px 14px'), k.pic('trailHalf', 150), k.row(k.table(`<tr>${names}</tr>`), '10px 50px 26px'), k.title(), k.intro(), k.facts('panel'), k.cta(), k.outro(), k.foot());
  } },
  chai: { name: 'Chai break', about: 'Terracotta, two glasses of chai while you wait', draw(c) {
    const k = kit(c, { page: '#f6dfcf', card: '#fffaf5', ink: '#42200f', text: '#65493b', soft: '#7c5e4f', rule: '#f0dccd', btn: '#b34a2c', link: '#a8421f', center: true, corner: 22 });
    return k.done(k.band('#c65a3a', k.logo(true, 170), '28px 24px 8px'), k.pic('chai', 170), k.gap(26), k.title('Have a chai, we are on it', 29), k.intro(), k.cta({ radius: 99 }), k.facts('slip'), k.outro(), k.foot());
  } },
  hourglass: { name: 'Hourglass', about: 'Sand running down in quiet beige', draw(c) {
    const k = kit(c, { page: '#efe3d0', bare: true, side: 24, tint: '#fbf5ea', rule: '#dcc9a8', ink: '#3d2912', text: '#5f4c34', soft: '#745f43', btn: '#6b4423', link: '#7a4a1c', center: true });
    return k.done(k.row(k.logo(false, 160)), k.gap(12), k.pic('hourglass', 165), k.gap(12), k.title('Just a little while', 32), k.intro(), k.facts('tiles'), k.cta(), k.outro(), k.foot());
  } },
  status_list: { name: 'Live status', about: 'White and clear, three steps in a list', draw(c) {
    const k = kit(c, { page: '#f4f4f7', corner: 10, rule: '#e3e1ea' });
    return k.done(k.gap(8, '#ffcf3f'), k.gap(24), k.row(k.pair(k.logo(false, 150), k.chip('#fff3c4', '#6b4a00'))), k.gap(28), k.title(undefined, 30), k.intro(),
      k.row(line(k, [{ head: 'Booking received', text: c.trip?.title, state: 'done' }, { head: 'Checking your payment', text: 'Usually within a few hours', state: 'now' }, { head: 'Confirmation email', state: 'next' }], '#157f46'), '10px 36px 26px'), k.facts('grid', [...k.tripRows().slice(1), ...(c.rows || [])]), k.cta({ full: true }), k.outro(), k.foot('left'));
  } },
  booking_slip: { name: 'Stamped slip', about: 'A paper slip stamped "under review"', draw(c) {
    const k = kit(c, { page: '#cfc3ee', width: 460, side: 30, bare: true, rule: '#cfc8de' });
    return k.done(`<tr><td style="background:#ffffff;">${k.table([k.gap(28), k.row(k.pair(k.logo(false, 140), k.label('#6a637c', 'Booking slip'))), k.gap(18), k.facts('slip'), k.row(k.image('stampReview', 260, 70, 'margin:0 auto;'), '0 30px 16px'), k.title(undefined, 24), k.intro(), k.cta({ full: true }), k.outro(), k.foot('line')].join(''))}</td></tr>`, k.pic('teeth', 16).replace('<tr>', '<tr style="background:#ffffff;">'));
  } },
};

/* ---------- Confirmed ---------- */

export const bookingConfirmed: Themes = {
  boarding_pass: { name: 'Boarding pass', about: 'A purple pass with a tear-off stub', draw(c) {
    const k = kit(c, { page: '#ece6fa', bare: true, side: 20, width: 620 });
    const t = c.trip;
    const f = (a: string, b?: string) => (b ? `<p style="margin:0;font-size:13px;line-height:1.4;color:#6a637c;">${a}</p><p style="margin:1px 0 14px;font-size:16px;line-height:1.35;font-weight:700;color:#1b1036;">${k.esc(b)}</p>` : '');
    const rows = c.rows || [];
    return k.done(k.row(k.pair(k.logo(), k.label('#157f46'))), k.gap(28), k.title(undefined, 40), k.intro(),
      k.row(k.table(`<tr><td colspan="2" bgcolor="#5b30c4" style="${k.fill('#5b30c4')}padding:16px 22px;"><p style="margin:0;font-size:14px;line-height:1.4;color:#ffffff;">${k.esc(t?.place)}</p><p class="title" style="margin:2px 0 0;font-size:25px;line-height:1.25;font-weight:800;letter-spacing:-.4px;color:#ffffff;">${k.esc(t?.title)}</p></td></tr>
        <tr><td class="stack" valign="top" style="padding:20px 22px 6px;">${k.table(`<tr><td valign="top" width="50%">${f('Starts', t?.from)}</td><td valign="top">${f('Ends', t?.to)}</td></tr>`)}${f('Pickup', t?.pickup)}</td>
        <td class="stack" valign="top" width="180" style="padding:20px 22px 6px;border-left:3px dashed #cbbdf0;">${rows.map((r) => f(r.label, r.value)).join('')}</td></tr>`, 'border-collapse:separate;border-radius:18px;overflow:hidden;background:#ffffff;'), '10px 20px 24px'),
      k.cta(), k.link(), k.outro(), k.foot('left'));
  } },
  trip_photo: { name: 'Trip photo', about: 'The real photo of the trip across the top', draw(c) {
    const k = kit(c, { page: '#f0eef4', corner: 20 });
    const src = photo(c, 600, 340);
    return k.done(src ? `<tr><td style="font-size:0;line-height:0;background:#5b30c4;">${src}</td></tr>` : k.pic('summit', 190), k.band('#1b1036', k.pair(k.logo(true, 150), k.label('#ffffff')), '18px 36px'), k.gap(30), k.title(undefined, 36), k.intro(), k.facts('lines'), k.cta(), k.link(), k.outro(), k.foot());
  } },
  summit: { name: 'Summit', about: 'Flag on the green peak, big and cheerful', draw(c) {
    const k = kit(c, { page: '#d9eff9', ink: '#143c2c', text: '#3f5c50', soft: '#547064', rule: '#d8e8e0', tint: '#eef7f2', btn: '#1f7a4f', link: '#1f7a4f', center: true });
    return k.done(k.band('#bfe3f5', k.logo(false, 180), '28px 24px 4px'), k.pic('summit', 190), k.gap(12), k.title('You made it. Seat confirmed!', 31), k.intro(), k.facts('tiles'), k.cta({ radius: 99 }), k.link(), k.outro(), k.foot());
  } },
  night_bus: { name: 'Night bus', about: 'Our bus on the highway after dark', draw(c) {
    const k = kit(c, { page: '#0d1126', card: '#141a38', ink: '#ffffff', text: '#d6dbf2', soft: '#adb5d8', rule: '#303a69', tint: '#1e2650', link: '#ffcf3f', btn: '#ffcf3f', btnText: '#1b1036' });
    return k.done(k.gap(28), k.row(k.pair(k.logo(true, 150), k.label('#8fe0b2'))), k.gap(30), k.title('Your seat is on this bus', 34), k.pic('busNight', 180), k.gap(24), k.intro(), k.facts('panel'), k.cta(), k.link('#8fe0b2'), k.outro(), k.foot('left'));
  } },
  save_the_date: { name: 'Save the date', about: 'Green, with two big calendar pages', draw(c) {
    const k = kit(c, { page: '#e2f1e7', link: '#157f46', btn: '#157f46', rule: '#d9e9df', ink: '#12331f', text: '#41584a', soft: '#566c5e' });
    const { first, last } = c.trip || {};
    return k.done(k.band('#157f46', k.pair(k.logo(true, 150), k.label('#ffffff')) + k.h1(c.trip?.first ? 'Block your calendar' : c.title, 38, '#ffffff', 'padding:30px 0 20px;')
      + (first ? k.table(`<tr><td width="${last ? '47%' : '100%'}">${day(first, last ? 'Starts' : 'Trip day', '#0c5a30')}</td>${last ? `<td align="center" style="font-size:22px;color:#ffffff;">&rarr;</td><td width="47%">${day(last, 'Ends', '#0c5a30')}</td>` : ''}</tr>`) : ''), '28px 36px 34px'),
      k.gap(26), k.intro(), k.facts('lines', [...k.tripRows().filter((r) => r.label !== 'Dates'), ...(c.rows || [])]), k.cta(), k.link(), k.outro(), k.foot());
  } },
};

/* ---------- Seat locked: held, the rest is still to pay ---------- */

export const seatLocked: Themes = {
  seat_map: { name: 'Seat map', about: 'The bus from above, your seat is locked', draw(c) {
    const k = kit(c, { page: '#f3e3c8', rule: '#efdfc4', tint: '#fdf7ec', text: '#5b4c38', soft: '#72614a' });
    return k.done(k.band('#fdf3e3', k.pair(k.logo(), k.label('#8f3b04')), '26px 36px 16px'), k.pic('seats', 160), k.gap(26), k.title('This seat is yours, for now', 28), k.intro(), k.amount({ bg: '#fff0d6' }), k.cta(), k.facts('panel'), k.link(), k.outro(), k.foot());
  } },
  part_paid: { name: 'Part paid', about: 'A bar shows what is paid and what is left', draw(c) {
    const k = kit(c, { page: '#ffffff', bare: true, width: 580, side: 20, rule: '#e4e0ec' });
    const done = c.paid && c.paid.total > 0 ? Math.min(96, Math.max(4, Math.round((c.paid.done / c.paid.total) * 100))) : 0;
    return k.done(k.row(k.pair(k.logo(false, 150), k.chip('#fff0d6', '#8f3b04'))), k.gap(40), k.amount({ size: 58 }),
      done ? k.row(k.table(`<tr><td width="${done}%" style="height:18px;line-height:18px;font-size:0;background:#157f46;border-radius:9px 0 0 9px;">&nbsp;</td><td style="height:18px;line-height:18px;font-size:0;background:#ffd79a;border-radius:0 9px 9px 0;">&nbsp;</td></tr>`, 'border-collapse:separate;') + k.table(`<tr><td style="padding-top:7px;font-size:14px;font-weight:600;color:#157f46;">Paid</td><td align="right" style="padding-top:7px;font-size:14px;font-weight:600;color:#8f3b04;">Left to pay</td></tr>`), '4px 20px 24px') : '',
      k.cta({ full: true, bg: '#b04a06' }), k.gap(12), k.title(undefined, 24), k.intro(), k.facts('grid'), k.link(), k.outro(), k.foot('left'));
  } },
  reserved: { name: 'Reserved table', about: 'Dark, with a "reserved" sign and a candle', draw(c) {
    const k = kit(c, { page: '#1c1727', card: '#2a2338', ink: '#fdf4e0', text: '#e2d9ea', soft: '#bfb3cc', rule: '#4b4160', tint: '#362d48', link: '#f0c86c', btn: '#f0c86c', btnText: '#2a2338', center: true });
    return k.done(k.gap(28), k.row(k.logo(true, 160)), k.gap(6), k.pic('reserved', 160), k.gap(28), k.title('Held in your name', 30), k.intro(), k.amount({ size: 44, colour: '#f0c86c' }), k.cta(), k.facts('slip'), k.link('#9fe0b8'), k.outro(), k.foot());
  } },
  luggage_tag: { name: 'Luggage tag', about: 'A brown paper tag with your trip on it', draw(c) {
    const k = kit(c, { page: '#ece4f7', width: 460, side: 28, bare: true, rule: '#b98748', ink: '#3b230b', text: '#4c3417', soft: '#54390f', link: '#4a22a0', btn: '#5320ad' });
    return k.done(k.row(k.logo(false, 160, true), '0 28px 18px', 'text-align:center;'), k.pic('tagTop', 55), `<tr><td style="${k.fill('#dba968')}border-radius:0 0 18px 18px;">${k.table([k.gap(14), k.title(undefined, 26), k.intro(), k.facts('lines'), k.amount({ bg: '#f6dfb9' }), k.cta({ full: true }), k.gap(6)].join(''))}</td></tr>`, k.gap(20), kit(c, { width: 460, side: 28, link: '#157f46' }).link(), kit(c, { width: 460, side: 28 }).outro(), kit(c, { width: 460, side: 28, rule: '#d3c6ea' }).foot('left'));
  } },
  climber: { name: 'On the rope', about: 'A climber holding on, blue and grey', draw(c) {
    const k = kit(c, { page: '#b9d3e6', ink: '#1d2e45', text: '#43546a', soft: '#58697f', rule: '#dbe5ee', btn: '#d2542c', link: '#2b6596', tint: '#eff5fa', corner: 0 });
    return k.done(k.band('#d5e9f7', k.pair(k.logo(), k.label('#8f3b04')), '26px 36px 6px'), k.pic('climber', 180), k.band('#1d2e45', k.h1('Hold on, one more pull', 27, '#ffffff'), '20px 36px'), k.gap(24), k.intro(), k.facts('stacked'), k.amount({ size: 38, colour: '#b9431d' }), k.cta(), k.link(), k.outro(), k.foot());
  } },
};

/* ---------- Payment reminder ---------- */

export const paymentReminder: Themes = {
  receipt: { name: 'Receipt', about: 'Paper slip, the amount in the middle', draw(c) {
    const k = kit(c, { page: '#e9e6f1', width: 440, side: 30, bare: true, center: true, rule: '#cfc8de' });
    return k.done(`<tr><td style="background:#ffffff;">${k.table([k.gap(32), k.row(k.logo(false, 170)), k.gap(18), k.amount({ size: 46 }), k.facts('slip'), k.title(undefined, 22), k.intro(), k.cta({ full: true }), k.outro(), k.foot()].join(''))}</td></tr>`, k.pic('teeth', 16));
  } },
  due_date: { name: 'Due date', about: 'A red calendar page with the last day', draw(c) {
    const k = kit(c, { page: '#f6efe9', width: 480, side: 26, bare: true, center: true, rule: '#e5d6ca', btn: '#c4342f', link: '#a82b26', text: '#574640', soft: '#705c54' });
    const d = c.due;
    return k.done(k.row(k.logo(false, 160)), k.gap(18),
      d ? k.row(`${k.table(k.pic('rings', 30))}${k.table(`<tr><td align="center" style="padding:0 10px 12px;background:#c4342f;font-size:17px;font-weight:700;color:#ffffff;">${d.month} ${d.year}</td></tr><tr><td align="center" style="padding:16px 10px 20px;background:#ffffff;"><p class="giant" style="margin:0;font-size:104px;line-height:1;font-weight:800;letter-spacing:-5px;color:#1b1036;">${d.day}</p><p style="margin:4px 0 0;font-size:17px;color:#574640;">${d.weekday}</p></td></tr>`)}`, '0 50px 26px') : '',
      k.title(d ? 'Please pay by this day' : c.title, 27), k.intro(), k.amount({ size: 36 }), k.cta({ full: true }), k.facts('lines'), k.outro(), k.foot());
  } },
  alarm: { name: 'Alarm clock', about: 'Bright yellow, a ringing clock', draw(c) {
    const k = kit(c, { page: '#ffe38f', btn: '#1b1036', link: '#1b1036', rule: '#f1dfa6', tint: '#fff8e0', text: '#554a2b', soft: '#6d6038' });
    return k.done(k.band('#ffd75e', k.logo(false, 160) + k.h1('Ring ring, payment time', 34, '#1b1036', 'padding-top:20px;'), '28px 36px 10px'), k.pic('clock', 165), k.gap(26), k.intro(), k.amount({ bg: '#fff3c4', size: 38 }), k.cta(), k.facts('lines'), k.outro(), k.foot('left'));
  } },
  bus_stop: { name: 'Bus stop', about: 'Green bus waiting, last seat to pay', draw(c) {
    const k = kit(c, { page: '#a9dccf', ink: '#0e3b34', text: '#3c5b55', soft: '#506f69', rule: '#d3e8e2', tint: '#eef8f5', btn: '#0f7a68', link: '#0f7a68', corner: 24 });
    return k.done(k.gap(28), k.row(k.pair(k.logo(), k.label('#0f6a5a'))), k.gap(24), k.title('The bus is waiting for you', 29), k.intro(), k.pic('busStop', 170), k.gap(24), k.amount({ size: 40 }), k.cta(), k.facts('tiles'), k.outro(), k.foot());
  } },
  short_note: { name: 'Short note', about: 'A friendly letter, no pictures', draw(c) {
    const k = kit(c, { page: '#ffffff', bare: true, width: 540, side: 16 });
    return k.done(k.row(k.logo(false, 130)), k.gap(36), k.intro(), k.amount({ size: 30 }), k.cta(), k.facts('plain'), k.outro(), k.row(k.p(`Thank you,<br><strong style="color:#1b1036;">Team ${BRAND.name}</strong>`), '14px 16px 6px'), k.foot('left'));
  } },
};

/* ---------- Trip reminder ---------- */

export const tripReminder: Themes = {
  sunrise_road: { name: 'Road at sunrise', about: 'An empty road into pink mountains', draw(c) {
    const k = kit(c, { page: '#3c2b52', card: '#fff8f3', ink: '#3c2b52', text: '#5e4e6e', soft: '#75648a', rule: '#f0dcd2', btn: '#c2456f', link: '#a83560', center: true });
    return k.done(k.band('#ffc3a1', k.logo(false, 180), '30px 24px 4px'), k.pic('road', 190), k.gap(26), k.title('The road is calling', 34), k.intro(), k.facts('lines'), k.cta({ radius: 99 }), k.link(), k.outro(), k.foot());
  } },
  countdown: { name: 'Countdown', about: 'The number of days left, very big', draw(c) {
    const k = kit(c, { page: '#fff8dd', bare: true, side: 24, rule: '#ecdca0', tint: '#ffffff', text: '#51472a', soft: '#6b6039' });
    const n = c.daysLeft;
    return k.done(k.row(k.logo(false, 160)), k.gap(26), k.band('#ffcf3f', n && n > 1 ? `<p class="giant" style="margin:0;font-size:120px;line-height:.95;font-weight:800;letter-spacing:-6px;color:#1b1036;">${n}</p><p style="margin:6px 0 0;font-size:22px;line-height:1.3;font-weight:700;color:#1b1036;">days to go</p>` : k.h1(n === 1 ? 'Tomorrow!' : n === 0 ? 'Today!' : c.title, 54), '30px 28px 28px'), k.gap(26), k.title(c.trip?.title, 28), k.intro(), k.facts('tiles', [...k.tripRows().slice(1), ...(c.rows || [])]), k.cta(), k.link(), k.outro(), k.foot('left'));
  } },
  route_map: { name: 'Route map', about: 'From your pickup to the mountains on a map', draw(c) {
    const k = kit(c, { page: '#cfdcb6', card: '#fdfdf6', ink: '#2c3a1c', text: '#4f5b40', soft: '#5f6b4f', rule: '#dfe5cd', btn: '#c93c2f', link: '#a93226' });
    const t = c.trip;
    return k.done(k.gap(26), k.row(k.pair(k.logo(), k.label('#4c6a2c'))), k.gap(22), k.pic('route', 165), k.gap(24), k.title(undefined, 28), k.intro(),
      k.row(line(k, [{ head: t?.pickup || 'Your pickup point', text: t?.from ? `Start: ${t.from}` : undefined, state: 'done' as const }, { head: t?.place || t?.title || '', text: t?.place ? t.title : undefined, state: 'done' as const }, ...(t?.to ? [{ head: 'Back home', text: t.to, state: 'done' as const }] : [])], '#5b30c4').replace(/&#10003;/g, '&nbsp;'), '8px 36px 24px'), k.facts('plain', c.rows || []), k.cta(), k.link(), k.outro(), k.foot());
  } },
  packing_list: { name: 'Packing list', about: 'Four things not to forget, with pictures', draw(c) {
    const k = kit(c, { page: '#e6e9f5', corner: 24, tint: '#f5f6fb', rule: '#e2e5f0' });
    const item = (name: 'iId' | 'iShirt' | 'iPower' | 'iBottle', text: string) => `<td width="25%" align="center" valign="top" style="padding:0 4px;">${k.image(name, 68, 68, 'margin:0 auto;')}<p style="margin:8px 0 0;font-size:14px;line-height:1.35;font-weight:600;color:#1b1036;">${text}</p></td>`;
    return k.done(k.gap(30), k.row(k.logo(false, 160)), k.gap(26), k.title('Time to pack', 36), k.intro(), k.row(k.table(`<tr>${item('iId', 'Photo ID and ticket')}${item('iShirt', 'Clothes for the weather')}${item('iPower', 'Power bank')}${item('iBottle', 'Water bottle')}</tr>`), '14px 28px 28px'), k.facts('panel'), k.cta({ full: true }), k.link(), k.outro(), k.foot());
  } },
  framed_photo: { name: 'Framed photo', about: 'The trip photo like a print on a purple wall', draw(c) {
    const k = kit(c, { page: '#5b30c4', card: '#5b30c4', bare: true, side: 24, ink: '#ffffff', text: '#ffffff', soft: '#e3d9ff', rule: '#8461d8', link: '#ffffff', btn: '#ffcf3f', btnText: '#1b1036', center: true });
    const src = photo(c, 480, 320);
    return k.done(k.row(k.logo(true, 170)), k.gap(26), k.row(k.table(`<tr><td style="padding:14px 14px 18px;background:#ffffff;">${src || k.table(k.pic('road', 160))}<p style="margin:14px 0 0;font-size:20px;line-height:1.3;font-weight:700;text-align:center;color:#1b1036;">${k.esc(c.trip?.title)}</p><p style="margin:2px 0 0;font-size:15px;line-height:1.4;text-align:center;color:#625b74;">${k.esc(c.trip?.dates)}</p></td></tr>`), '0 50px 28px'), k.title(undefined, 30), k.intro(), k.cta(), k.facts('lines', [...k.tripRows().filter((r) => r.label === 'Pickup' || r.label === 'Going to'), ...(c.rows || [])]), k.link('#ffffff'), k.outro(), k.foot());
  } },
};

/* ---------- Not confirmed ---------- */

export const bookingRejected: Themes = {
  other_path: { name: 'Another path', about: 'One path is closed, the other is open', draw(c) {
    const k = kit(c, { page: '#c4dbb8', ink: '#24401f', text: '#4a6044', soft: '#5b7055', rule: '#dbe8d4', tint: '#f2f8ee', btn: '#3f7d3a', link: '#34702f', center: true });
    return k.done(k.band('#dcebd2', k.logo(), '26px 24px 6px'), k.pic('fork', 170), k.gap(26), k.title('This one did not work out', 28), k.intro(), k.box({ bg: '#f2f8ee' }), k.cta(), k.facts('lines'), k.outro(), k.foot());
  } },
  road_closed: { name: 'Road closed', about: 'A striped barrier on a grey road', draw(c) {
    const k = kit(c, { page: '#d8d1c5', corner: 8, rule: '#e4ddd2', link: '#a83c18', btn: '#5a5560', ink: '#35303b', text: '#57515c', soft: '#6b6570' });
    return k.done(k.band('#e9e4dc', k.pair(k.logo(), k.label('#a83c18')), '26px 36px 0'), k.pic('roadClosed', 165), k.gap(28), k.title(undefined, 28), k.intro(), k.box({ bar: '#e0562e' }), k.facts('grid'), k.outro(), k.gap(8), k.cta(), k.foot('left'));
  } },
  rainy_day: { name: 'Rainy day', about: 'Grey clouds and a purple umbrella', draw(c) {
    const k = kit(c, { page: '#66798e', ink: '#263647', text: '#4a5b6c', soft: '#5c6d7e', rule: '#dbe3eb', tint: '#eef3f7', link: '#5320ad' });
    return k.done(k.band('#aebdcd', k.logo(false, 160) + k.h1('Sorry, not this time', 32, '#1f2d3c', 'padding-top:18px;'), '28px 36px 0'), k.pic('rain', 155), k.gap(28), k.intro(), k.box({ bg: '#eef3f7' }), k.facts('lines'), k.outro(), k.gap(8), k.cta(), k.foot());
  } },
  misty_hills: { name: 'Misty hills', about: 'Soft violet hills, very quiet', draw(c) {
    const k = kit(c, { page: '#f1eef7', bare: true, side: 24, width: 560, rule: '#dcd5ea', tint: '#ffffff', center: true });
    return k.done(k.row(k.logo(false, 160)), k.pic('mist', 103), `<tr><td style="background:#ffffff;border-radius:0 0 18px 18px;">${k.table([k.gap(18), k.title(undefined, 27), k.intro(), k.box({ bg: '#f7f4fd' }), k.facts('slip'), k.cta({ outline: true }), k.outro(), k.gap(12)].join(''))}</td></tr>`, k.foot());
  } },
  personal_letter: { name: 'Personal letter', about: 'Just words, signed by the team', draw(c) {
    const k = kit(c, { page: '#ffffff', bare: true, width: 540, side: 16 });
    return k.done(k.gap(6, '#b3283b'), k.gap(28), k.row(k.logo(false, 130)), k.gap(32), k.intro(), k.box({ bar: '#b3283b' }), k.facts('plain'), k.outro(), k.row(k.p(`With apologies,<br><strong style="color:#1b1036;">Team ${BRAND.name}</strong>`), '14px 16px 10px'), k.cta({ outline: true }), k.foot('left'));
  } },
};

/* ---------- Cancelled ---------- */

export const bookingCancelled: Themes = {
  packed_up: { name: 'Camp packed up', about: 'Cold campfire and a rolled mat at dusk', draw(c) {
    const k = kit(c, { page: '#b8a3bb', ink: '#3f2f45', text: '#5f5066', soft: '#74647b', rule: '#e6dbe6', tint: '#f7f2f7', btn: '#6d4f8f', link: '#6d4f8f', center: true });
    return k.done(k.band('#d9c7d6', k.logo(false, 170), '28px 24px 0'), k.pic('camp', 165), k.gap(20), k.title('This camp is packed up', 29), k.intro(), k.facts('panel'), k.box({ bg: '#f7f2f7' }), k.outro(), k.gap(8), k.cta(), k.foot());
  } },
  void_ticket: { name: 'Void ticket', about: 'A grey ticket with a red "cancelled" stamp', draw(c) {
    const k = kit(c, { page: '#e4e2e8', bare: true, side: 24, rule: '#cfccd6', link: '#5b5566', btn: '#3c3747' });
    return k.done(k.row(k.logo(false, 150)), k.gap(28), k.title(undefined, 31), k.intro(),
      k.row(k.table(`<tr><td style="padding:16px 22px;background:#8d889a;font-size:20px;line-height:1.3;font-weight:700;color:#ffffff;">${k.esc(c.trip?.title)}</td></tr><tr><td align="center" style="padding:16px 22px 4px;">${k.image('stampCancelled', 230, 75, 'margin:0 auto;')}</td></tr><tr><td style="padding:4px 22px 18px;">${k.list([...k.tripRows().slice(1), ...(c.rows || [])], 'slip', { colour: '#6a6577' })}</td></tr>`, 'border-collapse:separate;border-radius:14px;overflow:hidden;background:#f8f7fa;'), '8px 24px 24px'), k.box({ bar: '#c4342f' }), k.outro(), k.gap(8), k.cta(), k.foot('left'));
  } },
  u_turn: { name: 'U-turn', about: 'Cream page and a yellow road sign', draw(c) {
    const k = kit(c, { page: '#e2dccd', card: '#fffdf8', rule: '#e8e1d2', tint: '#fbf7ec', btn: '#1b1036', link: '#1b1036', text: '#4e4857', soft: '#676070', corner: 10 });
    return k.done(k.band('#f4f1ea', k.logo(false, 160), '26px 36px 0', ''), k.pic('uturn', 155), k.gap(26), k.title('Change of plan', 34), k.intro(), k.facts('tiles'), k.box({ bar: '#ffcf3f' }), k.cta(), k.outro(), k.foot());
  } },
  still_lake: { name: 'Still lake', about: 'A boat on calm blue water', draw(c) {
    const k = kit(c, { page: '#a9c6d0', ink: '#1f3b45', text: '#48616a', soft: '#5a727b', rule: '#d8e5ea', tint: '#eff6f8', btn: '#2a6374', link: '#2a6374', center: true, corner: 28 });
    return k.done(k.gap(30), k.row(k.logo(false, 170)), k.gap(22), k.title(undefined, 29), k.intro(), k.pic('lake', 165), k.gap(24), k.box({ bg: '#eff6f8' }), k.facts('lines'), k.outro(), k.gap(8), k.cta({ radius: 99 }), k.foot());
  } },
  plain_notice: { name: 'Plain notice', about: 'Black on white, only the facts', draw(c) {
    const k = kit(c, { page: '#ffffff', bare: true, width: 520, side: 16, ink: '#111111', text: '#3c3c3c', soft: '#626262', rule: '#111111', btn: '#111111', link: '#111111' });
    return k.done(k.row(k.logo(false, 130)), k.gap(24), k.row(k.table('<tr><td style="height:3px;line-height:3px;font-size:0;background:#111111;">&nbsp;</td></tr>')), k.gap(26), k.title(undefined, 38), k.intro(), k.facts('lines'), k.box({ bar: '#111111' }), k.outro(), k.gap(6), k.cta({ radius: 0 }), k.foot('left'));
  } },
};
