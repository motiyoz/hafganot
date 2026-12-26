const $ = id => document.getElementById(id);
const sb = supabase.createClient(CONFIG.url, CONFIG.key);
// Everything shown on the page goes in as text, never as markup
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids.filter(k => k != null && k !== false));
  return n;
}
const norm = s => (s || '').replace(/יי/g, 'י').replace(/וו/g, 'ו').replace(/["'״׳`().,:\-–/]/g, ' ').replace(/\s+/g, ' ').trim();
const query = e => [e.name.replace(/ת["״]א/, 'תל אביב'), e.details, e.city && !e.name.includes(e.city) ? e.city : ''].filter(Boolean).join(', ');
const hasPoint = e => e.lat != null && e.lon != null;
// A point that no manager confirmed is not used for navigation: the text address is
const wazeUrl = e => 'https://waze.com/ul?' + (e.verified && hasPoint(e) ? `ll=${e.lat}%2C${e.lon}` : 'q=' + encodeURIComponent(query(e))) + '&navigate=yes';
const googleUrl = e => 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + (e.verified && hasPoint(e) ? `${e.lat}%2C${e.lon}` : encodeURIComponent(query(e) + ', ישראל'));
const dateText = d => d ? new Date(d + 'T12:00').toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
// The date to show. Weekly: the next one that is not over, with one week cancelled (skip) or moved (skip + alt)
function schedule(s, now = today()) {
  if (!s.event_date) return { date: null, over: false };
  if (!s.weekly) return { date: s.event_date, over: s.event_date < now };
  let occ = s.event_date; while (occ < now) occ = addDays(occ, 7);
  if (s.skip_date && s.alt_date && s.alt_date >= now && s.skip_date <= occ) return { date: s.alt_date, moved: s.skip_date, base: s.skip_date, over: false };
  if (s.skip_date === occ) return { date: addDays(occ, 7), skipped: s.alt_date ? null : occ, base: occ, over: false };
  return { date: occ, base: occ, over: false };
}
// A mark given for one date ends by itself when that date is over
const statusOf = (e, date) => e.status && (!e.status_date || e.status_date === date) ? e.status : '';
async function load() {
  const [s, e] = await Promise.all([sb.from('site').select('*').single(), sb.from('events').select('*').order('sort')]);
  if (s.error || e.error) throw s.error || e.error;
  return { site: s.data, events: e.data };
}
async function geocode(q) {
  const r = await fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q, format: 'jsonv2', limit: 5, countrycodes: 'il,ps', 'accept-language': 'he' }));
  if (!r.ok) throw Error('geocode');
  return (await r.json()).map(x => ({ lat: +x.lat, lon: +x.lon, label: x.display_name }));
}
function airKm(a, b) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
// Driving distances in batches of 90, because the service takes up to 100 points a call
async function drive(from, list) {
  const res = new Map();
  for (let i = 0; i < list.length; i += 90) {
    const part = list.slice(i, i + 90);
    const pts = [from, ...part].map(p => `${(+p.lon).toFixed(4)},${(+p.lat).toFixed(4)}`).join(';');
    const r = await fetch(`https://router.project-osrm.org/table/v1/driving/${pts}?sources=0&annotations=distance,duration`, { signal: AbortSignal.timeout(12000) });
    const j = await r.json();
    if (j.code !== 'Ok') throw Error('route');
    part.forEach((e, k) => { if (j.distances[0][k + 1] != null) res.set(e.id, { km: j.distances[0][k + 1] / 1000, min: j.durations[0][k + 1] / 60 }); });
  }
  return res;
}
let msgTimer;
function say(text, err) {
  document.querySelector('.msg')?.remove();
  document.body.append(el('div', { className: 'msg' + (err ? ' err' : ''), role: 'status', textContent: text }));
  clearTimeout(msgTimer); msgTimer = setTimeout(() => document.querySelector('.msg')?.remove(), 6000);
}
