import { kit, type Theme } from '../parts';

type Themes = Record<string, Theme>;

/* ---------- Login code: the code comes first, everything else is quiet ---------- */

export const loginCode: Themes = {
  room_key: { name: 'Room key', about: 'A key on its tag, code in a soft card', draw(c) {
    const k = kit(c, { page: '#d8caf6', center: true, tint: '#f3eefe' });
    return k.done(k.band('#e8dffc', k.logo(), '26px 24px 8px'), k.pic('keyTag', 165), k.gap(26), k.title('Here is your key', 28), k.intro(), k.code({ size: 40, colour: '#5320ad', radius: 18 }), k.outro(), k.foot());
  } },
  big_code: { name: 'Big code', about: 'Only the code, huge on purple', draw(c) {
    const k = kit(c, { page: '#ffffff', card: '#5b30c4', ink: '#ffffff', text: '#ffffff', soft: '#e6dcff', rule: '#8461d8', link: '#ffffff', center: true, corner: 26, width: 520, side: 30 });
    return k.done(k.gap(34), k.row(k.logo(true, 150)), k.gap(52), k.row(k.small(c.code?.label), undefined, 'text-align:center;'), k.row(k.digits(60, '#ffffff', 'inherit'), '4px 20px 6px', 'text-align:center;'), k.row(k.small(c.code?.note), undefined, 'text-align:center;'), k.gap(48), k.intro(), k.outro(), k.foot());
  } },
  departures: { name: 'Departure board', about: 'Black board with amber letters', draw(c) {
    const k = kit(c, { page: '#e9e9ec', ink: '#15151b', side: 30, tint: '#15151b' });
    const line = (a: string, b: string, big = false) => `<tr><td style="padding:12px 0;border-top:1px solid #3a3a47;font-size:14px;color:#c9c9d6;width:34%;">${a}</td><td align="right" style="padding:12px 0;border-top:1px solid #3a3a47;">${big ? k.digits(36, '#ffc53d') : `<span style="font-family:Consolas,Menlo,monospace;font-size:17px;color:#ffc53d;">${k.esc(b)}</span>`}</td></tr>`;
    return k.done(k.band('#15151b', k.logo(true, 150) + `<div style="height:22px;font-size:0;">&nbsp;</div>` + k.table(line('Going to', 'YOUR ACCOUNT') + line('Code', '', true) + line('Valid', (c.code?.note || '').replace(/^valid /i, '').toUpperCase()) + line('Status', 'WAITING FOR YOU')), '28px 30px 20px'), k.gap(26), k.title(undefined, 24), k.intro(), k.outro(), k.foot('left'));
  } },
  tent: { name: 'Tent at night', about: 'Dark sky, yellow tent, yellow code', draw(c) {
    const k = kit(c, { page: '#070b19', card: '#0c1226', ink: '#ffffff', text: '#d5dbef', soft: '#aab4d1', rule: '#2a3558', link: '#ffcf3f', tint: '#18213f', center: true });
    return k.done(k.band('#121b34', k.logo(true, 160), '28px 24px 0'), k.pic('tentNight', 170, '#121b34'), k.title('Come on in', 30), k.intro(), k.code({ bg: '#18213f', border: '1px solid #2f3c66', colour: '#ffcf3f', size: 40 }), k.outro(), k.foot());
  } },
  stamps: { name: 'Entry stamps', about: 'Cream page with passport stamps', draw(c) {
    const k = kit(c, { page: '#ece2cb', card: '#fbf6ea', rule: '#dccfae', tint: '#fbf6ea', text: '#54493a', soft: '#6f6350', corner: 4 });
    return k.done(k.gap(28), k.row(k.logo(false, 150)), k.pic('entryStamps', 120), k.title(undefined, 26), k.intro(), k.code({ bg: '#fbf6ea', border: '4px double #c4432f', colour: '#c4432f', size: 38, radius: 6 }), k.outro(), k.foot('left'));
  } },
};

/* ---------- Sign-up code: the very first step ---------- */

