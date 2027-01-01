import { kit, photoUrl, type Theme } from '../parts';

type Themes = Record<string, Theme>;

/* ---------- A new seller: opening day ---------- */

export const sellerWelcome: Themes = {
  open_sign: { name: 'Open sign', about: 'An OPEN sign on your shop door', draw(c) {
    const k = kit(c, { page: '#d5e6e3', ink: '#0d3b3a', text: '#3d5958', soft: '#53706e', rule: '#d9e7e5', tint: '#f1f7f6', btn: '#b93c2a', link: '#0f5c5a' });
    return k.done(k.row(k.logo(false, 160), '26px 36px 22px'), k.pic('openSign', 210, '#0f5c5a'), k.gap(28), k.title('You are open for business', 30), k.intro(), k.cta(), k.box({ bg: '#f1f7f6', numbers: true }), k.facts('lines'), k.link('#0f5c5a'), k.outro(), k.foot('left'));
  } },
  shutter_up: { name: 'Shutter up', about: 'A shop shutter opens on the mountains', draw(c) {
    const k = kit(c, { page: '#262f45', bare: true, ink: '#ffffff', text: '#dde3f0', soft: '#b4bed3', rule: '#465272', link: '#ffcf3f', btn: '#ffcf3f', btnText: '#262f45', tint: '#35415c' });
    return k.done(k.row(k.logo(true, 160)), k.gap(24), k.pic('shutterUp', 200), k.gap(30), k.title('Day one', 38), k.intro(), k.cta(), k.box({ bar: '#ffcf3f' }), k.facts('panel'), k.link('#ffcf3f'), k.outro(), k.foot('left'));
  } },
  price_tags: { name: 'Price tags', about: 'Four tags on a string, each at your price', draw(c) {
    const k = kit(c, { page: '#f6d9a8', card: '#fffdf8', ink: '#3a2716', text: '#5c4936', soft: '#725d47', rule: '#eedfc6', tint: '#fff6e6', btn: '#1d6b47', link: '#1d6b47', center: true, corner: 22 });
    return k.done(k.pic('priceTags', 200, '#ffe9c7'), k.gap(26), k.row(k.logo(false, 170)), k.gap(20), k.title('You set the price now', 30), k.intro(), k.cta({ radius: 99 }), k.facts('tiles'), k.box({ bg: '#fff6e6' }), k.link(), k.outro(), k.foot());
  } },
  seller_card: { name: 'Seller card', about: 'Your company name on a dark card', draw(c) {
    const k = kit(c, { page: '#f3f1f8', width: 560, side: 30, corner: 20 });
    return k.done(k.row(k.table(`<tr><td style="padding:24px 24px 22px;background:#1b1036;border-radius:16px;">${k.pair(k.logo(true, 130), '<span style="font-size:14px;font-weight:700;color:#cfc4e8;">Seller</span>')}<p class="huge" style="margin:64px 0 2px;font-size:36px;line-height:1.14;font-weight:800;letter-spacing:-.8px;color:#ffffff;word-break:break-word;">${k.esc(c.rows?.[0]?.value)}</p><p style="margin:0;font-size:15px;line-height:1.5;color:#cfc4e8;word-break:break-all;">${k.esc(c.rows?.[1]?.value)}</p></td></tr>`, 'border-collapse:separate;'), '12px 12px 26px'), k.title(undefined, 27), k.intro(), k.cta({ full: true }), k.box({ bar: '#6d28d9' }), k.link('#6d28d9'), k.outro(), k.foot('left'));
  } },
  first_day: { name: 'First day', about: 'Three big numbers, nothing else', draw(c) {
    const k = kit(c, { page: '#ffffff', bare: true, width: 560, side: 20, btn: '#1b1036', rule: '#dcd8e6' });
    return k.done(k.gap(10), k.row(k.logo(false, 150)), k.gap(38), k.title(undefined, 34), k.intro(), k.row(k.table((c.box?.lines || []).map((l, i) => `<tr><td width="58" valign="top" style="width:58px;padding:14px 0;border-top:1px solid #dcd8e6;font-size:40px;line-height:1;font-weight:800;color:#6d28d9;">${i + 1}</td><td valign="middle" style="padding:14px 0;border-top:1px solid #dcd8e6;font-size:17px;line-height:1.5;color:#1b1036;">${k.rich(l)}</td></tr>`).join('')), '6px 20px 22px'), k.cta(), k.facts('stacked'), k.link('#1b1036'), k.outro(), k.foot('line'));
  } },
};

