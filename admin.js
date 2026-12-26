let site, events = [], draft = null, me;
const MAIL = u => `${u.trim().toLowerCase()}@managers.hafganot.example.com`;
const FIELDS = ['region', 'city', 'name', 'details', 'time', 'contact', 'phone', 'lat', 'lon', 'verified'];
const clean = e => Object.fromEntries([...(e.id ? ['id'] : []), ...FIELDS].map(k => [k, e[k]]));
const ERR = { bad_code: 'קוד ההפעלה שגוי או שכבר נוצל', bad_input: 'שם המשתמש או הסיסמה אינם תקינים', exists: 'שם המשתמש כבר קיים', max: 'אפשר להגדיר עד 10 מנהלים', self: 'אי אפשר להסיר את עצמך' };
const confirmIt = t => new Promise(r => { const d = $('ask'); $('askT').textContent = t; d.returnValue = 'no'; d.onclose = () => r(d.returnValue === 'yes'); d.showModal(); });
async function api(body) {
  const { data, error } = await sb.functions.invoke('managers', { body });
  if (!error) return data;
  let code; try { code = (await error.context.json()).error; } catch { }
  throw Error(ERR[code] || 'הפעולה נכשלה. נסו שוב.');
}
async function busy(btn, fn) { btn.disabled = true; try { await fn(); } catch (e) { say(e.message || 'הפעולה נכשלה', true); } finally { btn.disabled = false; } }

async function save(list, label, date = site.event_date) {
  const { error } = await sb.rpc('save_events', { p_revision: site.revision, p_date: date || null, p_events: list.map(clean), p_label: label });
  if (error) {
    if (/stale/.test(error.message)) { await refresh(); throw Error('מנהל אחר עדכן בינתיים. הרשימה רועננה, בדקו ונסו שוב.'); }
    throw Error('השמירה נכשלה. בדקו את החיבור ונסו שוב.');
  }
  await refresh(); say('נשמר ומופיע באתר');
}
async function refresh() {
  ({ site, events } = await load());
  $('cDate').value = site.event_date || '';
  drawCurrent();
  if (draft) drawReview();
  const [v, m] = await Promise.all([sb.from('versions').select('id,created_at,label,username').order('id', { ascending: false }), sb.from('managers').select('*').order('created_at')]);
  $('vers').replaceChildren(...(v.data?.length ? v.data.map(x => el('div', { className: 'item' }, el('div', {}, el('strong', { textContent: new Date(x.created_at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) }), el('p', { textContent: `המצב לפני: ${x.label} (${x.username})` })), el('button', { className: 'btn small', textContent: 'שחזור', onclick() { busy(this, () => restore(x)); } }))) : [el('p', { textContent: 'עדיין אין גרסאות קודמות.' })]));
  $('mgrs').replaceChildren(...(m.data || []).map(x => el('div', { className: 'item' }, el('strong', { textContent: x.username }), x.user_id === me ? el('span', { textContent: 'אני' }) : el('button', { className: 'btn small danger', textContent: 'הסרה', onclick() { busy(this, async () => { if (await confirmIt(`להסיר את המנהל ${x.username}?`)) { await api({ action: 'remove', user_id: x.user_id }); await refresh(); } }); } }))));
}
async function restore(x) {
  if (!await confirmIt('לשחזר את הגרסה הזו? המצב הנוכחי יישמר גם הוא.')) return;
  const { data, error } = await sb.from('versions').select('data,event_date').eq('id', x.id).single();
  if (error) throw Error('הגרסה לא נטענה');
  await save(data.data, 'שחזור גרסה', data.event_date);
}
function item(e, tags, buttons, cls = '') {
  return el('div', { className: 'item ' + cls }, el('div', {}, el('strong', { textContent: e.name }), ...tags.map(([c, t]) => el('span', { className: 'tag ' + c, textContent: t })), el('p', { textContent: [e.time || 'חסרה שעה', e.details, e.city, e.region || 'חסר אזור'].filter(Boolean).join(' · ') }), e.raw && el('p', { textContent: 'נקרא מהמסמך: ' + e.raw })), el('div', { className: 'row' }, ...buttons));
}
const b = (t, fn, cls = '') => el('button', { className: 'btn small ' + cls, textContent: t, onclick() { busy(this, fn); } });
const LOC = ['loc', 'לאימות מיקום'];
function drawCurrent() {
  const q = norm($('cq').value), f = $('cf').value;
  const l = events.filter(e => (!f || !e.verified) && (!q || norm(query(e) + ' ' + e.region).includes(q)));
  $('count').textContent = `${l.length} הפגנות`;
  $('cList').replaceChildren(...l.map(e => item(e, e.verified ? [] : [LOC], [
    b('עריכה', () => edit(e, n => save(events.map(x => x.id === e.id ? n : x), 'עריכת ' + e.name))),
    b('מחיקה', async () => { if (await confirmIt(`למחוק את ${e.name}?`)) await save(events.filter(x => x.id !== e.id), 'מחיקת ' + e.name); }, 'danger')])));
}
$('cq').oninput = $('cf').onchange = drawCurrent;
$('add').onclick = () => edit({ region: CONFIG.regions[0], verified: false }, n => save([...events, n], 'הוספת ' + n.name));
$('saveDate').onclick = function () { busy(this, () => save(events, 'שינוי תאריך', $('cDate').value)); };

