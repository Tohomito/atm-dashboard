/* Video section: how far people watch each episode on atm.media (Vimeo export) and how visitors move
   through the episode pages (GA4). Data: data/video/ (tools/video.py, loaded once a month). */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const C = window.ATMChart;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const int = x => Math.round(+x || 0).toLocaleString('en-US');
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = m => `${MON[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const dur = s => { s = Math.round(+s || 0); return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`; };

function parseCSV(t) {
  const rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; } else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; } else if (ch !== '\r') c += ch; }
  if (c || r.length) { r.push(c); rows.push(r); }
  const [h, ...rest] = rows.filter(x => x.length > 1 || x[0] !== '');
  return h ? rest.map(x => Object.fromEntries(h.map((k, i) => [k, x[i] ?? '']))) : [];
}
const fmtD = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const get = f => fetch(`data/${f}?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => t ? parseCSV(t) : []).catch(() => []);

// a readable name for an episode page from its address
const pageName = p => {
  let s = decodeURIComponent(p.replace(/^\/episodes\//, '')).replace(/-\|-/g, ' | ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const where = p => p === '/' ? 'Home page' : p.startsWith('/episodes/') ? 'Another episode' : p.startsWith('/collections') ? 'Collections' : p.startsWith('/vote') || p.startsWith('/momentawards') ? 'Moment Awards' : p.startsWith('/about') || p.startsWith('/contact') ? 'About or contact' : 'Other pages';

async function load() {
  const sec = $('video');
  if (!sec) return;
  const [videos, pages, journeys, companies, arrivals, benchRows] = await Promise.all(['video/videos.csv', 'video/pages.csv', 'video/journeys.csv', 'companies.csv', 'video/arrivals.csv', 'video/benchmarks.csv'].map(get));
  const B = Object.fromEntries(benchRows.map(r => [r.key, r]));
  /* email visits that look automated (data/ga4/email_flags.csv): security scanners opening every link as mail arrives.
     They come out of each episode page's email visits for the month, and the lede says how many and the probable source. */
  const [flagsAll, autoSrc] = await Promise.all(['ga4/email_flags.csv', 'ga4/email_sources.csv'].map(get));
  const autoBy = {};
  flagsAll.filter(r => r.landing_page.startsWith('/episodes/')).forEach(r => { const k = r.date.slice(0, 7) + ' ' + r.landing_page, a = autoBy[k] ??= { n: 0, t: 0 }; a.n += +r.sessions; a.t += +r.sessions * (+r.avg_secs || 0); });
  pages.forEach(p => { const a = autoBy[p.month + ' ' + p.page]; if (!a) return;
    const n = Math.min(a.n, +p.sessions_email || 0), rest = (+p.sessions_email || 0) - n;
    p.secs_email = rest ? String(Math.max(0, ((+p.sessions_email) * (+p.secs_email || 0) - a.t * n / a.n) / rest)) : '0';
    p.sessions_email = String(rest); p.auto = n; });
  if (!videos.length || !pages.length) { sec.hidden = true; return; }
  const months = [...new Set(pages.map(r => r.month))].sort();
  const industryOf = {};
  companies.forEach(c => { if (c.name) industryOf[c.name.toLowerCase()] = c.industry; if (c.partner) industryOf[c.partner.toLowerCase()] ??= c.industry; });
  const state = { month: months[months.length - 1], by: 'program', prog: 'all' };

  if (months.length > 1) {
    $('v-month').innerHTML = months.map(m => `<button type="button" data-v="${m}" aria-pressed="${m === state.month}">${MON[+m.slice(5, 7) - 1].slice(0, 3)} ${m.slice(2, 4)}</button>`).join('');
    $('v-month').hidden = false;
  }
  const seg = (id, key) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    state[key] = b.dataset.v; $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); draw(); });
  seg('v-month', 'month'); seg('v-by', 'by');
  $('v-prog').addEventListener('change', e => { state.prog = e.target.value; draw(); });

  function draw() {
    const m = state.month;
    const vid = Object.fromEntries(videos.filter(v => v.month === m).map(v => [v.video_id, v]));
    const pg = pages.filter(p => p.month === m);
    // one row per video: when two page addresses share a video, keep the one with more views
    const seen = new Set();
    const ep = pg.filter(p => p.video_id && vid[p.video_id]).sort((a, b) => b.views - a.views).filter(p => !seen.has(p.video_id) && seen.add(p.video_id)).map(p => {
      const v = vid[p.video_id], ind = p.company ? (industryOf[p.company.toLowerCase()] || '') : '';
      return { ...p, v, plays: +v.views, fin: +v.finishes, pct: +v.avg_pct, secs: +v.avg_time_s, time: +v.time_s,
        visits: +p.sessions_other, program: p.program || 'Untagged', industry: ind || (p.company ? 'Other' : 'Untagged') };
    });
    const plays = ep.reduce((a, e) => a + e.plays, 0), fin = ep.reduce((a, e) => a + e.fin, 0), time = ep.reduce((a, e) => a + e.time, 0);
    const wpct = plays ? Math.round(ep.reduce((a, e) => a + e.pct * e.plays, 0) / plays) : 0;
    const views = pg.reduce((a, p) => a + +p.views, 0);
    const sE = pg.reduce((a, p) => a + +p.sessions_email, 0), sO = pg.reduce((a, p) => a + +p.sessions_other, 0);
    const avg = k => { const s = pg.reduce((a, p) => a + +p['sessions_' + k], 0); return s ? pg.reduce((a, p) => a + (+p['sessions_' + k]) * (+p['secs_' + k] || 0), 0) / s : 0; };
    const onward = pg.reduce((a, p) => a + +p.onward, 0), onEp = pg.reduce((a, p) => a + +p.onward_episode, 0);
    const other = Object.values(vid).filter(v => v.kind === 'other'), otherPlays = other.reduce((a, v) => a + +v.views, 0);
    const allPlays = Object.values(vid).reduce((a, v) => a + +v.views, 0);
    const M = monthName(m);
    const autoN = pg.reduce((a, p) => a + (p.auto || 0), 0);
    const autoNote = autoN ? ` ${int(autoN)} email visits to episode pages that look automated (mail scanners opening every link, about a second each) are left out` +
      (() => { const ns = autoSrc.filter(r => r.from.slice(0, 7) <= m && r.to.slice(0, 7) >= m); return ns.length ? `; probable source: ${ns.map(r => `${r.probable_source}, ${fmtD(r.from)}${r.to !== r.from ? ` to ${fmtD(r.to)}` : ''}`).join('; ')}.` : '.'; })() : '';

    $('v-title').textContent = `Video on atm.media, ${M}`;
    $('v-lede').textContent = `Episode videos were played ${int(plays)} times in ${M}, and viewers watched ${wpct}% of each video on average. ` +
      `${pct(fin, plays)}% of plays reached the end. Visits that began on an episode page from social, search and direct links lasted ${dur(avg('other'))} on average. ` +
      `Email visits are left out of visit length: most are mail security software opening links, not readers, so the newsletter is judged on beehiiv verified clicks. Few visitors went on to another page: ${int(onward)} moves for ${int(views)} episode page views.` + autoNote;

    $('v-tiles').innerHTML = [
      ['Episode plays', int(plays), `${ep.length} episode videos, Vimeo`],
      ['Watched on average', wpct + '%', 'of each video, weighted by plays'],
      ['Plays that finished', pct(fin, plays) + '%', `${int(fin)} finishes`],
      ['Hours watched', (time / 3600).toFixed(1), 'episode videos only'],
      ['Visits from email links', pct(sE, sE + sO) + '%', `of ${int(sE + sO)} visits that began on an episode page`],
      ['Moves to another page', (100 * onward / (views || 1)).toFixed(1), `per 100 episode page views; ${int(onEp)} to another episode`],
    ].map(([k, v, d]) => `<div class="tile"><span class="k">${k}</span><span class="v">${v}</span><span class="d">${d}</span></div>`).join('');

    // program filter
    const progs = [...new Set(ep.map(e => e.program))].sort((a, b) => a === 'Untagged' ? 1 : b === 'Untagged' ? -1 : a.localeCompare(b));
    if (!progs.includes(state.prog)) state.prog = 'all';
    $('v-prog').innerHTML = `<option value="all">All programs</option>` + progs.map(p => `<option value="${esc(p)}"${p === state.prog ? ' selected' : ''}>${esc(p)}</option>`).join('');

    // episode table
    const rows = ep.filter(e => state.prog === 'all' || e.program === state.prog).filter(e => e.plays >= 3).sort((a, b) => b.plays - a.plays);
    $('v-table').innerHTML = `<thead><tr><th>Episode</th><th>Program and guest</th><th class="num">Visits*</th><th class="num">Plays</th><th class="num">Watched</th><th class="num">Avg. time</th><th class="num">Finished</th></tr></thead><tbody>` +
      rows.map(e => `<tr><td><a href="https://www.atm.media${esc(e.page)}" target="_blank" rel="noopener">${esc(e.v.title || pageName(e.page))}</a></td>` +
        `<td>${esc(e.program)}${e.guest || e.company ? `<br><span class="dim">${esc([e.guest, e.company].filter(Boolean).join(', '))}</span>` : ''}</td>` +
        `<td class="num">${int(e.visits)}</td><td class="num">${int(e.plays)}</td><td class="num">${e.pct}%</td><td class="num">${dur(e.secs)}</td><td class="num">${pct(e.fin, e.plays)}%</td></tr>`).join('') +
      (rows.length ? '' : `<tr><td colspan="7" class="dim">No episode video in this program had 3 or more plays in ${M}.</td></tr>`) + '</tbody>';

    // watch-through by program or industry
    const groups = {};
    ep.forEach(e => { const k = state.by === 'industry' ? e.industry : e.program; const g = groups[k] ??= { plays: 0, w: 0, fin: 0, n: 0 }; g.plays += e.plays; g.w += e.pct * e.plays; g.fin += e.fin; g.n++; });
    const gl = Object.entries(groups).filter(([, g]) => g.plays >= 5).map(([k, g]) => ({ k, ...g, avg: g.w / g.plays })).sort((a, b) => b.avg - a.avg);
    $('v-groups').innerHTML = '';
    const benchBar = B.watch_2_10 ? [{ label: `Benchmark, ${B.watch_2_10.source.replace(' business video data', '')} ${B.watch_2_10.year}`, value: +B.watch_2_10.value, color: 'var(--muted)', src: `${B.watch_2_10.label}, ${B.watch_2_10.source} (${B.watch_2_10.year})` }] : [];
    if (gl.length) C.hbar('v-groups', gl.map(g => ({ label: `${g.k} (${g.plays} plays)`, value: Math.round(g.avg), src: `${g.n} episode video${g.n > 1 ? 's' : ''}, ${int(g.plays)} plays, ${pct(g.fin, g.plays)}% finished` })).concat(benchBar),
      { fmt: v => v + '%', labW: 280, rowH: 28, max: 100, aria: `Average share of each video watched, by ${state.by}, ${M}`,
      });
    $('v-groups-sub').textContent = `Average share of each video watched, weighted by plays, ${M}. Groups with fewer than 5 plays are left out.` +
      (B.watch_2_10 ? ` The grey bar is the ${B.watch_2_10.value}% benchmark for business videos of 2 to 10 minutes (${B.watch_2_10.source}, ${B.watch_2_10.year}).` : '');

    // benchmarks
    const arr = Object.fromEntries(arrivals.filter(a => a.month === m).map(a => [a.channel, a]));
    const ppv = ch => arr[ch] && +arr[ch].sessions ? (+arr[ch].views / +arr[ch].sessions) : null;
    const brow = (key, atm, fmt, atmNote) => { const b = B[key]; if (!b || atm == null) return '';
      const bv = +b.value, gap = atm / bv;
      const [word, col] = gap >= 1.1 ? ['Above', 'var(--goodtext)'] : gap >= 0.9 ? ['About level', 'var(--ink2)'] : gap >= 0.75 ? ['Below', 'var(--vb-amber)'] : ['Well below', 'var(--crit)'];
      const dot = `<span aria-hidden="true" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${col};margin-right:6px"></span>`;
      return `<tr><td>${esc(b.label)}${atmNote ? `<br><span class="dim">${esc(atmNote)}</span>` : ''}</td><td class="num" style="color:${col};font-weight:700">${fmt(atm)}</td><td class="num">${fmt(bv)}</td><td style="color:${col};font-weight:600;white-space:nowrap">${dot}${word}</td></tr>`; };
    const pagesFmt = v => (+v).toFixed(2).replace(/0$/, '');
    $('v-bench').innerHTML = `<thead><tr><th>Measure</th><th class="num">ATM</th><th class="num">Benchmark</th><th></th></tr></thead><tbody>` +
      brow('watch_2_10', wpct, v => Math.round(v) + '%', 'Episode videos, weighted by plays') +
      brow('pages_social', ppv('Organic Social'), pagesFmt, 'Visits that began on an episode page') +
      brow('pages_direct', ppv('Direct'), pagesFmt, 'Visits that began on an episode page') +
      brow('internal_share', 100 * onward / (views || 1), v => (+v).toFixed(1) + '%', 'ATM: moves on from episode pages per 100 episode page views, a narrower measure') + '</tbody>';
    $('v-bench-sub').textContent = `${M}. Green: 10% or more above the benchmark. Grey: within 10%. Amber: 10% to 25% below. Red: more than 25% below. None of these benchmarks is specific to B2B media publishers, so read them as a rough guide.`;
    const srcs = [...new Map(benchRows.map(r => [r.source, r])).values()];
    $('v-bench-src').innerHTML = 'Sources: ' + srcs.map(r => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.source)} (${esc(r.year)})</a>`).join('; ') + '. ATM: Vimeo video report and GA4.';

    // arrivals
    $('v-arrive').innerHTML = '';
    // counts, not visit length: email visit length is mostly mail scanners, so it is no longer shown
    C.hbar('v-arrive', [{ label: 'Email links, flagged as automated', value: autoN, src: 'Email visits the dashboard flags as mail scanners (data/ga4/email_flags.csv)' },
      { label: 'Email links, not flagged', value: sE, src: 'Other email visits; many are still likely scanners below the flag threshold' },
      { label: `Social, search, direct (${dur(avg('other'))} a visit)`, value: sO, src: 'Sessions that began on an episode page, from every other source' }],
      { fmt: v => int(v), labW: 300, rowH: 32, aria: `Visits that began on an episode page, by how visitors arrived, ${M}` });

    // where visitors go next
    const titleOf = {}; pg.forEach(p => { if (p.video_id && vid[p.video_id]) titleOf[p.page] = vid[p.video_id].title; });
    const nameOf = p => titleOf[p] || pageName(p);
    const jm = journeys.filter(j => j.month === m && j.from.startsWith('/episodes/'));
    const dest = {};
    jm.forEach(j => { const k = where(j.to); dest[k] = (dest[k] || 0) + +j.views; });
    const top = jm.filter(j => j.to.startsWith('/episodes/')).sort((a, b) => b.views - a.views).slice(0, 6);
    $('v-next').innerHTML = `<table class="mini"><tbody>` + Object.entries(dest).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${k}</td><td class="num">${int(v)}</td></tr>`).join('') + `</tbody></table>` +
      (top.length ? `<p class="sub" style="margin-top:12px">Most common moves from one episode to another</p><table class="mini"><tbody>` +
        top.map(j => `<tr><td>${esc(nameOf(j.from))} → ${esc(nameOf(j.to))}</td><td class="num">${int(j.views)}</td></tr>`).join('') + `</tbody></table>` : '');
    $('v-next-sub').textContent = `Page views whose previous page was an episode page, ${M}. Reloads of the same page are left out.`;

    $('v-other').textContent = `Episode videos are those linked to an episode page. The other ${int(otherPlays)} of ${int(allPlays)} Vimeo plays in ${M} (${pct(otherPlays, allPlays)}%) were review copies, social cuts, teasers and raw footage, which include the team's own review plays, so they are left out of these figures. The section updates once a month, after the month closes, from Vimeo's video report joined to GA4 figures for the episode pages.`;
  }
  draw();
}
/* social video: how much of each LinkedIn video people watch (average time watched ÷ length) and, on Instagram Reels,
   the average watch time and the share who swipe away in the first three seconds. Neither platform reports completions.
   Data: data/sm/li_video.csv and data/sm/ig_reels.csv, from the daily pull. */