/* ---------- Ticket for a seller's customer ---------- */

export const b2bTicket: Themes = {
  lanyard: { name: 'Lanyard pass', about: 'A pass on a purple neck strap', draw(c) {
    const k = kit(c, { page: '#e7e1f3', bare: true, side: 28, center: true, rule: '#ddd4ee', tint: '#f6f2fd' });
    return k.done(k.row(k.logo(false, 170)), k.gap(10), k.pic('lanyard', 100), k.row(k.table(`<tr><td align="center" style="padding:14px 26px 22px;background:#ffffff;border-radius:0 0 14px 14px;"><p style="margin:0;font-size:14px;color:#6a637c;">${k.esc(c.trip?.place)}</p><p class="title" style="margin:2px 0 14px;font-size:26px;line-height:1.25;font-weight:800;color:#1b1036;">${k.esc(c.trip?.title)}</p>${k.list([...k.tripRows().slice(2), ...(c.rows || [])], 'lines')}</td></tr>`, 'border-collapse:separate;'), '0 13.3%').replace('class="pad" ', ''), k.gap(28), k.title(undefined, 32), k.intro(), k.cta(), k.link(), k.outro(), k.foot());
  } },
  rail_ticket: { name: 'Rail ticket', about: 'Green printed ticket with boxes', draw(c) {
    const k = kit(c, { page: '#dfe9e0', card: '#f8fbf2', ink: '#12402c', text: '#3f5a4a', soft: '#536e5e', rule: '#8dbb9b', btn: '#1d6b47', link: '#1d6b47', corner: 6, radius: 4 });
    return k.done(k.band('#1d6b47', k.pair(k.logo(true, 150), k.label('#ffffff', 'Travel ticket')), '18px 36px'), k.gap(26), k.facts('grid'), k.title(undefined, 28), k.intro(), k.cta(), k.link(), k.outro(), k.foot('left'));
  } },
  folded_map: { name: 'Folded map', about: 'A paper map with a red route and an X', draw(c) {
    const k = kit(c, { page: '#b9cd9c', card: '#fcfdf5', ink: '#2d3b1b', text: '#505d40', soft: '#606d4f', rule: '#dde5ca', tint: '#f2f6e6', btn: '#b93c2a', link: '#a13424', corner: 0 });
    return k.done(k.pic('fold', 130), k.gap(24), k.row(k.pair(k.logo(), k.label('#4c6a2c'))), k.gap(22), k.title('X marks your trip', 30), k.intro(), k.facts('tiles'), k.cta(), k.link(), k.outro(), k.foot());
  } },
  window_seat: { name: 'Window seat', about: 'Snow peaks through the bus window', draw(c) {
    const k = kit(c, { page: '#c9ab84', card: '#fffaf2', ink: '#3a2716', text: '#5c4936', soft: '#725d47', rule: '#ecdcc6', link: '#5b30c4', btn: '#5b30c4', center: true, corner: 24 });
    return k.done(k.pic('windowSeat', 200), k.gap(24), k.row(k.logo(false, 170)), k.gap(22), k.title('Your window is waiting', 30), k.intro(), k.cta({ radius: 99 }), k.facts('slip'), k.link(), k.outro(), k.foot());
  } },
  photo_ticket: { name: 'Photo ticket', about: 'A dark ticket with the trip photo on it', draw(c) {
    const k = kit(c, { page: '#191428', bare: true, side: 24, ink: '#ffffff', text: '#ddd8ea', soft: '#b6aecb', rule: '#3c3556', link: '#ffcf3f', btn: '#ffcf3f', btnText: '#1b1036' });
    const src = photoUrl(c.trip?.photo, 1104, 480);
    return k.done(k.row(k.pair(k.logo(true, 150), k.label('#8fe0b2'))), k.gap(26), k.title(undefined, 36), k.intro(),
      k.row(k.table(`<tr><td style="font-size:0;line-height:0;background:#5b30c4;">${src ? `<img src="${k.esc(src)}" width="552" height="240" alt="" style="display:block;border:0;width:100%;height:auto;">` : k.image('ridgeFoot', 552, 97, 'width:100%;')}</td></tr><tr><td style="padding:12px 22px 14px;">${k.list([...k.tripRows(), ...(c.rows || [])], 'stacked', { colour: '#1b1036', label: '#6a637c', line: '#e6e1f0' })}</td></tr>`, 'border-collapse:separate;border-radius:18px;overflow:hidden;background:#ffffff;'), '8px 24px 26px'), k.cta(), k.link('#8fe0b2'), k.outro(), k.foot('left'));
  } },
};