/* edit window and location check */
let map, pin, onSave, cur;
function setPin(lat, lon, zoom) {
  cur.lat = +(+lat).toFixed(6); cur.lon = +(+lon).toFixed(6);
  if (!pin) { pin = L.marker([lat, lon], { draggable: true }).addTo(map); pin.on('dragend', () => { const p = pin.getLatLng(); moved(p.lat, p.lng); }); } else pin.setLatLng([lat, lon]);
  if (zoom) map.setView([lat, lon], zoom);
  $('eTest').href = wazeUrl({ ...cur, verified: true }); $('eTest').hidden = false;
}
function moved(lat, lon, zoom) { setPin(lat, lon, zoom); $('eOk').checked = false; }
function edit(e, cb) {
  cur = { city: '', name: '', details: '', time: '', contact: '', phone: '', lat: null, lon: null, ...e }; onSave = cb;
  $('eTitle').textContent = e.name ? 'עריכת הפגנה' : 'הפגנה חדשה';
  $('eRegion').replaceChildren(...[...new Set([...CONFIG.regions, ...events.map(x => x.region), cur.region].filter(Boolean))].map(r => el('option', { value: r, textContent: r })));
  $('eRegion').value = cur.region || '';
  for (const k of ['Name', 'City', 'Details', 'Time', 'Contact', 'Phone']) $('e' + k).value = cur[k.toLowerCase()];
  $('eFind').value = e.name ? query(cur) : ''; $('eHits').replaceChildren(); $('eOk').checked = !!cur.verified; $('eTest').hidden = true;
  $('dlg').showModal();
  if (!map) { map = L.map('map'); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map); map.on('click', p => moved(p.latlng.lat, p.latlng.lng)); }
  if (pin) { pin.remove(); pin = null; }
  map.invalidateSize();
  hasPoint(cur) ? setPin(cur.lat, cur.lon, 15) : map.setView([31.8, 35], 8);
}
$('eCancel').onclick = () => $('dlg').close();
$('eFind').onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $('eGo').click(); } };
$('eGo').onclick = function () {
  busy(this, async () => {
    let hits; try { hits = await geocode($('eFind').value); } catch { throw Error('חיפוש המיקום אינו זמין כרגע'); }
    if (!hits.length) throw Error('לא נמצא. נסו שם קצר יותר, או סמנו על המפה.');
    $('eHits').replaceChildren(...hits.map(h => el('button', { type: 'button', className: 'btn small', textContent: h.label, onclick: () => { moved(h.lat, h.lon, 16); $('eHits').replaceChildren(); } })));
  });
};
$('ef').onsubmit = ev => {
  ev.preventDefault();
  busy(ev.submitter, async () => {
    if ($('eOk').checked && !hasPoint(cur)) throw Error('כדי לאשר מיקום צריך לסמן נקודה במפה');
    const n = { ...cur, verified: $('eOk').checked, region: $('eRegion').value };
    for (const k of ['Name', 'City', 'Details', 'Time', 'Contact', 'Phone']) n[k.toLowerCase()] = $('e' + k).value.trim();
    if (!n.region) throw Error('יש לבחור אזור');
    await onSave(n); $('dlg').close();
  });
};

