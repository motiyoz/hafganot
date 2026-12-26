let region = '', all = [], ranked = null, showAll = false, day = null;
const off = e => statusOf(e, day) === 'cancelled';
const arrow = () => { const t = document.createElement('template'); t.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 6l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>'; return t.content.firstChild; };
// Places that share a name also show their details, so people can tell them apart
const label = e => e.details && all.filter(x => x.name === e.name).length > 1 ? `${e.name} (${e.details})` : e.name;
const cityOf = e => e.city && !norm(e.name).includes(norm(e.city)) ? e.city : '';
const dist = e => e.route ? `${e.route.km.toFixed(1)} ק"מ` : e.air != null ? `${e.air.toFixed(1)} ק"מ בקו אווירי` : '';

async function share(e) {
  const text = [off(e) ? `בוטל: ${e.name}` : `הפגנה: ${e.name}`, location.href.split('#')[0] + '#' + e.id, e.details, day && dateText(day), e.time && `שעה ${e.time}`, !off(e) && `ניווט: ${wazeUrl(e)}`].filter(Boolean).join('\n');
  if (navigator.share) { try { await navigator.share({ text }); } catch { } }
  else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
function card(e) {
  const info = el('div', { className: 'info', hidden: true },
    el('p', {}, 'שעה: ', el('b', { textContent: e.time || 'טרם פורסמה' })),
    e.details && el('p', { textContent: e.details }),
    e.route && el('p', { textContent: `כ-${Math.round(e.route.min)} דקות נסיעה, ללא עומסים` }),
    e.contact && el('p', { textContent: 'אחראי: ' + e.contact }),
    el('div', { className: 'row' },
      e.phone && el('a', { className: 'btn small', href: 'tel:' + e.phone, textContent: 'חיוג ' + e.phone }),
      el('button', { className: 'btn small', textContent: 'שיתוף', onclick: () => share(e) })));
  const nav = el('div', { className: 'nav', hidden: true },
    el('a', { className: 'btn small', href: wazeUrl(e), target: '_blank', rel: 'noopener', textContent: 'Waze' }),
    el('a', { className: 'btn small', href: googleUrl(e), target: '_blank', rel: 'noopener', textContent: 'Google Maps' }));
  const toggle = (box) => function () { box.hidden = !box.hidden; this.setAttribute('aria-expanded', String(!box.hidden)); };
  const d = dist(e), st = statusOf(e, day);
  return el('article', { className: 'card ' + st, id: e.id },
    st && el('p', { className: 'flag', textContent: (st === 'cancelled' ? 'בוטל' : 'השתנה') + (e.status_note ? ': ' + e.status_note : '') }),
    el('button', { className: 'place', 'aria-expanded': 'false', onclick: toggle(info) }, el('span', {}, label(e), (d || cityOf(e)) && el('small', { textContent: d || cityOf(e) })), arrow()),
    info,
    st !== 'cancelled' && el('button', { className: 'go', 'aria-expanded': 'false', textContent: 'לחץ לניווט', onclick: toggle(nav) }), nav);
}
const grid = l => el('div', { className: 'grid' }, ...l.map(card));
function draw() {
  const box = $('list'); box.replaceChildren();
  $('nearBox').hidden = !ranked; $('tools').hidden = !!ranked;
  $('more').hidden = !ranked || showAll || ranked.length <= 4;
  if (ranked) { const g = grid(showAll ? ranked : ranked.slice(0, 4)); g.classList.add('nearest'); return box.append(g); }
  const q = norm($('q').value), r = region;
  const hit = all.filter(e => (!r || e.region === r) && (!q || norm([query(e), e.name, e.city].join(' ')).includes(q)));
  if (!hit.length) return box.append(el('p', { textContent: all.length ? 'לא נמצאו הפגנות לחיפוש הזה.' : 'עדיין לא פורסמו הפגנות.' }));
  for (const g of new Set(hit.map(e => e.region))) box.append(region ? '' : el('h2', { className: 'region', textContent: g }), grid(hit.filter(e => e.region === g)));
}
async function rank(from, label) {
  const pts = all.filter(hasPoint);
  let routes = null;
  try { routes = await drive(from, pts); } catch { }
  const air = e => airKm(from, e);
  ranked = pts.map(e => ({ ...e, route: routes?.get(e.id), air: routes ? null : air(e) }));
  ranked.sort((a, b) => (a.route?.km ?? a.air ?? 1e9) - (b.route?.km ?? b.air ?? 1e9));
  ranked.push(...all.filter(e => !hasPoint(e)));
  ranked = [...ranked.filter(e => !off(e)), ...ranked.filter(off)];
  showAll = false;
  $('nearTitle').textContent = label;
  $('nearNote').textContent = routes ? 'לפי מרחק נסיעה בכביש.' : 'שירות מרחקי הנסיעה אינו זמין כרגע, ולכן הסדר הוא לפי קו אווירי.';
  $('fromForm').hidden = false;
  $('heroT').textContent = 'חישוב ממקום אחר'; $('heroP').hidden = true;
  draw(); $('nearBox').scrollIntoView({ block: 'start' });
}
function askAddress(why) { $('fromForm').hidden = false; $('from').focus(); say(why); }
$('near').onclick = () => {
  if (!all.length) return say('אין כרגע הפגנות ברשימה');
  if (!navigator.geolocation) return askAddress('הדפדפן אינו תומך במיקום. אפשר להקליד עיר.');
  const b = $('near'); b.disabled = true; b.textContent = 'מחשב מרחקים…';
  const done = () => { b.disabled = false; b.textContent = 'ההפגנה הקרובה אלי'; };
  navigator.geolocation.getCurrentPosition(
    async p => { await rank({ lat: p.coords.latitude, lon: p.coords.longitude }, 'ההפגנות הקרובות אליך'); done(); },
    () => { done(); askAddress('לא התקבלה גישה למיקום. אפשר להקליד עיר או כתובת.'); }, { timeout: 12000, maximumAge: 60000 });
};
$('fromForm').onsubmit = async ev => {
  ev.preventDefault(); const q = $('from').value.trim(); if (!q) return;
  try { const [p] = await geocode(q); if (!p) return say('המקום לא נמצא. נסו לכתוב אחרת.', true); await rank(p, 'הקרובות אל ' + q); }
  catch { say('חיפוש הכתובת אינו זמין כרגע. נסו שוב.', true); }
};
$('more').onclick = () => { showAll = true; draw(); };
$('back').onclick = () => { ranked = null; $('fromForm').hidden = true; $('heroT').textContent = 'איפה מפגינים לידך?'; $('heroP').hidden = false; draw(); };
$('q').oninput = draw;
function chips() {
  $('region').replaceChildren(...['', ...new Set(all.map(e => e.region))].map(r => el('button', { className: 'chip', textContent: r || 'הכול', 'aria-pressed': String(r === region), onclick: () => { region = r; chips(); draw(); $('region').querySelector('[aria-pressed=true]').scrollIntoView({ inline: 'center', block: 'nearest' }); } })));
}
load().then(({ site, events }) => {
  all = events;
  const s = schedule(site); day = s.date;
  $('date').textContent = (day ? dateText(day) + ' · ' : '') + `עודכן ${new Date(site.updated_at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}`;
  $('old').hidden = !(s.over || s.skipped || s.moved);
  if (s.skipped) $('old').textContent = `ב${dateText(s.skipped)} לא יתקיימו הפגנות. המועד הבא: ${dateText(day)}.`;
  if (s.moved) $('old').textContent = `שימו לב: ההפגנות של ${dateText(s.moved)} עברו ל${dateText(day)}.`;
  $('notice').textContent = site.notice; $('notice').hidden = !site.notice;
  chips();
  draw(); openLinked();
}).catch(() => { $('date').textContent = 'הרשימה לא נטענה. בדקו את החיבור ורעננו.'; });

// A shared link ends with the id of one demonstration: show it open
function openLinked() {
  const n = /^#[0-9a-f-]{36}$/.test(location.hash) && $(location.hash.slice(1)); if (!n) return;
  n.querySelector('.place').click(); n.scrollIntoView({ block: 'center' }); n.classList.add('picked');
}
addEventListener('hashchange', openLinked);