/* ---------- To the seller: short and businesslike ---------- */

export const sellerConfirmed: Themes = {
  green_tick: { name: 'Green tick', about: 'One big tick, then the facts', draw(c) {
    const k = kit(c, { page: '#e4f2e9', width: 520, side: 30, center: true, rule: '#d9e9df', btn: '#157f46', link: '#157f46' });
    return k.done(k.gap(28), k.row(k.logo(false, 140)), k.gap(28), k.row(k.image('tick', 75, 75, 'margin:0 auto;')), k.gap(16), k.title(undefined, 28), k.intro(false), k.facts('lines'), k.cta({ full: true }), k.outro(), k.foot());
  } },
  travel_desk: { name: 'Travel desk', about: 'Your shop counter with a striped roof', draw(c) {
    const k = kit(c, { page: '#f3d3b4', card: '#fffaf3', ink: '#43200f', text: '#65493b', soft: '#7a5d4e', rule: '#f0ddcb', btn: '#b9481f', link: '#a8421a', tint: '#fdf0e1' });
    return k.done(k.band('#fdf0dc', k.logo(false, 160), '24px 36px 14px'), k.pic('awning', 150), k.gap(26), k.title('One more traveller on board', 28), k.intro(), k.facts('tiles'), k.cta(), k.outro(), k.foot());
  } },
  name_card: { name: 'Name card', about: 'The traveller\'s name, big on green', draw(c) {
    const k = kit(c, { page: '#157f46', bare: true, side: 28, width: 560, ink: '#ffffff', text: '#ffffff', soft: '#d8f3e3', rule: '#4aa673', link: '#ffffff', btn: '#ffffff', btnText: '#0f6536' });
    return k.done(k.row(k.pair(k.logo(true, 150), k.label('#ffffff'))), k.gap(44), k.row(k.h1(c.rows?.[0]?.value || c.title, 46)), k.row(k.p(k.esc([c.trip?.title, c.trip?.dates].filter(Boolean).join(', ')), 'font-size:18px;'), '10px 28px 14px'), k.facts('lines', (c.rows || []).slice(1)), k.outro(), k.gap(8), k.cta(), k.foot('left'));
  } },
  desk_sheet: { name: 'Desk sheet', about: 'Dark header, facts in boxes', draw(c) {
    const k = kit(c, { page: '#eeecf4', corner: 8, radius: 8 });
    return k.done(k.band('#1b1036', k.pair(k.logo(true, 140), k.chip('#157f46', '#ffffff')) + k.h1(undefined, 26, '#ffffff', 'padding-top:20px;'), '22px 36px 24px'), k.gap(24), k.intro(), k.facts('grid'), k.outro(), k.gap(6), k.cta(), k.foot('left'));
  } },
  ledger: { name: 'Ledger line', about: 'Like a line in an account book', draw(c) {
    const k = kit(c, { page: '#f7f3e6', bare: true, width: 560, side: 20, rule: '#d9cfae', ink: '#2c2714', text: '#544d36', soft: '#6a6246', btn: '#2c2714', link: '#6b4e00' });
    return k.done(k.row(k.pair(k.logo(false, 140), k.label('#157f46'))), k.gap(30), k.title(undefined, 30), k.facts('lines'), k.intro(), k.cta({ outline: true }), k.outro(), k.foot('line'));
  } },
};

