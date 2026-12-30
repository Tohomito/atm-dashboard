/* Holiday and event weeks: how ATM's numbers moved in each week that shifts engagement across the industry
   (holidays, late-summer vacations, big industry events), against the four weeks before it.
   Calendar: data/seasonal_weeks.csv (hand-kept, each typical effect named by source and year).
   ATM's figures are worked out here from the daily files, so a week fills in by itself once it has passed. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function parseCSV(t) {
  const rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; } else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; } else if (ch !== '\r') c += ch; }
  if (c || r.length) { r.push(c); rows.push(r); }
  const [h, ...rest] = rows.filter(x => x.length > 1 || x[0] !== '');
  return h ? rest.map(x => Object.fromEntries(h.map((k, i) => [k, x[i] ?? '']))) : [];
}
const get = f => fetch(`data/${f}?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => t ? parseCSV(t) : []).catch(() => []);
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const span = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5) + 1;
const fmtD = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fmtR = (a, b) => a.slice(0, 7) === b.slice(0, 7) ? `${fmtD(a)} to ${+b.slice(8)}` : `${fmtD(a)} to ${fmtD(b)}`;
const yr = d => d.slice(0, 4);
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const int = x => Math.round(x).toLocaleString('en-US');
const n = x => +x || 0;
const BASE = 28; // the comparison: the four weeks before each window
const WEEKS = [7, 14, 21, 28]; // each day in a week is set against the same weekday in each of those four weeks

function chg(now, then) {
  if (now == null || then == null || !then) return '<span class="dim">no data</span>';
  const p = Math.round((now / then - 1) * 100);
  return `<span class="chg ${p > 0 ? 'up' : p < 0 ? 'down' : ''}">${p > 0 ? '+' : ''}${p}%</span>`;
}

async function load() {
  const box = $('seasons-tbl');
  if (!box) return;
  const [cal, liDaily, liPosts, igPosts, ga, sends] = await Promise.all(['seasonal_weeks.csv', 'sm/li_daily.csv', 'sm/li_posts.csv', 'sm/ig_posts.csv', 'ga4/daily.csv', 'newsletter/sends.csv'].map(get));
  const smMeta = await fetch(`data/sm/meta.json?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  // posts LinkedIn lists but the per-post report has not returned yet: they count toward posts a day, with no impressions
  const known = new Set(liPosts.map(p => p.post_id));
  const waiting = (smMeta.li_waiting || []).filter(w => !known.has(w.post_id)).map(w => ({ date: w.created, post_id: w.post_id }));
  const igThrough = smMeta.ig_through || '';
  if (!cal.length) { box.innerHTML = '<p class="dim">The calendar file is missing.</p>'; return; }

  // each source covers its own run of days; a window or its baseline outside that run counts as no data
  const byDay = (rows, k) => Object.fromEntries(rows.filter(r => r[k] !== '' && r[k] != null).map(r => [r.date, n(r[k])]));
  const LI = byDay(liDaily, 'impressions'), GA = byDay(ga, 'sessions_excl_flagged');
  const covered = (M, a, b) => { for (let d = a; d <= b; d = addDays(d, 1)) if (!(d in M)) return false; return true; };
  const days = (a, b) => { const o = []; for (let d = a; d <= b; d = addDays(d, 1)) o.push(d); return o; };
  const lastLI = Object.keys(LI).sort().at(-1) || '', lastGA = Object.keys(GA).sort().at(-1) || '';
  const IGP = igPosts.filter(r => r.type !== 'STORY');
  const firstIG = IGP.map(r => r.date).sort()[0] || '9999', lastIG = IGP.map(r => r.date).sort().at(-1) || '';
  const firstLP = liPosts.map(r => r.date).sort()[0] || '9999';
  const NLS = sends.map(r => ({ date: r.date, del: n(r.delivered), opens: n(r.unique_opens), clicks: n(r.unique_verified_clicks) }));
  const firstNL = NLS.map(r => r.date).sort()[0] || '9999';
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const lastLP = liPosts.map(r => r.date).sort().at(-1) || '', lastNL = NLS.map(r => r.date).sort().at(-1) || '';
  // the same weekdays in the four weeks before: so a long weekend is set against weekends and weekdays in the same mix
  const matched = (M, ds, f) => ds.map(d => f(WEEKS.map(k => M[addDays(d, -k)])));
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

  function measure(w) {
    const a = w.start, b0 = addDays(a, -BASE), b1 = addDays(a, -1);
    const endOf = last => [w.end, last, addDays(today, -1)].sort()[0];
    const o = { w, end: endOf([lastLI, lastGA, lastIG, lastNL].sort().at(-1)) };
    o.partial = o.end < w.end;
    // LinkedIn: impressions a day (against the same weekdays before), posts a day and the typical post
    let e = endOf(lastLI);
    if (e >= a && covered(LI, a, e) && covered(LI, b0, b1)) {
      const ds = days(a, e);
      o.li = [mean(ds.map(d => LI[d])), mean(matched(LI, ds, mean))];
      if (b0 >= firstLP) {
        const inW = liPosts.filter(p => p.date >= a && p.date <= e), inB = liPosts.filter(p => p.date >= b0 && p.date <= b1);
        // while the per-post report lags, posts LinkedIn already lists (with their created dates) fill in posts a day
        const wait = e > lastLP ? waiting.filter(p => p.date >= a && p.date <= e) : [];
        if (e <= lastLP || wait.length || lastLP >= a) { o.liPosts = [(inW.length + wait.length) / ds.length, inB.length / BASE]; o.liWait = wait.length; o.liCount = inW.length + wait.length;
          // LinkedIn dates a scheduled post by the day it was set up, so posts set up just before the week may go live in it
          o.liProvisional = e > lastLP && waiting.some(p => p.date < a && p.date >= addDays(a, -3)); }
        if (inW.length) { o.liPer = [median(inW.map(p => n(p.impressions))), median(inB.map(p => n(p.impressions)))]; o.liN = inW.length; }
        else if (e > lastLP) o.liPerNote = `not in yet: LinkedIn's per-post report runs through ${fmtD(lastLP)}`;
      }
    }
    // Instagram: posts a day and the typical post's reach (no daily account figure to sum)
    e = endOf(lastIG);
    if (e >= a && b0 >= firstIG) {
      const inW = IGP.filter(p => p.date >= a && p.date <= e), inB = IGP.filter(p => p.date >= b0 && p.date <= b1);
      if (inW.length) { o.igPer = [median(inW.map(p => n(p.reach))), median(inB.map(p => n(p.reach)))]; o.igN = inW.length; }
    }
    if (!o.igPer && igThrough && igThrough < a && a > addDays(today, -30)) o.igNote = `not pulled since ${fmtD(igThrough)}: the Instagram connection in Supermetrics has expired`;
    // site: the typical day's sessions, less email visits that look automated; a median, so one send day doesn't swing it
    e = endOf(lastGA);
    if (e >= a && covered(GA, a, e) && covered(GA, b0, b1)) { const ds = days(a, e); o.ga = [median(ds.map(d => GA[d])), median(matched(GA, ds, median))]; }
    // newsletter: click rate of the sends in the window against the sends before
    if (b0 >= firstNL && o.end >= a) {
      const rate = S => { const del = S.reduce((s, r) => s + r.del, 0); return del ? S.reduce((s, r) => s + r.clicks, 0) / del : null; };
      const inW = NLS.filter(r => r.date >= a && r.date <= o.end), inB = NLS.filter(r => r.date >= b0 && r.date <= b1);
      o.nl = { sends: inW.length, before: inB.length, rate: [inW.length ? rate(inW) : null, rate(inB)] };
    }
    return o;
  }

  const past = cal.filter(w => w.start <= today).map(measure).filter(o => o.li || o.ga || o.igPer || o.nl).reverse();
  const ahead = cal.filter(w => w.start > today).slice(0, 6);

  const cell = (pair, f) => pair ? `${chg(pair[0], pair[1])}<br><span class="dim">${f(pair[0])} vs ${f(pair[1])}</span>` : '<span class="dim">no data</span>';
  const perDay = x => x == null ? '—' : x < 10 ? x.toFixed(1) : int(x);
  const pc = x => x == null ? '—' : (x * 100).toFixed(1) + '%';
  const nlCell = o => !o.nl ? '<span class="dim">no data</span>' : !o.nl.sends ? `<span class="dim">no sends${o.partial ? ' yet' : ''}</span>`
    : `${o.nl.rate[1] != null ? `${(o.nl.rate[0] * 100 - o.nl.rate[1] * 100 >= 0 ? '+' : '')}${(o.nl.rate[0] * 100 - o.nl.rate[1] * 100).toFixed(1)} pts` : ''}<br><span class="dim">${pc(o.nl.rate[0])} vs ${pc(o.nl.rate[1])}, ${o.nl.sends} send${o.nl.sends > 1 ? 's' : ''}</span>`;
  const head = '<tr><th>Week</th><th class="num">LinkedIn impressions a day</th><th class="num">LinkedIn posts a day</th><th class="num">Typical LinkedIn post</th><th class="num">Typical Instagram post (reach)</th><th class="num">Site sessions on a typical day</th><th class="num">Newsletter click rate</th></tr>';
  const rows = past.map(o => `<tr><td><b>${esc(o.w.name)} ${yr(o.w.start)}</b><br><span class="dim">${fmtR(o.w.start, o.w.end)}${o.partial ? `, through ${fmtD(o.end)} so far` : ''}</span>${o.w.atm_note ? `<br><span class="sub">${esc(o.w.atm_note)}</span>` : ''}</td>`
    + `<td class="num">${cell(o.li, int)}</td><td class="num">${cell(o.liPosts, perDay)}${o.liWait ? `<br><span class="dim">${o.liWait} still waiting for figures</span>` : ''}${o.liProvisional ? `<br><span class="dim">provisional: posts scheduled ahead may count before the week</span>` : ''}</td><td class="num">${o.liPerNote && !o.liPer ? `<span class="dim">${esc(o.liPerNote)}</span>` : cell(o.liPer, int)}${o.liN != null ? `<br><span class="dim">${o.liN} post${o.liN === 1 ? '' : 's'}</span>` : ''}</td><td class="num">${o.igNote ? `<span class="dim">${esc(o.igNote)}</span>` : cell(o.igPer, int)}${o.igN ? `<br><span class="dim">${o.igN} post${o.igN === 1 ? '' : 's'}</span>` : ''}</td><td class="num">${cell(o.ga, int)}</td><td class="num">${nlCell(o)}</td></tr>`).join('');
  box.innerHTML = `<table>${head}${rows}</table>`;

  // the lede: the latest week, in words
  const L = past[0];
  if (L && L.li) {
    const pct = (p) => p && p[0] != null && p[1] ? Math.round((p[0] / p[1] - 1) * 100) : null;
    const li = pct(L.li), lp = pct(L.liPosts), per = pct(L.liPer);
    let s = `${L.w.name} ${yr(L.w.start)}${L.partial ? ' so far' : ''}: LinkedIn impressions ran ${Math.abs(li)}% ${li < 0 ? 'below' : 'above'} the four weeks before.`;
    if (lp != null && per != null) s += ` ATM posted ${Math.abs(lp)}% ${lp < 0 ? 'less' : 'more'} often, and the typical post drew ${Math.abs(per)}% ${per < 0 ? 'less' : 'more'}, so ${Math.abs(per) >= Math.abs(lp) ? 'most of the change is the audience, not the posting' : 'much of the change is how often ATM posted'}.`;
    else if (L.liProvisional) s += ` LinkedIn shows ${L.liCount} post${L.liCount === 1 ? '' : 's'} in the week so far, against ${L.liPosts[1].toFixed(1)} a day in the four weeks before, but it dates scheduled posts by the day they were set up, so holiday posts scheduled ahead may sit in the days before. How much each post drew isn't in yet (LinkedIn's per-post report runs through ${fmtD(lastLP)}).`;
    else if (lp != null) s += ` ATM posted ${Math.abs(lp)}% ${lp < 0 ? 'less' : 'more'} often than in the four weeks before. How much each post drew isn't in yet (LinkedIn's per-post report runs through ${fmtD(lastLP)}), so it can't yet say how much of the fall is posting less and how much is the audience.`;
    else if (L.partial && lastLP < L.w.start) s += ` Post-by-post figures aren't in yet (LinkedIn lists posts through ${fmtD(lastLP)}), so it can't yet say how much is posting less and how much is the audience.`;
    $('seasons-lede').textContent = s;
  }

  // what is typical, by source; one line per kind of week
  // weeks that share a note (the US long weekends, the industry weeks) share one line
  const groups = new Map();
  for (const w of [...past.map(o => o.w), ...ahead]) { const k = w.typical.replace(/ Dates are .*$/, ''); const g = groups.get(k) || groups.set(k, { names: [], w }).get(k); if (!g.names.includes(w.name)) g.names.push(w.name); }
  const notes = [...groups.values()].map(({ names, w }) => `<li><b>${esc(names.join(', '))}.</b> ${esc(w.typical.replace(/ Dates are .*$/, ''))}${w.source_url && w.kind !== 'industry' ? ` <a href="${esc(w.source_url)}" target="_blank" rel="noopener">${esc(w.source || 'Source')}</a>` : ''}</li>`);
  $('seasons-typical').innerHTML = notes.join('');
  $('seasons-ahead').innerHTML = ahead.length ? ahead.map(w => `<li><b>${esc(w.name)}</b>, ${fmtR(w.start, w.end)}, ${yr(w.end)}${w.kind === 'industry' ? ' (industry week)' : ''}</li>`).join('') : '<li class="dim">Nothing on the calendar.</li>';
  $('seasons-src').textContent = `Source: LinkedIn page analytics (daily, through ${lastLI ? fmtD(lastLI) : '—'}) and Instagram Insights via Supermetrics; GA4 daily sessions (through ${lastGA ? fmtD(lastGA) : '—'}), less email visits that look automated; beehiiv sends. Each day is set against the same weekday in the four weeks before; posts a day and the typical post against all 28 days before.`;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();