async function social() {
  if (!$('sv-tbl')) return;
  const [LV, IR] = await Promise.all(['sm/li_video.csv', 'sm/ig_reels.csv'].map(get));
  const S = await (window.ATMDailyReady || Promise.resolve(null));
  const posts = S && S.POSTS ? S.POSTS : [];
  const liPost = id => posts.find(p => p.id === 'li:' + id), igPost = sc => posts.find(p => p.ch === 'Instagram' && (p.url || '').includes(sc));
  const med = a => { a = a.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const mdy = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const label = p => p ? (p.subject || p.person || String(p.title || '').slice(0, 60)) : '';
  // only videos that match a published post in the post data are shown: LinkedIn dates a video by its upload, which can
  // come days before the post goes live (or the post may not be published at all), and the post data gives the real date
  const liAll = LV.map(r => { const v = +r.views_3s, d = +r.duration_s, w = v ? +r.watched_ms / v / 1000 : null, p = liPost(r.post_id);
    return { p, up: r.date, date: p ? p.date : r.date, who: label(p), title: p ? p.title : '', url: `https://www.linkedin.com/feed/update/urn:li:ugcPost:${r.post_id}/`, len: d, views: v, watch: w, share: w != null && d ? Math.min(100, w / d * 100) : null }; });
  const li = liAll.filter(r => r.p), liOut = liAll.filter(r => !r.p);
  const igAll = IR.map(r => { const p = igPost(r.shortcode);
    return { p, date: r.date, who: label(p), title: p ? p.title : '', url: `https://www.instagram.com/reel/${r.shortcode}/`, views: +r.views, watch: +r.avg_watch_s, skip: +r.skip_rate }; });
  const ig = igAll.filter(r => r.p), igOut = igAll.filter(r => !r.p);
  const span = L => [L.reduce((m, r) => r.date < m ? r.date : m, '9999'), L.reduce((m, r) => r.date > m ? r.date : m, '')];
  // LinkedIn by length: the share watched falls as videos get longer
  const BANDS = [[0, 30, 'Under 30 s'], [30, 60, '30 to 60 s'], [60, 90, '60 to 90 s'], [90, 1e9, '90 s or longer']];
  const solid = li.filter(r => r.views >= 100);
  const bands = BANDS.map(([a, b, n]) => { const g = solid.filter(r => r.len >= a && r.len < b); return { n, k: g.length, m: med(g.map(r => r.share)) }; }).filter(x => x.k);
  let ch = 'LinkedIn';
  const draw = () => {
    const tiles = ch === 'LinkedIn'
      ? bands.map(b => `<div class="tile"><div class="v mono">${Math.round(b.m)}%</div><div class="k">${esc(b.n)}</div><div class="d">median share watched, ${b.k} videos</div></div>`).join('')
      : `<div class="tile"><div class="v mono">${Math.round(med(ig.map(r => r.skip)))}%</div><div class="k">Swiped away in 3 seconds</div><div class="d">median skip rate, ${ig.length} Reels</div></div><div class="tile"><div class="v mono">${med(ig.map(r => r.watch))} s</div><div class="k">Average watch time</div><div class="d">median across Reels</div></div><div class="tile"><div class="v mono">${Math.round(med(ig.filter(r => r.watch >= 10).map(r => r.skip)) || 0)}%</div><div class="k">Skip rate, Reels watched 10 s or more</div><div class="d">${ig.filter(r => r.watch >= 10).length} Reels</div></div>`;
    $('sv-tiles').innerHTML = tiles;
    const rows = (ch === 'LinkedIn' ? li : ig).slice().sort((a, b) => a.date < b.date ? 1 : -1);
    const head = ch === 'LinkedIn' ? '<tr><th>Date</th><th>Subject or post</th><th class="num">Length</th><th class="num">Views, 3 s+</th><th class="num">Avg watched</th><th class="num">Share watched</th></tr>'
      : '<tr><th>Date</th><th>Subject or post</th><th class="num">Views</th><th class="num">Avg watch time</th><th class="num">Skip rate</th></tr>';
    const name = r => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.who || r.title)}</a>`;
    $('sv-tbl').innerHTML = head + rows.map(r => ch === 'LinkedIn'
      ? `<tr><td class="dim">${mdy(r.date)}</td><td class="post">${name(r)}</td><td class="num">${dur(r.len)}</td><td class="num">${int(r.views)}</td><td class="num">${r.watch == null ? '—' : dur(r.watch)}</td><td class="num">${r.share == null ? '—' : Math.round(r.share) + '%'}</td></tr>`
      : `<tr><td class="dim">${mdy(r.date)}</td><td class="post">${name(r)}</td><td class="num">${int(r.views)}</td><td class="num">${r.watch} s</td><td class="num">${Math.round(r.skip)}%</td></tr>`).join('');
    $('sv-sub').textContent = ch === 'LinkedIn'
      ? `LinkedIn videos posted ${mdy(span(li)[0])} to ${mdy(span(li)[1])}. Share watched is the average time watched by each view of 3 seconds or more, divided by the video's length. It is not a completion rate, which LinkedIn does not report.${bands.length > 1 ? ` The shorter the cut, the more of it people watch: ${bands.map(b => `${b.n.toLowerCase()}, ${Math.round(b.m)}%`).join('; ')}.` : ''}`
      : `Instagram Reels posted ${mdy(span(ig)[0])} to ${mdy(span(ig)[1])}. Instagram reports the average watch time and the share of viewers who swipe away in the first 3 seconds, but not a Reel's length, so a share watched can't be worked out.`;
    const out = ch === 'LinkedIn' ? liOut : igOut;
    const left = out.length ? ` ${out.length} ${ch === 'LinkedIn' ? 'video' : 'Reel'}${out.length === 1 ? '' : 's'} uploaded since ${mdy(span(out)[0])} ${out.length === 1 ? 'is' : 'are'} left out until the post appears in the daily post data.` : '';
    $('sv-src').textContent = (ch === 'LinkedIn' ? 'Source: LinkedIn page analytics, video analytics per post (via Supermetrics). Length bands count videos with 100 or more views.' : 'Source: Instagram insights per Reel (via Supermetrics): average watch time and skip rate.') + left;
  };
  document.querySelectorAll('[data-for="svch"] button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('[data-for="svch"] button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); ch = b.dataset.v; draw(); }));
  if (!li.length && !ig.length) { $('sv-sub').textContent = 'Arrives with the daily pull.'; return; }
  draw();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { load(); social(); }); else { load(); social(); }
})();