export const sellerCancelled: Themes = {
  red_cross: { name: 'Red cross', about: 'Clear at first sight, reason on top', draw(c) {
    const k = kit(c, { page: '#f8e6e8', width: 520, side: 30, center: true, rule: '#f1d7db', btn: '#8f1c2d', link: '#8f1c2d' });
    return k.done(k.gap(28), k.row(k.logo(false, 140)), k.gap(28), k.row(k.image('cross', 75, 75, 'margin:0 auto;')), k.gap(16), k.title(undefined, 28), k.intro(false), k.box({ bg: '#fdf2f3' }), k.facts('lines'), k.cta({ full: true }), k.outro(), k.foot());
  } },
  empty_seat: { name: 'Empty seat', about: 'A row of seats with one taken out', draw(c) {
    const k = kit(c, { page: '#cbc6d6', corner: 10, link: '#8f1c2d', btn: '#3c3747', tint: '#f5f3f8' });
    return k.done(k.band('#e6e3ec', k.pair(k.logo(false, 150), k.label('#a01f32')), '24px 36px 8px'), k.pic('emptySeat', 150), k.gap(26), k.title('This seat is cancelled', 28), k.intro(), k.box({ bg: '#fbeff1' }), k.facts('panel'), k.outro(), k.gap(8), k.cta(), k.foot());
  } },
  crossed_out: { name: 'Crossed out', about: 'Dark red, the trip name has a line through it', draw(c) {
    const k = kit(c, { page: '#fdf6f3', rule: '#efdcd6', link: '#8f1c2d', btn: '#8f1c2d', text: '#5a4440', soft: '#705852', ink: '#371a18' });
    return k.done(k.band('#7a1626', k.logo(true, 150) + `<p class="huge" style="margin:34px 0 0;font-size:38px;line-height:1.12;font-weight:800;letter-spacing:-1px;color:#ffffff;"><span style="color:#ff9c8c;text-decoration:line-through;"><span style="color:#ffffff;">${k.esc(c.trip?.title)}</span></span></p><p style="margin:12px 0 0;font-size:16px;line-height:1.5;color:#ffffff;">${k.esc(c.trip?.dates)}</p>`, '28px 36px 32px'), k.gap(26), k.title(undefined, 26), k.intro(), k.box({ bar: '#8f1c2d' }), k.facts('stacked', c.rows || []), k.outro(), k.gap(8), k.cta(), k.foot('left'));
  } },
  grey_file: { name: 'Closed file', about: 'Grey folder with a tab', draw(c) {
    const k = kit(c, { page: '#cfd3da', bare: true, side: 30, ink: '#262b36', text: '#4b5260', soft: '#5d6472', rule: '#d8dce3', tint: '#f3f4f7', btn: '#3a4252', link: '#3a4252' });
    return k.done(`<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td style="padding:13px 24px 11px;background:#ffffff;border-radius:12px 12px 0 0;">${k.logo(false, 130)}</td></tr></table></td></tr>`, `<tr><td style="background:#ffffff;border-radius:0 12px 12px 12px;">${k.table([k.gap(30), k.row(k.label('#b3283b')), k.title(undefined, 30), k.intro(), k.facts('tiles'), k.box({ bar: '#b3283b' }), k.outro(), k.gap(8), k.cta(), k.foot('left')].join(''))}</td></tr>`);
  } },
  short_memo: { name: 'Short memo', about: 'A plain note with a red line', draw(c) {
    const k = kit(c, { page: '#ffffff', bare: true, width: 540, side: 20 });
    return k.done(`<tr><td style="border-top:5px solid #b3283b;">${k.table([k.gap(26), k.row(k.logo(false, 130)), k.gap(26), k.intro(), k.box({ bar: '#b3283b' }), k.facts('plain'), k.outro(), k.gap(8), k.cta({ outline: true }), k.foot('line')].join(''))}</td></tr>`);
  } },
};