export const signupCode: Themes = {
  first_steps: { name: 'First steps', about: 'Yellow, with a pair of hiking boots', draw(c) {
    const k = kit(c, { page: '#fff3c9', tint: '#fff6d6', btn: '#1b1036' });
    return k.done(k.band('#ffcf3f', k.logo(false, 160) + k.h1('One step left', 36, '#1b1036', 'padding-top:24px;'), '28px 36px 0'), k.pic('boots', 165, '#ffcf3f'), k.gap(26), k.intro(), k.code({ bg: '#fff6d6', border: '1px solid #f3d36b', size: 38 }), k.outro(), k.foot('left'));
  } },
  new_passport: { name: 'New passport', about: 'Green passport, code printed inside', draw(c) {
    const k = kit(c, { page: '#c3ddd5', ink: '#153c38', text: '#3b5955', soft: '#55716d', rule: '#cfe2dc', link: '#1d6b5a', tint: '#eef7f4', center: true });
    return k.done(k.band('#dfeee9', k.logo(false, 160), '26px 24px 4px'), k.pic('passport', 170), k.gap(26), k.title('Your travel account is almost ready', 26), k.intro(), k.code({ bg: '#1d4d48', border: '1px solid #1d4d48', colour: '#f1c75b', size: 40 }).replace(/color:#55716d/g, 'color:#d7ebe5'), k.outro(), k.foot());
  } },
  trail_sign: { name: 'Trail sign', about: 'Blue sky and a wooden signpost', draw(c) {
    const k = kit(c, { page: '#e6f3fa', bare: true, side: 24, tint: '#ffffff', rule: '#c5dfec', link: '#1f6a86', ink: '#17384a', text: '#3c5a69', soft: '#527080' });
    return k.done(k.row(k.logo(false, 160)), k.gap(18), k.pic('signpost', 170), k.gap(24), k.title('This way to your account', 28), k.intro(), k.code({ bg: '#ffffff', border: '2px solid #4f9a62', colour: '#27603a', size: 38 }), k.outro(), k.foot('left'));
  } },
  backpack: { name: 'Packed bag', about: 'Peach, with a big orange backpack', draw(c) {
    const k = kit(c, { page: '#ffd0b3', link: '#b0431d', tint: '#fff1e9', rule: '#f5d8c8', ink: '#3b1a10', text: '#63443a', soft: '#7d5b4f', center: true, corner: 28 });
    return k.done(k.band('#ffe1cf', k.logo(false, 160), '28px 24px 6px'), k.pic('backpack', 175), k.gap(24), k.title('Bag packed. Code next.', 28), k.code({ bg: '#fff1e9', border: '1px solid #f5c9b2', colour: '#b0431d', size: 40, radius: 20 }), k.intro(), k.outro(), k.foot());
  } },
  three_steps: { name: 'Three steps', about: 'Plain white list, the code is step 2', draw(c) {
    const k = kit(c, { page: '#ffffff', bare: true, width: 560, side: 20 });
    const dot = (n: string, on: boolean, done = false) => `<td width="46" valign="top" style="width:46px;padding:0 0 26px;"><div style="width:32px;height:32px;line-height:32px;border-radius:16px;text-align:center;font-size:15px;font-weight:700;${done ? 'background:#157f46;color:#ffffff;' : on ? 'background:#6d28d9;color:#ffffff;' : 'background:#eeeaf6;color:#6a637c;'}">${n}</div></td>`;
    const step = (n: string, head: string, body: string, on = false, done = false) => `<tr>${dot(n, on, done)}<td valign="top" style="padding:4px 0 26px;"><p style="margin:0 0 4px;font-size:17px;line-height:1.4;font-weight:700;color:${on || done ? '#1b1036' : '#6a637c'};">${head}</p>${body}</td></tr>`;
    return k.done(k.row(k.logo(false, 150)), k.gap(34), k.title(undefined, 30), k.intro(), k.gap(14),
      k.row(k.table(step('&#10003;', 'Your details', k.small('Done'), false, true) + step('2', 'Enter this code', `<div style="padding:6px 0 4px;">${k.digits(38, '#6d28d9')}</div>${k.small(c.code?.note)}`, true) + step('3', 'Pick your first trip', k.small('Right after this')))), k.outro(), k.foot('left'));
  } },
};

/* ---------- Security code: calm and serious ---------- */

export const securityCode: Themes = {
  padlock: { name: 'Padlock', about: 'Steel blue with a big lock', draw(c) {
    const k = kit(c, { page: '#cbd9e8', ink: '#17304a', text: '#40566c', soft: '#566b80', rule: '#d9e3ed', link: '#22609a', tint: '#eef3f8', center: true });
    return k.done(k.band('#e4ecf4', k.logo(false, 160), '26px 24px 4px'), k.pic('padlock', 160), k.gap(26), k.title(undefined, 26), k.intro(), k.code({ bg: '#22405f', border: '1px solid #22405f', colour: '#ffffff', size: 38 }).replace(/color:#566b80/g, 'color:#d3e0ec'), k.outro(), k.foot());
  } },
  side_bar: { name: 'Short note', about: 'Small white slip with a purple edge', draw(c) {
    const k = kit(c, { page: '#efedf4', width: 460, side: 28, corner: 6 });
    return k.done(`<tr><td style="border-left:8px solid #6d28d9;">${k.table([k.gap(26), k.row(k.logo(false, 130)), k.gap(24), k.title(undefined, 23), k.row(k.digits(42, '#1b1036', 'inherit'), '8px 28px 2px'), k.row(k.small(c.code?.note), '0 28px 18px'), k.intro(), k.outro(), k.foot('line')].join(''))}</td></tr>`);
  } },
  locker: { name: 'Your locker', about: 'Yellow lockers, one of them is yours', draw(c) {
    const k = kit(c, { page: '#ffe9ad', tint: '#fff8e3', rule: '#f0ddab', text: '#5a4a2a', soft: '#73613b' });
    return k.done(k.pic('lockers', 135), k.gap(26), k.row(k.pair(k.logo(false, 150), k.label('#8a5a00', 'Security code'))), k.gap(24), k.title(undefined, 27), k.code({ bg: '#fff8e3', border: '2px dashed #e0ac3c', colour: '#5320ad', size: 38 }), k.intro(), k.outro(), k.foot('left'));
  } },
  check_post: { name: 'Check post', about: 'A mountain check post with its barrier up', draw(c) {
    const k = kit(c, { page: '#b4c8ba', ink: '#24352b', text: '#495a50', soft: '#5b6c62', rule: '#dbe5de', link: '#a23b2a', corner: 8 });
    return k.done(k.band('#d3dfd6', k.pair(k.logo(false, 160), k.label('#24352b', 'Security check')), '26px 36px 0'), k.pic('checkpost', 165), k.gap(26), k.title('Quick check, then you can pass', 27), k.intro(), k.code({ bg: '#ffffff', border: '3px solid #cf3f2e', colour: '#24352b', size: 38, radius: 8 }), k.outro(), k.foot());
  } },
  two_halves: { name: 'Two halves', about: 'Code on the dark side, words on the light side', draw(c) {
    const k = kit(c, { page: '#ddd8ea', width: 620, side: 26, corner: 20 });
    return k.done(`<tr><td class="stack" width="44%" valign="middle" align="center" bgcolor="#21124d" style="${k.fill('#21124d')}padding:44px 18px;">${k.logo(true, 150, true)}<div style="height:34px;font-size:0;">&nbsp;</div>${k.small(c.code?.label, '#d9ccf7')}<div style="padding:6px 0 8px;">${k.digits(36, '#ffcf3f')}</div>${k.small(c.code?.note, '#d9ccf7')}</td><td class="stack" valign="middle">${k.table([k.gap(30), k.title(undefined, 24), k.intro(), k.outro(), k.foot('line')].join(''))}</td></tr>`);
  } },
};

/* ---------- Forgot password: finding the way back ---------- */

export const passwordReset: Themes = {
  compass: { name: 'Compass', about: 'Deep green with a brass compass', draw(c) {
    const k = kit(c, { page: '#0a3636', card: '#0f4a4a', ink: '#ffffff', text: '#d9ebe8', soft: '#b1d0cc', rule: '#2b6b6a', link: '#f0c86c', btn: '#f0c86c', btnText: '#12302f', center: true });
    return k.done(k.gap(28), k.row(k.logo(true, 160)), k.gap(16), k.pic('compass', 165), k.gap(22), k.title('Find your way back in', 30), k.intro(), k.cta(), k.outro(), k.foot());
  } },
  lost_key: { name: 'Key on the trail', about: 'Warm sand with a found key', draw(c) {
    const k = kit(c, { page: '#ead3a6', card: '#fffaf0', rule: '#ecdcb9', text: '#5c4a2e', soft: '#75623f', ink: '#38270f' });
    return k.done(k.band('#f6e7cd', k.pair(k.logo(false, 160), k.label('#75521c', 'New password')), '26px 36px 0'), k.pic('keyTrail', 155), k.gap(28), k.title('Lost your key? Here is a new one', 27), k.intro(), k.cta(), k.outro(), k.foot('left'));
  } },
  bridge: { name: 'Rope bridge', about: 'Orange dusk, a bridge to the other side', draw(c) {
    const k = kit(c, { page: '#5a2b62', card: '#fff7f1', rule: '#f2d9ca', link: '#8a3b6d', btn: '#5a2b62', ink: '#3b1a45', text: '#5e4560', soft: '#765b78', center: true, corner: 24 });
    return k.done(k.band('#f8b98a', k.logo(false, 170), '30px 24px 6px'), k.pic('bridge', 170), k.gap(28), k.title('One bridge to cross', 28), k.intro(), k.cta({ radius: 99 }), k.outro(), k.foot());
  } },
  torch: { name: 'Torch', about: 'A torch finds the key in the dark', draw(c) {
    const k = kit(c, { page: '#16131f', bare: true, side: 24, ink: '#ffffff', text: '#d9d4e6', soft: '#b3adc6', rule: '#3b354d', link: '#ffe08a', btn: '#ffcf3f', btnText: '#1b1036' });
    return k.done(k.row(k.logo(true, 160)), k.gap(26), k.pic('torch', 160), k.gap(28), k.title('Found it', 34), k.intro(), k.cta(), k.outro(), k.foot('left'));
  } },
  one_button: { name: 'One button', about: 'White and simple, the button is the design', draw(c) {
    const k = kit(c, { page: '#ffffff', bare: true, width: 480, side: 16, center: true });
    return k.done(k.gap(16), k.row(k.logo(false, 150)), k.gap(56), k.title(undefined, 34), k.intro(), k.gap(10), k.row(k.button(c.cta?.label || '', c.cta?.url || '', { full: true, radius: 16 }).replace('padding:15px 30px', 'padding:24px 30px').replace('font-size:16px;line-height:1.25', 'font-size:20px;line-height:1.25'), '4px 16px 24px'), k.outro(), k.gap(24), k.foot());
  } },
};

/* ---------- Welcome: the happiest one ---------- */

export const welcome: Themes = {
  road_trip: { name: 'Road trip', about: 'A loaded van in the evening sun', draw(c) {
    const k = kit(c, { page: '#ffedd2', tint: '#fff6ea', rule: '#f3dfc2', link: '#b4481f', btn: '#d2542c', ink: '#3a1f33', text: '#5d4657', soft: '#74596c' });
    return k.done(k.band('#ffd9a0', k.logo(false, 180) + k.h1(c.title, 38, '#3a1f33', 'padding-top:22px;'), '30px 36px 0'), k.pic('van', 185, '#ffd9a0'), k.gap(28), k.intro(), k.cta(), k.box({ bg: '#fff6ea' }), k.facts('lines'), k.outro(), k.foot('left'));
  } },
  prayer_flags: { name: 'Prayer flags', about: 'Blue sky, snow peaks and mountain flags', draw(c) {
    const k = kit(c, { page: '#cfe8f7', link: '#1f64a0', btn: '#1f64a0', ink: '#1c2c5e', text: '#435177', soft: '#566488', rule: '#dbe7f2', tint: '#f0f7fc', center: true, corner: 0 });
    const cols = ['#3a78c9', '#e9eef5', '#d8423c', '#2f9a5a', '#ffcf3f'];
    return k.done(k.pic('flags', 190), k.gap(16), k.row(k.logo(false, 190)), k.gap(24), k.title(c.title, 32), k.intro(), k.cta(), k.facts('panel'), k.box({ bar: '#d8423c' }), k.outro(), k.foot(), `<tr><td>${k.table(`<tr>${cols.map((x) => `<td width="20%" style="height:10px;line-height:10px;font-size:0;background:${x};">&nbsp;</td>`).join('')}</tr>`)}</td></tr>`);
  } },
  campfire: { name: 'Campfire', about: 'Your new crew around a fire at night', draw(c) {
    const k = kit(c, { page: '#0b0720', card: '#100b2b', ink: '#ffffff', text: '#ddd6f3', soft: '#b8aedb', rule: '#352b63', link: '#ffcf3f', btn: '#ff8a3c', btnText: '#1a0f05', tint: '#1d1645', center: true });
    return k.done(k.band('#1a1440', k.logo(true, 180), '30px 24px 6px'), k.pic('campfire', 185, '#1a1440'), k.gap(22), k.title(c.title, 32), k.say('There is a place by the fire for you.'), k.intro(), k.cta({ radius: 99 }), k.box({ bg: '#1d1645' }), k.facts('panel'), k.outro(), k.foot());
  } },
  postcard: { name: 'Postcard', about: 'Cream card with a stamp and airmail edge', draw(c) {
    const k = kit(c, { page: '#e6dcc4', card: '#fffdf7', rule: '#e2d7bd', text: '#564c3b', soft: '#706551', corner: 3 });
    return k.done(k.pic('airmail', 10), k.row(k.table(`<tr><td valign="top" style="padding-top:12px;">${k.logo(false, 170)}</td><td class="stamp" width="150" align="right" style="width:150px;">${k.image('airStamp', 150, 120)}</td></tr>`), '20px 24px 6px 36px'),
      k.row(k.table(`<tr><td class="stack flush" valign="top" width="56%" style="padding:0 22px 16px 0;">${k.h1(c.title, 27)}<div style="height:12px;font-size:0;">&nbsp;</div>${k.p(k.rich(c.intro || ''))}</td><td class="stack flush" valign="top" style="padding:0 0 16px 22px;border-left:1px solid #d8cba9;">${k.list(k.tripRows().concat(c.rows || []), 'stacked')}</td></tr>`)),
      k.box({ bar: '#d8483a' }), k.cta({ outline: true }), k.outro(), k.foot('left'), k.pic('airmail', 10));
  } },
  starter_kit: { name: 'Starter kit', about: 'Three things to do first, each with a picture', draw(c) {
    const k = kit(c, { page: '#f1f4ec', ink: '#1f3326', text: '#48594d', soft: '#5c6d61', rule: '#dde5d8', link: '#23714a', btn: '#23714a', tint: '#f3f7f0' });
    const pics = ['iMap', 'iSeat', 'iGift'] as const;
    return k.done(k.gap(30), k.row(k.logo(false, 150)), k.gap(30), k.title(c.title, 32), k.intro(), k.gap(6),
      k.row(k.table((c.box?.lines || []).map((l, i) => `<tr><td width="76" valign="middle" style="width:76px;padding:9px 0;">${k.image(pics[i] || 'iMap', 60, 60)}</td><td valign="middle" style="padding:9px 0;font-size:16px;line-height:1.5;color:#1f3326;">${k.rich(l)}</td></tr>`).join('')), '4px 36px 22px'), k.cta({ full: true }), k.facts('tiles'), k.outro(), k.foot());
  } },
};
