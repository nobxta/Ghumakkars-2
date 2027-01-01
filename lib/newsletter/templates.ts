import { BRAND } from '@/lib/email-templates';
import { kit, photoUrl, type Look } from '@/lib/emails/parts';
import type { MailContent } from '@/lib/emails/types';
import { ART } from './art';
import type { TemplateId, TemplateInfo, TripCard, Words } from './types';

/** Today in India, as YYYY-MM-DD. */
export const todayInIndia = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
/** The year a New Year mail is about: from October on, the next one. */
const newYear = () => { const [y, m] = todayInIndia().split('-').map(Number); return m >= 10 ? y + 1 : y; };

type Kit = ReturnType<typeof kit>;
interface Design { name: string; about: string; draw: (c: MailContent, x: Extra) => ReturnType<Kit['done']> }
export interface Extra { trips: TripCard[]; sign: string }
interface Template extends Omit<TemplateInfo, 'id' | 'designs' | 'words'> { words: () => Partial<Words>; designs: Record<string, Design> }

/* ---------- Parts only the newsletter has ---------- */

/** The message: an empty line starts a new paragraph. */
const body = (k: Kit, c: MailContent, more = '') => (c.intro
  ? k.row(c.intro.split(/\n{2,}/).map((t) => k.p(k.rich(t.trim()).replace(/\n/g, '<br>'), `margin-bottom:14px;${more}`)).join(''), `0 ${k.L.side}px 10px`, k.L.center ? 'text-align:center;' : '')
  : '');
const sign = (k: Kit, x: Extra) => (x.sign ? k.row(`<p style="margin:0;font-size:16px;line-height:1.5;font-weight:700;color:${k.L.ink};">${k.rich(x.sign).replace(/\n/g, '<br>')}</p>`, `4px ${k.L.side}px 14px`, k.L.center ? 'text-align:center;' : '') : '');
const art = (k: Kit, name: string, behind = '') => k.pic(ART[name].src, ART[name].h, behind || ART[name].top);