/* flyer update: read, check, publish */
async function ocr(file) {
  if (!window.Tesseract) await new Promise((ok, no) => document.head.append(el('script', { src: 'vendor/tesseract/tesseract.min.js', onload: ok, onerror: no })));
  const base = new URL('vendor/tesseract/', location.href).href;
  const img = await createImageBitmap(file);
  const part = (x, w) => { const z = Math.min(3, 3000 / img.height), c = el('canvas', { width: w * z, height: img.height * z }); c.getContext('2d').drawImage(img, x, 0, w, img.height, 0, 0, c.width, c.height); return c; };
  const wk = await Tesseract.createWorker('heb', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: true });
  try {
    const h = img.width / 2, read = async c => (await wk.recognize(c)).data.text;
    $('prog').textContent = 'קורא את הפלאייר (1 מתוך 3)…'; const right = await read(part(h, h));
    $('prog').textContent = 'קורא את הפלאייר (2 מתוך 3)…'; const left = await read(part(0, h));
    $('prog').textContent = 'קורא את הפלאייר (3 מתוך 3)…'; const whole = await read(part(0, img.width));
    const p = t => parseFlyer(t, events, CONFIG.regions), two = p(right + '\n' + left), one = p(whole);
    const best = two.rows.length >= one.rows.length ? two : one;
    return { ...best, date: one.date || two.date };
  } finally { await wk.terminate(); }
}
function begin(res) {
  if (!res.rows.length) throw Error('לא זוהו הפגנות במסמך. נסו תמונה חדה יותר או הדבקת טקסט.');
  draft = { rows: res.rows, skipped: res.skipped };
  $('rDate').value = res.date || site.event_date || ''; $('mReplace').checked = true;
  $('skipBox').hidden = !res.skipped.length; $('skip').replaceChildren(...res.skipped.map(t => el('li', { textContent: t })));
  drawReview(); $('review').hidden = false; $('review').scrollIntoView();
}
$('file').onchange = async () => {
  const f = $('file').files[0]; if (!f) return;
  $('file').disabled = true; $('prog').textContent = 'טוען את מנוע הקריאה…';
  try { begin(await ocr(f)); $('prog').textContent = ''; } catch (e) { $('prog').textContent = ''; say(e.message || 'קריאת התמונה נכשלה', true); }
  $('file').disabled = false; $('file').value = '';
};
$('readText').onclick = function () { busy(this, async () => begin(parseFlyer($('paste').value, events, CONFIG.regions))); };
// Pair each draft row with one existing demonstration
function plan() {
  const left = [...events], add = $('mAdd').checked;
  const pairs = new Map(), pair = (r, e) => { if (e) { pairs.set(r, e); left.splice(left.indexOf(e), 1); } };
  for (const r of draft.rows) pair(r, bestMatch(r, left, .85));
  // Same place name, one of each left: the same demonstration with other details
  const open = draft.rows.filter(r => !pairs.has(r)), near = (a, c) => alike(a.name, c.name) > .85;
  for (const r of open) { const c = left.filter(e => near(r, e)); if (c.length === 1 && open.filter(x => near(x, c[0])).length === 1) pair(r, c[0]); }
  const rows = draft.rows.map(r => {
    const old = pairs.get(r);
    const out = { ...r, id: old?.id }; if (old) { out.city ||= old.city; if (out.lat == null) { out.lat = old.lat; out.lon = old.lon; } out.contact ||= old.contact; out.phone ||= old.phone; }
    const diff = old && ['name', 'details', 'time', 'region', 'city', 'lat', 'lon'].some(k => (out[k] ?? '') !== (old[k] ?? ''));
    return { src: r, out, state: !old ? 'new' : diff ? 'changed' : 'same', old };
  });
  return { rows, left, final: [...rows.map(x => x.out), ...(add ? left : [])], add };
}
function drawReview() {
  const p = plan(), n = s => p.rows.filter(x => x.state === s).length;
  $('sum').textContent = `חדשות: ${n('new')} · השתנו: ${n('changed')} · ללא שינוי: ${n('same')} · ${p.add ? 'יישארו' : 'יימחקו'}: ${p.left.length}`;
  const T = { new: ['new', 'חדשה'], changed: ['changed', 'השתנתה'], same: ['', 'ללא שינוי'] };
  $('rList').replaceChildren(
    ...p.rows.map(x => item(x.out, [T[x.state], ...(x.out.verified ? [] : [LOC]), ...(x.state === 'changed' && x.old.time !== x.out.time ? [['', `קודם: ${x.old.time || 'ללא שעה'}`]] : [])], [
      b('עריכה', () => edit(x.out, async v => { draft.rows[draft.rows.indexOf(x.src)] = v; drawReview(); })),
      b('מחיקה', async () => { draft.rows.splice(draft.rows.indexOf(x.src), 1); drawReview(); }, 'danger')])),
    ...p.left.map(e => item(e, [p.add ? ['', 'נשארת'] : ['removed', 'תימחק']], p.add ? [] : [b('להשאיר', async () => { draft.rows.push({ ...e }); drawReview(); })], p.add ? '' : 'gone')));
}
$('mReplace').onchange = $('mAdd').onchange = drawReview;
$('rAdd').onclick = () => edit({ region: CONFIG.regions[0] }, async n => { draft.rows.push(n); drawReview(); });
const close = () => { draft = null; $('review').hidden = true; };
$('cancel').onclick = close;
$('publish').onclick = function () {
  busy(this, async () => {
    const p = plan(), bad = p.final.find(e => !e.region);
    if (bad) throw Error(`חסר אזור עבור ${bad.name}. לחצו עריכה והשלימו.`);
    if (!p.final.length) throw Error('הרשימה ריקה');
    const noTime = p.final.filter(e => !e.time).length;
    if (!await confirmIt(`לפרסם ${p.final.length} הפגנות באתר?` + (noTime ? ` שימו לב: ב-${noTime} מהן חסרה שעה.` : ''))) return;
    await save(p.final, p.add ? 'הוספה מפלאייר' : 'החלפה מפלאייר', $('rDate').value); close(); drawCurrent();
  });
};

