import { BRAND } from '@/lib/email-templates';
import { kit, type Theme } from '../parts';

type Themes = Record<string, Theme>;

/* ---------- Coupon ---------- */

export const coupon: Themes = {
  cut_out: { name: 'Cut-out coupon', about: 'Yellow coupon with a scissors line', draw(c) {
    const k = kit(c, { page: '#5b30c4', bare: true, side: 24, ink: '#ffffff', text: '#ffffff', soft: '#e3d9ff', rule: '#8461d8', link: '#ffffff', btn: '#ffffff', btnText: '#5320ad', center: true });
    return k.done(k.row(k.logo(true, 170)), k.gap(24), k.intro(), k.gap(6), k.pic('scissors', 32), k.gap(12),
      k.row(k.table(`<tr><td align="center" style="padding:30px 16px;${k.fill('#ffcf3f')}border-radius:18px;"><p class="huge" style="margin:0;font-size:46px;line-height:1.1;font-weight:800;letter-spacing:-1.4px;color:#1b1036;">${k.esc(c.big)} off</p><div style="padding:16px 0 6px;">${k.digits(30, '#5320ad')}</div>${k.small(c.code?.note, '#4b3d10')}</td></tr>`, 'border-collapse:separate;')), k.gap(20), k.row(k.table('<tr><td style="height:1px;line-height:1px;font-size:0;border-top:3px dashed #ffffff;">&nbsp;</td></tr>'), '0'), k.gap(22), k.cta(), k.box({ bg: '#6a40d0' }), k.outro(), k.foot());
  } },
  gift_box: { name: 'Gift box', about: 'Pink, with a wrapped present', draw(c) {
    const k = kit(c, { page: '#f2c3d3', ink: '#451a30', text: '#6a4457', soft: '#80586c', rule: '#f4dbe5', tint: '#fdf1f5', link: '#a32c60', center: true, corner: 28 });
    return k.done(k.band('#f7d9e3', k.logo(false, 170), '28px 24px 0'), k.pic('gift', 180), k.gap(26), k.title('A little something for you', 30), k.intro(), k.code({ bg: '#fdf1f5', border: '2px dashed #e597b4', colour: '#5320ad' }), k.cta({ radius: 99 }), k.box({ bg: '#fdf1f5' }), k.outro(), k.foot());
  } },
  big_number: { name: 'Big number', about: 'The amount fills a yellow page', draw(c) {
    const k = kit(c, { page: '#ffcf3f', bare: true, side: 24, text: '#3d3210', soft: '#574812', rule: '#d9a91c', btn: '#1b1036', link: '#1b1036', tint: '#ffe28a' });
    return k.done(k.row(k.logo(false, 150)), k.gap(44), k.row(`<p class="giant" style="margin:0;font-size:124px;line-height:.92;font-weight:800;letter-spacing:-7px;color:#1b1036;">${k.esc(c.big)}</p><p style="margin:8px 0 26px;font-size:30px;line-height:1.2;font-weight:800;color:#1b1036;">off your next trip</p>`), k.intro(), k.code({ bg: '#1b1036', border: '1px solid #1b1036', colour: '#ffcf3f' }).replace(/color:#574812/g, 'color:#efe6c6'), k.cta(), k.box({ bar: '#1b1036' }), k.outro(), k.foot('left'));
  } },
  auto_ride: { name: 'Auto ride', about: 'A green and yellow auto on the road', draw(c) {
    const k = kit(c, { page: '#6fb7a6', ink: '#12403a', text: '#3f5f59', soft: '#52726c', rule: '#d5e9e3', tint: '#f0f9f6', btn: '#2f7a3c', link: '#23683a' });
    return k.done(k.band('#8fd0c0', k.logo(false, 160) + k.h1('Meter down, price down', 32, '#0e342f', 'padding-top:20px;'), '28px 36px 0'), k.pic('auto', 175), k.gap(28), k.intro(), k.code({ bg: '#fff6cf', border: '2px solid #ffcf3f', colour: '#23683a' }), k.cta(), k.box({ bar: '#2f7a3c' }), k.outro(), k.foot());
  } },
  travel_note: { name: 'Travel money', about: 'Drawn like a green banknote', draw(c) {
    const k = kit(c, { page: '#d3e8d5', ink: '#17452a', text: '#446350', soft: '#557460', rule: '#d5e6d8', tint: '#f0f8f1', btn: '#1f6b3c', link: '#1f6b3c', corner: 12 });
    return k.done(k.gap(28), k.row(k.pair(k.logo(), k.label('#1f6b3c'))), k.gap(26), k.title('Spend it on the mountains', 28), k.intro(),
      k.row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:3px solid #4f9a62;border-collapse:separate;background:#e6f3e6;">${k.pic('guilloche', 45)}<tr><td align="center" style="padding:6px 14px 10px;"><p class="huge" style="margin:0;font-size:50px;line-height:1.1;font-weight:800;letter-spacing:-1.5px;color:#17452a;">${k.esc(c.big)}</p><div style="padding:8px 0 4px;">${k.digits(28, '#1f6b3c')}</div>${k.small(c.code?.note, '#3f6350')}</td></tr>${k.pic('guilloche', 45)}</table>`, '8px 36px 24px'), k.cta(), k.box({ bg: '#f0f8f1' }), k.outro(), k.foot('left'));
  } },
};

/* ---------- Message an admin wrote ---------- */

export const message: Themes = {
  letterhead: { name: 'Letterhead', about: 'White paper with the logo and a thin line', draw(c) {
    const k = kit(c, { corner: 10 });
    return k.done(k.gap(30), k.row(k.pair(k.logo(), k.small(BRAND.domain))), k.row(k.table('<tr><td style="height:2px;line-height:2px;font-size:0;background:#6d28d9;">&nbsp;</td></tr>'), '20px 36px 28px'), k.title(undefined, 26), k.intro(), k.foot('left'));
  } },
  envelope: { name: 'Open envelope', about: 'The letter comes out of a purple envelope', draw(c) {
    const k = kit(c, { page: '#dcd2f4', card: '#f7f2ff', rule: '#dacdf5', center: true, corner: 0 });
    return k.done(k.pic('envelope', 125), k.gap(14), k.row(k.logo(false, 160)), k.gap(24), k.title(undefined, 28), k.intro(), k.foot());
  } },
  notebook: { name: 'Notebook', about: 'A page from a travel notebook', draw(c) {
    const k = kit(c, { page: '#e3e8f0', card: '#fffef8', bare: true, side: 22, rule: '#dfe3ea' });
    return k.done(k.pic('spiral', 38), `<tr><td style="background:#fffef8;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="38" style="width:38px;border-right:2px solid #f2b8b8;">&nbsp;</td><td>${k.table([k.gap(16), k.title(undefined, 27), k.intro(), k.row(k.logo(false, 130)), k.gap(12), k.foot('left')].join(''))}</td></tr></table></td></tr>`);
  } },
  speech_bubble: { name: 'Speech bubble', about: 'Your words in a white bubble on purple', draw(c) {
    const k = kit(c, { page: '#5b30c4', bare: true, side: 28, width: 540 }), out = kit(c, { side: 12, width: 540, link: '#ffffff', soft: '#e3d9ff', rule: '#5b30c4' });
    return k.done(`<tr><td style="${k.fill('#ffffff')}border-radius:26px;">${k.table([k.gap(28), k.title(undefined, 26), k.intro(), k.gap(10)].join(''))}</td></tr>`, k.pic('bubbleTail', 25, '#5b30c4'), k.gap(16), out.row(out.logo(true, 150), '0 12px 4px'), out.foot('line'));
  } },
  mountains_below: { name: 'Mountains below', about: 'Words on top, purple mountains at the end', draw(c) {
    const k = kit(c, { page: '#ece6fa', corner: 20 });
    return k.done(k.gap(32), k.row(k.logo(false, 180)), k.gap(28), k.title(undefined, 30), k.intro(), k.gap(6), k.pic('ridgeFoot', 105), k.foot('band', '#5b30c4').replace(/^<tr>.*?<\/tr>/, ''));
  } },
};