/** Trips as rows: photo left, facts right. */
const trips = (k: Kit, list: TripCard[], o: { bg?: string; price?: string } = {}) => list.map((t) => {
  const photo = photoUrl(t.photo, 300, 260);
  const facts = [t.place, t.days].filter(Boolean).join(', ');
  return k.row(k.table(`<tr>${photo ? `<td width="132" valign="middle" style="width:132px;padding:10px 0 10px 10px;${k.fill(o.bg || k.L.tint)}border-radius:14px 0 0 14px;"><a href="${k.esc(t.url)}"><img src="${k.esc(photo)}" width="122" alt="${k.esc(t.title)}" style="display:block;border:0;width:122px;height:auto;border-radius:9px;font-size:13px;color:${k.L.soft};"></a></td>` : ''}<td valign="middle" align="left" style="padding:12px 16px;${k.fill(o.bg || k.L.tint)}border-radius:${photo ? '0 14px 14px 0' : '14px'};text-align:left;"><a href="${k.esc(t.url)}" style="font-size:17px;line-height:1.3;font-weight:700;color:${k.L.ink};text-decoration:none;">${k.esc(t.title)}</a>${facts ? `<p style="margin:3px 0 0;font-size:14px;line-height:1.45;color:${k.L.soft};">${k.esc(facts)}</p>` : ''}${t.price > 0 ? `<p style="margin:5px 0 0;font-size:15px;line-height:1.4;font-weight:700;color:${o.price || k.L.link};">&#8377;${t.price.toLocaleString('en-IN')} per person</p>` : ''}</td></tr>`, 'border-collapse:separate;'), `0 ${k.L.side}px 12px`);
}).join('') + (list.length ? k.gap(10) : '');

/** A coloured top with the logo, then the picture on the same colour. */
const sky = (k: Kit, name: string, o: { white?: boolean; title?: string; size?: number; pad?: string } = {}) => {
  const a = ART[name];
  return k.band(a.top, k.logo(!!o.white, 164, true) + (o.title ? `<div style="padding-top:20px;">${k.h1(undefined, o.size || 34, o.title)}</div>` : ''), o.pad || `26px ${k.L.side}px 6px`, 'text-align:center;') + art(k, name);
};

const LIGHT: Partial<Look> = { center: true, side: 40 };

/* ---------- The mails ---------- */

const common: Words = { subject: '', preheader: '', title: '', body: '', boxTitle: '', boxLines: '', code: '', codeNote: '', button: 'See all trips', buttonUrl: `${BRAND.url}/trips`, sign: 'Team Ghumakkars' };

const TEMPLATES: Record<TemplateId, Template> = {
  new_year: {
    name: 'Happy New Year', when: '1 January',
    words: () => {
      const y = newYear();
      return {
        subject: 'Happy New Year, {name}',
        preheader: `A small wish for your ${y}, from all of us at Ghumakkars.`,
        title: 'Happy New Year, {name}',
        body: `${y} is here and it is still empty. No plans, no photos and no stories yet.\n\nWe hope you fill it with window seats, hot chai in cold places, and people who start as strangers and end as friends.\n\nThank you for being a part of Ghumakkars. See you on the road.`,
        ...(y === 2027 ? {
          boxTitle: 'Long weekends to save in 2027',
          boxLines: '**23 to 26 January:** Republic Day, with Monday off\n**20 to 23 March:** Holi, on 22 or 23 March in most states\n**26 to 28 March:** Good Friday\n**29 to 31 October:** Diwali',
        } : {}),
      };
    },
    designs: {
      sunrise: { name: 'First sunrise', about: 'The new year rises behind snowy mountains', draw(c, x) {
        const k = kit(c, { ...LIGHT, page: '#e7dff6', tint: '#f6f2fd' }), a = `sunrise${newYear()}`, name = ART[a] ? a : 'fireworks';
        return k.done(sky(k, name, { white: true }), k.gap(20), k.title(undefined, 34), body(k, c), box(k, c, '#ffb02e'), trips(k, x.trips), k.cta(), sign(k, x), k.foot('band', ART[name].top));
      } },
      milestone: { name: 'Milestone', about: 'Next stop on the road: the new year', draw(c, x) {
        const k = kit(c, { page: '#b9dfe9', card: '#fffdf6', tint: '#eef7ea', rule: '#e4e2d2', btn: '#1b1036', link: '#23683a', text: '#46423a', soft: '#67635a', side: 40 }), a = `milestone${newYear()}`, name = ART[a] ? a : 'fireworks';
        return k.done(k.band(ART[name].top, k.logo(name === 'fireworks', 164), `26px ${k.L.side}px 0`), art(k, name), k.gap(30), k.title(undefined, 32), body(k, c), box(k, c, '#ffc62e'), trips(k, x.trips), k.cta(), sign(k, x), k.foot('left'));
      } },
      fireworks: { name: 'Midnight camp', about: 'Fireworks over the tents, on a dark page', draw(c, x) {
        const bg = ART.fireworks.bottom, k = kit(c, { ...LIGHT, page: bg, bare: true, side: 28, ink: '#ffffff', text: '#e4dcf7', soft: '#bdb0dd', rule: '#3a2f63', link: '#ffcf3f', btn: '#ffcf3f', btnText: '#1b1036', tint: '#221848' });
        return k.done(k.row(k.logo(true, 164)), k.gap(14), art(k, 'fireworks', bg), k.gap(26), k.title(undefined, 36, '#ffcf3f'), body(k, c), box(k, c, '#ffcf3f'), trips(k, x.trips), k.cta(), sign(k, x), k.foot());
      } },
    },
  },
  republic_day: {
    name: 'Republic Day', when: '26 January',
    words: () => ({ subject: 'Happy Republic Day, {name}', preheader: 'To the country we never get tired of exploring.', title: 'Happy Republic Day, {name}', body: 'Snow in the north, sea in the south, desert in the west and green hills in the east. One country, and a lifetime is not enough to see it all.\n\nHere is to India, and to the next corner of it you will see.' }),
    designs: { jets: { name: 'Flypast', about: 'Three jets in saffron, white and green', draw(c, x) {
      const k = kit(c, { ...LIGHT, page: '#c9dcf0', btn: '#1f3f9a', link: '#1f3f9a', ink: '#14234f', text: '#414d6d', soft: '#5f6a87', rule: '#dfe7f2', tint: '#f1f6fc' });
      return k.done(sky(k, 'jets'), k.gap(18), k.title(undefined, 32), body(k, c), box(k, c, '#ff8f2b'), trips(k, x.trips), k.cta(), sign(k, x), k.foot());
    } } },
  },
  holi: {
    name: 'Holi', when: 'March',
    words: () => ({ subject: 'Happy Holi, {name}', preheader: 'Play safe, eat an extra gujiya, and save some colour for the hills.', title: 'Happy Holi, {name}', body: 'May your day be loud, your clothes be ruined and your plate of gujiya never be empty.\n\nPlay with people you love, be kind to animals, and save a little colour for the next trip.' }),
    designs: {
      powder: { name: 'Clouds of colour', about: 'Friends under bursts of gulal', draw(c, x) {
        const k = kit(c, { ...LIGHT, page: '#ffe3b8', ink: '#3b1230', text: '#5d4355', soft: '#7a6072', rule: '#f5e3ea', tint: '#fff4f7', btn: '#c9205f', link: '#b01b53' });
        return k.done(sky(k, 'holi_powder'), k.gap(28), k.title(undefined, 36), body(k, c), box(k, c, '#2bb5a6'), trips(k, x.trips), k.cta(), sign(k, x), k.foot());
      } },
      bowls: { name: 'Bowls of gulal', about: 'Five colours in brass bowls, big heading on top', draw(c, x) {
        const k = kit(c, { ...LIGHT, page: '#f8c6d6', ink: '#5c1236', text: '#64424f', soft: '#7c5b68', rule: '#f4dbe5', tint: '#fff3f7', btn: '#8d1f4f', link: '#8d1f4f', corner: 24 });
        return k.done(sky(k, 'holi_bowls', { title: '#8d1f4f', size: 40, pad: '28px 24px 8px' }), k.gap(28), body(k, c), box(k, c, '#ffc62e'), trips(k, x.trips), k.cta({ radius: 99 }), sign(k, x), k.foot());
      } },
    },
  },
  eid: {
    name: 'Eid', when: 'Eid al-Fitr and Eid al-Adha',
    words: () => ({ subject: 'Eid Mubarak, {name}', preheader: 'Warm wishes to you and your family from Ghumakkars.', title: 'Eid Mubarak, {name}', body: 'May this Eid bring peace to your home, good food to your table and the people you love close to you.\n\nWarm wishes to you and your family from all of us.' }),
    designs: { crescent: { name: 'Crescent night', about: 'Lanterns and a crescent over the valley', draw(c, x) {
      const k = kit(c, { ...LIGHT, page: '#cfe2dc', card: ART.eid.bottom, ink: '#0e3f46', text: '#3b575a', soft: '#56706f', rule: '#d5e3dc', tint: '#e5f0ea', btn: '#0e5a5f', link: '#0e5a5f' });
      return k.done(sky(k, 'eid', { white: true }), k.gap(20), k.title(undefined, 36), body(k, c), box(k, c, '#c9a75c'), trips(k, x.trips), k.cta(), sign(k, x), k.foot('band', ART.eid.top));
    } } },
  },
  independence_day: {
    name: 'Independence Day', when: '15 August',
    words: () => ({ subject: 'Happy Independence Day, {name}', preheader: 'Kites up, friends close, and a whole country to see.', title: 'Happy Independence Day, {name}', body: 'Freedom looks different for everyone. For us it is an open road, a kite in the sky and friends who say yes without asking where.\n\nHappy Independence Day from all of us.' }),
    designs: { kites: { name: 'Kites on the roof', about: 'Saffron, white and green kites over the city', draw(c, x) {
      const k = kit(c, { page: '#a9cdec', ink: '#1d2c4f', text: '#465270', soft: '#5f6a87', rule: '#e1e8f2', tint: '#f2f7fd', btn: '#16713a', link: '#16713a', side: 40 });
      return k.done(sky(k, 'kites'), k.gap(30), k.title(undefined, 32), body(k, c), box(k, c, '#ff8f2b'), trips(k, x.trips), k.cta(), sign(k, x), k.foot('left'));
    } } },
  },
  diwali: {
    name: 'Diwali', when: 'October or November',
    words: () => ({ subject: 'Happy Diwali, {name}', preheader: 'May your home be bright and your sweets never run out.', title: 'Happy Diwali, {name}', body: 'May your home be full of light, your phone full of family photos and your plate full of sweets.\n\nIf you are travelling home today, we hope you got the window seat. Happy Diwali to you and your family.' }),
    designs: {
      diyas: { name: 'Village of lights', about: 'A hillside village and a row of diyas at night', draw(c, x) {
        const bg = ART.diwali_hill.bottom, k = kit(c, { ...LIGHT, page: bg, bare: true, side: 28, ink: '#fff3dc', text: '#ecdcf0', soft: '#c9b0d2', rule: '#4c2b60', link: '#ffc62e', btn: '#ffc62e', btnText: '#2a0f38', tint: '#351a47' });
        return k.done(k.row(k.logo(true, 164)), k.gap(10), art(k, 'diwali_hill', bg), k.gap(30), k.title(undefined, 38, '#ffc62e'), body(k, c), box(k, c, '#ff8a2b'), trips(k, x.trips), k.cta(), sign(k, x), k.foot());
      } },
      rangoli: { name: 'Rangoli', about: 'A half rangoli under a big heading', draw(c, x) {
        const k = kit(c, { ...LIGHT, page: '#f3dcc0', card: '#fffaf0', ink: '#6b1238', text: '#5f4450', soft: '#7a5c66', rule: '#f0dfca', tint: '#fff1d9', btn: '#8d1f4f', link: '#8d1f4f' });
        return k.done(sky(k, 'diwali_rangoli', { white: true, title: '#ffd257', size: 40, pad: '28px 24px 20px' }), k.gap(30), body(k, c), box(k, c, '#ffb21c'), trips(k, x.trips), k.cta(), sign(k, x), k.foot());
      } },
    },
  },
  christmas: {
    name: 'Christmas', when: '25 December',
    words: () => ({ subject: 'Merry Christmas, {name}', preheader: 'A warm cabin, a lot of snow and a wish from us.', title: 'Merry Christmas, {name}', body: 'We wish you a warm blanket, a slice of plum cake and at least one good story by the fire.\n\nMerry Christmas to you and everyone at home.' }),
    designs: { cabin: { name: 'Snow cabin', about: 'A cabin with lit windows between snowy pines', draw(c, x) {
      const k = kit(c, { ...LIGHT, page: '#cfe0df', ink: '#123c44', text: '#3f5a5e', soft: '#587175', rule: '#dbe7e6', tint: '#eef6f5', btn: '#b32a26', link: '#a32622' });
      return k.done(sky(k, 'xmas', { white: true }), k.gap(20), k.title(undefined, 36), body(k, c), box(k, c, '#b32a26'), trips(k, x.trips), k.cta(), sign(k, x), k.foot('band', ART.xmas.top));
    } } },
  },
  birthday: {
    name: 'Birthday', when: 'On their birthday',
    words: () => ({ subject: 'Happy birthday, {name}', preheader: 'Today every mountain is yours.', title: 'Happy birthday, {name}', body: 'Today you choose the music, the food and the window seat. No discussion.\n\nWe hope the year ahead takes you higher, further and to places you have only seen in photos.\n\nHave a great day!' }),
    designs: {
      summit: { name: 'Cake mountain', about: 'A mountain made of cake with a candle on top', draw(c, x) {
        const k = kit(c, { ...LIGHT, page: '#f6bccb', ink: '#451a30', text: '#63434f', soft: '#7e5c69', rule: '#f6e0e7', tint: '#fff2f6', btn: '#6d28d9', link: '#6d28d9', corner: 26 });
        return k.done(sky(k, 'bday_summit'), k.gap(30), k.title(undefined, 36), body(k, c), box(k, c, '#ffc62e'), trips(k, x.trips), k.cta({ radius: 99 }), sign(k, x), k.foot());
      } },
      balloons: { name: 'Balloon morning', about: 'Hot air balloons over the hills', draw(c, x) {
        const k = kit(c, { ...LIGHT, page: '#9ccbee', ink: '#1b2c55', text: '#465575', soft: '#5d6b8a', rule: '#dfe9f4', tint: '#f0f7fd', btn: '#c9205f', link: '#b01b53' });
        return k.done(sky(k, 'bday_balloons'), k.gap(16), k.title(undefined, 36), body(k, c), box(k, c, '#ef3f7d'), trips(k, x.trips), k.cta(), sign(k, x), k.foot());
      } },
    },
  },
  new_trips: {
    name: 'New trips', when: 'When new dates or trips open',
    words: () => ({ subject: 'New trips are open, {name}', preheader: 'Pick a place, and we will see you there.', title: 'Where next, {name}?', body: 'We have trips open for booking. Have a look, pick the one that makes you want to pack, and bring a friend.' }),
    designs: { map: { name: 'Trail map', about: 'Pins on a hill map, then your trips', draw(c, x) {
      const k = kit(c, { page: '#bcdcb9', ink: '#1d3b28', text: '#435a4b', soft: '#5a6f61', rule: '#dcebdb', tint: '#f0f8ee', btn: '#6d28d9', link: '#6d28d9', side: 36 });
      return k.done(sky(k, 'trail'), k.gap(28), k.title(undefined, 34), body(k, c), k.gap(4), trips(k, x.trips), box(k, c, '#3b8f62'), k.cta({ full: true }), sign(k, x), k.foot());
    } } },
  },
  offer: {
    name: 'Offer with a code', when: 'Any time',
    words: () => ({ subject: 'A code for your next trip, {name}', preheader: 'Use it when you book on our website.', title: 'Good price, please', body: 'Hey {name}, here is a code for your next trip. Enter it on the booking page and the price goes down.', codeNote: 'Enter it on the booking page' }),
    designs: { truck: { name: 'Horn OK Please', about: 'The back of a painted Indian truck', draw(c, x) {
      const k = kit(c, { ...LIGHT, page: '#ffd08a', ink: '#4a1a0c', text: '#64463a', soft: '#7d5d4f', rule: '#f3e0c9', tint: '#fff5e3', btn: '#12604a', link: '#12604a' });
      return k.done(sky(k, 'truck'), k.gap(28), k.title(undefined, 36), body(k, c), k.code({ bg: '#12604a', border: '4px solid #ffc62e', colour: '#ffd257', size: 34 }).replace(new RegExp(`color:${k.L.soft}`, 'g'), 'color:#ffffff'), k.cta(), box(k, c, '#e2571f'), trips(k, x.trips), sign(k, x), k.foot());
    } } },
  },
  message: {
    name: 'Write your own', when: 'Any news or wish',
    words: () => ({ subject: '', preheader: '', title: 'Hey {name}', body: 'Write your message here.', button: '', buttonUrl: '' }),
    designs: { chai_stop: { name: 'Chai stop', about: 'A tea stall in the hills at sunrise', draw(c, x) {
      const k = kit(c, { page: '#ded2f5', side: 40 });
      return k.done(sky(k, 'chaistop'), k.gap(24), k.title(undefined, 32), body(k, c), box(k, c, '#6d28d9'), trips(k, x.trips), k.cta(), sign(k, x), k.foot('left'));
    } } },
  },
};

/** The box of points, always set to the left so it reads well in centred mails too. */
function box(k: Kit, c: MailContent, bar: string) {
  if (!c.box) return '';
  const line = (l: string) => `<p style="margin:0 0 7px;font-size:15px;line-height:1.5;color:${k.L.text};">${k.rich(l)}</p>`;
  return k.row(k.table(`<tr><td align="left" style="padding:18px 20px 12px;${k.fill(k.L.tint)}border-left:5px solid ${bar};border-radius:10px;text-align:left;"><p style="margin:0 0 9px;font-size:17px;line-height:1.35;font-weight:700;color:${k.L.ink};">${k.esc(c.box.label)}</p>${c.box.lines.map(line).join('')}</td></tr>`, 'border-collapse:separate;'), `8px ${k.L.side}px 24px`);
}

export const isTemplate = (id: unknown): id is TemplateId => typeof id === 'string' && Object.hasOwn(TEMPLATES, id);
export const isDesign = (t: TemplateId, id: unknown): id is string => typeof id === 'string' && Object.hasOwn(TEMPLATES[t].designs, id);
export const designOf = (t: TemplateId, id: string) => TEMPLATES[t].designs[id];
export const templateName = (t: TemplateId) => TEMPLATES[t].name;
export const defaultWords = (t: TemplateId): Words => ({ ...common, ...TEMPLATES[t].words() });

export const listTemplates = (): TemplateInfo[] => (Object.keys(TEMPLATES) as TemplateId[]).map((id) => ({
  id, name: TEMPLATES[id].name, when: TEMPLATES[id].when, words: defaultWords(id),
  designs: Object.entries(TEMPLATES[id].designs).map(([design, d]) => ({ id: design, name: d.name, about: d.about })),
}));