/* sign-in and managers */
$('login').onsubmit = ev => { ev.preventDefault(); busy(ev.submitter, async () => { const { error } = await sb.auth.signInWithPassword({ email: MAIL($('user').value), password: $('pass').value }); if (error) throw Error(error.status === 400 ? 'שם המשתמש או הסיסמה שגויים' : 'הכניסה נכשלה. נסו שוב.'); $('pass').value = ''; await start(); }); };
$('setup').onsubmit = ev => { ev.preventDefault(); busy(ev.submitter, async () => { const username = $('user1').value.trim(), password = $('pass1').value; await api({ action: 'setup', code: $('code').value.trim(), username, password }); const { error } = await sb.auth.signInWithPassword({ email: MAIL(username), password }); if (error) throw Error('המנהל נוצר. אפשר להיכנס מדף הכניסה.'); history.replaceState(null, '', 'admin.html'); await start(); }); };
$('newMgr').onsubmit = ev => { ev.preventDefault(); busy(ev.submitter, async () => { await api({ action: 'create', username: $('mu').value.trim(), password: $('mp').value }); ev.target.reset(); await refresh(); say('המנהל נוסף'); }); };
$('chPass').onsubmit = ev => { ev.preventDefault(); busy(ev.submitter, async () => { const { error } = await sb.auth.updateUser({ password: $('np').value }); if (error) throw Error('הסיסמה לא הוחלפה'); ev.target.reset(); say('הסיסמה הוחלפה'); }); };
$('logout').onclick = async () => { await sb.auth.signOut(); location.reload(); };
async function start() {
  const { data: { session } } = await sb.auth.getSession(); me = session?.user.id;
  let ok = false;
  if (me) { const { data } = await sb.from('managers').select('user_id').eq('user_id', me); ok = !!data?.length; }
  const setup = !ok && location.hash === '#setup';
  $('login').hidden = ok || setup; $('setup').hidden = !setup; $('app').hidden = $('logout').hidden = !ok;
  if (ok) await refresh();
}
start().catch(() => say('הטעינה נכשלה. רעננו את הדף.', true));
