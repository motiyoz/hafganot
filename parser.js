// Turns flyer text (OCR or pasted) into rows. Phones are dropped on purpose.
function lev(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; }
  return p[b.length];
}
const squash = s => norm(s).replace(/ /g, '');
const alike = (a, b) => { a = squash(a); b = squash(b); const m = Math.max(a.length, b.length); return m ? 1 - lev(a, b) / m : 0; };
const full = e => e.name + ' ' + (e.details || '');
function bestMatch(row, list, min = .8) {
  let best = null, top = min;
  for (const e of list) { const s = alike(full(row), full(e)); if (s >= top && (s > top || !best)) { best = e; top = s; } }
  return best;
}
function parseFlyer(text, known, regions) {
  const rows = [], skipped = []; let region = '', date = '';
  for (const raw of text.split('\n')) {
    let s = raw.normalize('NFKD').replace(/[\u0591-\u05c7\u200e\u200f]/g, '').replace(/[\u05f4”“]/g, '"').replace(/[\u05f3’]/g, "'").trim();
    if (!/[א-ת]{2}/.test(s)) continue;
    const time = s.match(/(?:^|[^\d])([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/);
    const head = s.replace(/[^א-ת", ]/g, '').trim();
    if (!time || !/:/.test(time[0])) {
      const d = s.match(/(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?/);
      if (d && !date && +d[2] <= 12 && +d[1] <= 31) { const now = new Date(), y = d[3] ? +d[3] + (d[3].length === 2 ? 2000 : 0) : now.getFullYear(); date = `${y}-${d[2].padStart(2, 0)}-${d[1].padStart(2, 0)}`; continue; }
      const g = regions.find(r => squash(head).includes(squash(r)) || alike(head, r) > .7);
      if (g && head.length < g.length + 8) { region = g; continue; }
    }
    const cut = time && /:/.test(time[0]) ? s.slice(0, time.index) : s.replace(/\d{2,3}-?\d{7}.*$/, '');
    let body = cut.replace(/[^א-ת0-9"'()\/.,\- ]/g, ' ').replace(/\s+/g, ' ').trim();
    body = body.replace(/^(?:(?:[א-ת0-9]|["'.,\-\/()]+) )+/, '').replace(/\)([^)]*)$/, ')').replace(/[\s\/.,\-"']+(?:\d?[ל)(])*$/, '');
    if (!body.includes('(')) body = body.replace(/ ?(?:\d|\d?ל?\)|[^א-ת0-9])+$/, '').replace(/ [א-ת]$/, '');
    const m = body.match(/^([^(]*)\(([^)]*)\)?/);
    const row = { region, city: '', name: (m ? m[1] : body).trim(), details: m ? m[2].trim() : '', time: time && /:/.test(time[0]) ? time[1].padStart(2, '0') + ':' + time[2] : '', contact: '', phone: '', lat: null, lon: null, verified: false, raw: s.replace(/\+?\d[\d-]{7,}\d/g, '').trim() };
    const k = bestMatch(row, known, .78);
    if (!row.time && !k) { skipped.push(row.raw); continue; }
    if (!row.name) { skipped.push(row.raw); continue; }
    if (k) Object.assign(row, { name: k.name, details: k.details, city: k.city, region: k.region, lat: k.lat, lon: k.lon, verified: k.verified });
    rows.push(row);
  }
  return { rows, skipped, date };
}
if (typeof module !== 'undefined') module.exports = { parseFlyer, bestMatch };
