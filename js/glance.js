/* Overview band, "At a glance" (channel + time-frame tabs: headline, bullets, chart), key measures,
   toolbar (view switch, refresh, ask box) and the live peer watch in the Actions view.
   Runs once the daily data (ATMDailyReady) and the monthly files (ATMScoreReady) have loaded. */
(function () {
const D = window.ATMDaily, C = window.ATMChart;
const { addDays, mdy, longDate, fmt, full, sign, esc, monthName } = D;
const $ = id => document.getElementById(id);
const pct = (a, b) => (a != null && b) ? (a / b - 1) * 100 : null;
const pctTxt = p => p == null ? '' : `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(0)}%`;
const upDown = p => p == null ? '' : `${p >= 0 ? 'up' : 'down'} ${Math.abs(p).toFixed(0)}%`;
const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/\s+/g, ' ').trim(); };
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,%×x]/g, '')); return isNaN(n) ? null : n; };

/* ---------- view switch and refresh ---------- */
function setView(v, push) {
  document.body.dataset.view = v;
  document.querySelectorAll('.seg[data-for="view"] button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v ? 'true' : 'false'));
  if (push) { history.replaceState(null, '', v === 'actions' ? '#actions' : v === 'briefings' ? '#briefings' + (location.hash.match(/^#briefings(\/\w+)/) || ['', ''])[1] : location.pathname + location.search); window.scrollTo(0, 0); }
}
const viewFromHash = () => location.hash === '#actions' ? 'actions' : location.hash.startsWith('#briefings') ? 'briefings' : 'data';
document.querySelectorAll('.seg[data-for="view"] button').forEach(b => b.addEventListener('click', () => setView(b.dataset.v, true)));
document.addEventListener('click', e => { const a = e.target.closest('[data-goto="actions"]'); if (a) { e.preventDefault(); setView('actions', true); } });
// a series callout opens that series' profile in Briefings
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-series]'); if (!a) return;
  e.preventDefault(); location.hash = '#briefings/proof';
  setTimeout(() => { const sel = $('pf-series'); if (!sel) return; const o = [...sel.options].find(x => x.value === a.dataset.series); if (o) { sel.value = o.value; sel.dispatchEvent(new Event('change')); } }, 60);
});
setView(viewFromHash(), false);
window.addEventListener('hashchange', () => setView(viewFromHash(), false));
$('refresh-btn').addEventListener('click', () => { const u = new URL(location.href); u.searchParams.set('r', Date.now()); location.replace(u.toString()); });

/* ---------- series callouts: only when a series stands well clear of the rest ---------- */
// A series is called out when it has 3+ posts in the window and its median post reaches at least 1.5x (or at most 0.6x)
// the median post on the same channel in the same window, with two-thirds of its posts on that side of the median.
function seriesCallouts(f, chan, POSTS, sOf) {
  const chans = chan === 'li' ? ['LinkedIn'] : chan === 'ig' ? ['Instagram'] : chan === 'all' ? ['LinkedIn', 'Instagram'] : [];
  if (!chans.length) return [];
  const metric = p => p.ch === 'LinkedIn' ? p.reach : p.views;
  const P = POSTS.filter(p => chans.includes(p.ch) && p.date >= f.postStart && p.date <= f.postEnd && metric(p) > 0);
  const med = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
  const base = Object.fromEntries(chans.map(c => [c, med(P.filter(p => p.ch === c).map(metric))]));
  const by = new Map();
  for (const p of P) { const s = sOf(p); if (s && base[p.ch]) (by.get(s) || by.set(s, []).get(s)).push(metric(p) / base[p.ch]); }
  const rows = [...by].filter(([, r]) => r.length >= 3).map(([name, r]) => ({ name, n: r.length, m: med(r), above: r.filter(x => x > 1).length / r.length }));
  const hi = rows.filter(r => r.m >= 1.5 && r.above >= 2 / 3).sort((a, b) => b.m - a.m)[0];
  const lo = rows.filter(r => r.m <= 0.6 && r.above <= 1 / 3).sort((a, b) => a.m - b.m)[0];
  const what = chans.length > 1 ? "its channel's typical post" : chans[0] === 'LinkedIn' ? "the typical LinkedIn post's impressions" : "the typical Instagram post's views";
  const link = r => ` <a href="#briefings/proof" data-series="${esc(r.name)}">Series profile</a>`;
  const out = [];
  if (hi) out.push(`<b>Series running ahead:</b> ${esc(hi.name)}. Its ${hi.n} posts drew a median ${hi.m.toFixed(1)}× ${what}.${link(hi)}`);
  if (lo) out.push(`<b>Series lagging:</b> ${esc(lo.name)}. Its ${lo.n} posts drew a median ${lo.m.toFixed(1)}× ${what}.${link(lo)}`);
  return out;
}

/* ---------- monthly chart files (newsletter, site, social by month) ---------- */
function parseCSV(t) {
  const rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; } else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; } else if (ch !== '\r') c += ch; }
  if (c || r.length) { r.push(c); rows.push(r); }
  const [h, ...rest] = rows.filter(x => x.length > 1 || x[0] !== '');
  return rest.map(x => Object.fromEntries(h.map((k, i) => [k, x[i] ?? ''])));
}
const getMonthly = id => fetch(`data/scorecard/charts/${id}.csv?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => t ? parseCSV(t) : []).catch(() => []);
/* GA4 files (written by the weekly GA4 pull): new vs returning by month, sessions by channel, landing pages, events */
const GA4 = { ready: false };
async function loadGA4() {
  const get = f => fetch(`data/ga4/${f}?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => t ? parseCSV(t) : []).catch(() => []);
  const [nrAll, nrExt, chnAll, lp, ev] = await Promise.all(['new_returning.csv', 'new_returning_external.csv', 'channels_30d.csv', 'landing_pages_30d.csv', 'events_30d.csv'].map(get));
  const meta = await fetch(`data/ga4/meta.json?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const [flagsAll, autoSrc] = await Promise.all(['email_flags.csv', 'email_sources.csv'].map(get));
  /* internal sources (channels_30d.csv internal=yes) stay out of the headline figures and are reported on their own;
     new_returning_external.csv is the same monthly pull with those sources filtered out */
  /* the external file is only trusted when this week's meta.json says the pull wrote it (internal_split), so a stale copy is never used */
  const useExt = nrExt.length > 0 && meta.internal_split === true;
  const nr = useExt ? nrExt : nrAll, chn = chnAll.filter(r => r.internal !== 'yes'), chnInt = chnAll.filter(r => r.internal === 'yes');
  /* email visits that look automated (data/ga4/email_flags.csv, from tools/email_flags.py): security scanners opening every
     link as mail arrives. They come out of the email channel and the landing pages for the 30-day window and are reported
     on their own, with the probable source people recorded in data/ga4/email_sources.csv. */
  const w30 = meta.window_30d || [];
  const auto = flagsAll.filter(r => w30.length === 2 && r.date >= w30[0] && r.date <= w30[1]);
  const autoN = auto.reduce((a, r) => a + (+r.sessions || 0), 0);
  const emailAll30 = chn.filter(r => r.channel === 'Newsletter and email').reduce((a, r) => a + (+r.sessions || 0), 0);
  if (autoN) {
    const byPage = {}; auto.forEach(r => { byPage[r.landing_page] = (byPage[r.landing_page] || 0) + (+r.sessions || 0); });
    chn.forEach(r => { if (r.channel === 'Newsletter and email') r.sessions = String(Math.max(0, (+r.sessions || 0) - autoN)); });
    chn.sort((a, b) => b.sessions - a.sessions);
    lp.forEach(r => { if (byPage[r.landing_page]) r.sessions = String(Math.max(0, (+r.sessions || 0) - byPage[r.landing_page])); });
    lp.sort((a, b) => b.sessions - a.sessions);
  }
  const notes = autoSrc.filter(r => w30.length === 2 && r.to >= w30[0] && r.from <= w30[1]);
  Object.assign(GA4, { nr, chn, chnInt, lp, ev, meta, extOnly: useExt, ready: nr.length > 0 && chn.length > 0, auto30: autoN, autoNotes: notes, emailAll30 });
  if (GA4.ready) {
    const n = x => +x || 0;
    GA4.months = nr.map(r => ({ key: r.month, nu: n(r.new_users), ru: n(r.returning_users), partial: r.month === meta.partial_month }));
    GA4.full = GA4.months.filter(m => !m.partial).at(-1); GA4.part = GA4.months.find(m => m.partial);
    GA4.sess30 = chn.reduce((a, r) => a + n(r.sessions), 0);
    GA4.int30 = chnInt.reduce((a, r) => a + n(r.sessions), 0);
    GA4.w = meta.window_30d || [];
  }
  return GA4;
}
/* newsletter files (written by the weekly beehiiv pull): one row per send, and active subscribers by day */
const NL = { ready: false };
async function loadNL() {
  const get = f => fetch(`data/newsletter/${f}?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => t ? parseCSV(t) : []).catch(() => []);
  const [sends, subs, tests] = await Promise.all(['sends.csv', 'subscribers.csv', 'subject_tests.csv'].map(get));
  const meta = await fetch(`data/newsletter/meta.json?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const n = x => +x || 0;
  Object.assign(NL, { meta, ready: sends.length > 0 && subs.length > 0, tests,
    sends: sends.map(r => ({ date: r.date, title: r.title, delivered: n(r.delivered), opens: n(r.unique_opens), clicks: n(r.unique_verified_clicks), unsubs: n(r.unsubscribes) })).sort((a, b) => a.date < b.date ? -1 : 1),
    subs: subs.map(r => ({ date: r.date, active: n(r.active_subscribers) })).sort((a, b) => a.date < b.date ? -1 : 1) });
  return NL;
}
/* sends and subscriber change between two dates (inclusive); subscriber counts are as of the end of each day */
function nlWindow(from, to) {
  if (!NL.ready) return null;
  const s = NL.sends.filter(x => x.date >= from && x.date <= to);
  const at = d => { const r = NL.subs.filter(x => x.date <= d).at(-1); return r ? r.active : null; };
  const dayBefore = d => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
  const del = s.reduce((a, x) => a + x.delivered, 0), ck = s.reduce((a, x) => a + x.clicks, 0), op = s.reduce((a, x) => a + x.opens, 0);
  return { n: s.length, del, ck, rate: del ? ck / del * 100 : null, open: del ? op / del * 100 : null, subsEnd: at(to), subsStart: at(dayBefore(from)), last: s.at(-1) };
}
const retShare = m => m && (m.nu + m.ru) ? m.ru / (m.nu + m.ru) * 100 : null;
/* give each monthly label a year: "Oct '25", "Nov", ..., "Jan '26", ..., "Sep*" */
function datedMonths(rows) {
  const MS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  let y = null, last = -1;
  return rows.map(r => {
    const lab = String(r.category || ''), m = MS.indexOf(lab.slice(0, 3).toLowerCase()), yy = lab.match(/'(\d\d)/);
    if (yy) y = 2000 + +yy[1]; else if (y != null && m <= last) y++;
    last = m;
    return { m, y, key: y != null && m >= 0 ? `${y}-${String(m + 1).padStart(2, '0')}` : null, value: num(r.value), partial: /\*/.test(lab), label: lab };
  });
}

/* ---------- facts for one time window ---------- */
const tileBy = (tiles, re) => (tiles || []).find(t => re.test(t.label)) || null;
function windowFacts(S, W, tiles) {
  const { DAILY, POSTS, YT } = S;
  const liDays = DAILY.filter(d => d.li_org != null), AS_OF = liDays.at(-1).date;
  const all = W === 'all', n = all ? liDays.length : W;
  const cur = liDays.slice(-n), prev = all ? [] : liDays.slice(-2 * n, -n), hasPrev = prev.length === n;
  const sum = (rows, k) => rows.reduce((s, d) => s + (d[k] || 0), 0);
  const startRunf = rows => rows.length ? rows[0].li_runf - (rows[0].li_newf || 0) : null;
  const f = { W, all, n, AS_OF, from: cur[0].date, cur };
  f.imp = sum(cur, 'li_org'); f.impPrev = hasPrev ? sum(prev, 'li_org') : null;
  f.liGain = cur.at(-1).li_runf - startRunf(cur); f.liGainPrev = hasPrev ? prev.at(-1).li_runf - startRunf(prev) : null;
  const ig = DAILY.filter(d => d.ig_reach != null), igNow = ig.at(-1);
  const igThen = all ? ig[0] : ig.filter(d => d.date <= addDays(igNow.date, -n)).at(-1);
  Object.assign(f, { igReach: igNow?.ig_reach, igViews: igNow?.ig_views, igReachDate: igNow?.date, igReachThen: igThen?.ig_reach, igViewsThen: igThen?.ig_views, igReachThenDate: igThen?.date });
  const igf = DAILY.filter(d => d.ig_runf != null), igfNow = igf.at(-1);
  const igfThen = all ? igf[0] : igf.filter(d => d.date <= addDays(AS_OF, -n)).at(-1);
  f.igFoll = igfNow?.ig_runf; f.igFollChange = igfThen ? igfNow.ig_runf - igfThen.ig_runf : null;
  const postEnd = POSTS.reduce((m, p) => p.date > m ? p.date : m, '');
  const pStart = all ? POSTS.reduce((m, p) => p.date < m ? p.date : m, '9999') : addDays(postEnd, -(n - 1));
  const inWin = (a, b) => POSTS.filter(p => p.date >= a && p.date <= b);
  const P = inWin(pStart, postEnd), PP = all ? [] : inWin(addDays(pStart, -n), addDays(pStart, -1));
  const tot = (arr, k) => arr.reduce((s, p) => s + (p[k] || 0), 0);
  for (const [ch, key] of [['LinkedIn', 'li'], ['Instagram', 'ig']]) {
    const a = P.filter(p => p.ch === ch), b = PP.filter(p => p.ch === ch);
    f[key + 'Posts'] = a.length; f[key + 'PostsPrev'] = all ? null : b.length;
    for (const k of ['comments', 'reactions', 'amp']) { f[key + k] = tot(a, k); f[key + k + 'Prev'] = all ? null : tot(b, k); }
    const score = p => (ch === 'LinkedIn' ? p.reach : p.views) || 0;
    f[key + 'Top'] = [...a].sort((x, y) => score(y) - score(x))[0];
    f[key + 'TopComments'] = [...a].sort((x, y) => (y.comments || 0) - (x.comments || 0))[0];
  }
  f.postStart = pStart; f.postEnd = postEnd;
  f.cpp = f.liPosts ? f.licomments / f.liPosts : null; f.cppPrev = f.liPostsPrev ? f.licommentsPrev / f.liPostsPrev : null;
  f.young = !all && n <= 14;
  const sr = YT.subsRows || [], sNow = sr.at(-1);
  const sThen = sNow ? (all ? sr[0] : sr.filter(r => r.date <= addDays(sNow.date, -n)).at(-1)) : null;
  f.ytTotal = YT.total_subs; f.ytGain = sNow && sThen && sThen !== sNow ? sNow.value - sThen.value : null; f.ytFrom = sThen?.date;
  const sPrev = sThen && !all ? sr.filter(r => r.date <= addDays(sThen.date, -n)).at(-1) : null;
  f.ytGainPrev = sPrev ? sThen.value - sPrev.value : null;
  f.yt28 = YT.last28; f.ytMonths = YT.months;
  f.nl = tileBy(tiles, /newsletter active subscribers/i); f.sess = tileBy(tiles, /atm\.media sessions/i); f.clicks = tileBy(tiles, /verified human clicks/i);
  const mv = tiles && tiles[0] && tiles[0].data_vintage.match(/\(([^)]+)\)/);
  f.monthly = mv ? mv[1].replace(/ window/, '') : 'the latest month';
  const mn = f.monthly.match(/^([A-Z][a-z]{2})/); f.monthlyName = mn ? ({ Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' })[mn[1]] : 'Latest month';
  return f;
}
const who = p => p.person ? `${esc(p.person)}${p.company ? `, ${esc(p.company)}` : ''}` : esc(p.title.split(/ - | \(/)[0].length <= 80 ? p.title.split(/ - | \(/)[0] : p.title.slice(0, 78) + '…');
const before = f => `the ${f.n} days before`;

/* ---------- headline + bullets for a channel and window ---------- */
function readout(f, ch) {
  const B = [], cand = [];
  const add = (label, p, text) => { if (p != null && isFinite(p)) cand.push({ label, p, text }); };
  const liImp = () => `LinkedIn drew <b>${full(f.imp)}</b> organic impressions${f.impPrev != null ? `, ${upDown(pct(f.imp, f.impPrev))} on ${before(f)}` : ''}.`;
  const liFoll = () => `LinkedIn gained <b>${full(f.liGain)}</b> organic followers${f.liGainPrev != null ? ` (${full(f.liGainPrev)} in ${before(f)})` : ''}.`;
  const liPosts = () => `<b>${f.liPosts}</b> LinkedIn posts drew <b>${full(f.licomments)}</b> comments${f.cpp != null ? `, ${f.cpp.toFixed(1)} per post` : ''}${f.cppPrev != null ? ` against ${f.cppPrev.toFixed(1)}` : ''}${f.young ? '; the newest posts are still collecting comments' : ''}.`;
  const liTop = () => f.liTop ? `Top LinkedIn post: ${who(f.liTop)} (${mdy(f.liTop.date)}), <b>${full(f.liTop.reach)} impressions</b>.` : '';
  const igReach = () => f.igReach != null ? `Instagram's 28-day reach was <b>${fmt(f.igReach)}</b> on ${mdy(f.igReachDate)}${f.igReachThen ? `, ${upDown(pct(f.igReach, f.igReachThen))} on the ${mdy(f.igReachThenDate)} reading` : ''}.` : '';
  const igFoll = () => f.igFollChange != null ? `Instagram ${f.igFollChange >= 0 ? 'added' : 'lost'} <b>${full(Math.abs(f.igFollChange))}</b> followers, to ${full(f.igFoll)}.` : `Instagram has ${full(f.igFoll)} followers.`;
  const igPosts = () => `<b>${f.igPosts}</b> Instagram posts drew <b>${full(f.igreactions)}</b> likes and ${full(f.igcomments)} comments${f.igreactionsPrev ? ` (likes ${upDown(pct(f.igreactions, f.igreactionsPrev))} on ${before(f)})` : ''}.`;
  const igTop = () => f.igTop ? `Top Instagram post: ${who(f.igTop)} (${mdy(f.igTop.date)}), <b>${full(f.igTop.views)} views</b>.` : '';
  const yt = () => f.ytGain != null ? `YouTube gained <b>${full(f.ytGain)}</b> subscribers since ${mdy(f.ytFrom)}, to ${full(f.ytTotal)}.` : `YouTube has <b>${full(f.ytTotal)}</b> subscribers; there is no reading at the start of this window to compare.`;
  const monthlyOnly = 'Figures for this channel are monthly. Switch to 30 days or All to see them.';
  const nl = () => f.nl ? `The newsletter had <b>${esc(f.nl.value_as_published)}</b> active subscribers over ${esc(f.monthly)} (${esc(f.nl.detail)}).` : '';
  const ck = () => f.clicks ? `Verified human clicks: <b>${esc(f.clicks.value_as_published)}</b> across the month's sends (${esc(f.clicks.detail)}).` : '';
  const site = () => f.sess ? `The site had <b>${esc(f.sess.value_as_published)}</b> sessions over ${esc(f.monthly)} (${esc(f.sess.detail)}).` : '';

  add('LinkedIn impressions', pct(f.imp, f.impPrev), p => `LinkedIn impressions ${upDown(p)} on ${before(f)}`);
  add('Instagram reach', pct(f.igReach, f.igReachThen), p => `Instagram's 28-day reach ${upDown(p)} since ${mdy(f.igReachThenDate)}`);
  if (!f.young) add('LinkedIn comments per post', pct(f.cpp, f.cppPrev), p => `LinkedIn comments per post ${upDown(p)} on ${before(f)}`);
  // likes on young posts and sparse YouTube readings make poor headlines, so they stay in the bullets only
  if (!f.young && f.igreactionsPrev) add('Instagram likes', pct(f.igreactions, f.igreactionsPrev), p => `Instagram likes ${upDown(p)} on ${before(f)}`);
  const pick = re => { const c = cand.filter(x => re.test(x.label)).sort((a, b) => Math.abs(b.p) - Math.abs(a.p))[0]; return c ? c.text(c.p) + '.' : ''; };

  let headline = '';
  if (ch === 'all') {
    headline = f.all ? `${full(f.imp)} LinkedIn impressions, ${full(f.liGain)} new LinkedIn followers and ${f.liPosts + f.igPosts} posts since ${mdy(f.from)}.` : pick(/./);
    B.push(liImp(), liPosts(), igReach(), igFoll(), [liTop(), igTop()].filter(Boolean).join(' '), yt());
    if (f.all || f.n >= 30) B.push([nl(), site()].filter(Boolean).join(' '));
  } else if (ch === 'li') {
    headline = f.all ? `${full(f.imp)} organic impressions and ${full(f.liGain)} new followers since ${mdy(f.from)}.` : pick(/LinkedIn/);
    B.push(liImp(), liFoll(), liPosts(), `Reactions totalled <b>${full(f.lireactions)}</b> and reposts ${full(f.liamp)}${f.lireactionsPrev != null ? `, against ${full(f.lireactionsPrev)} and ${full(f.liampPrev)} in ${before(f)}` : ''}.`, liTop(),
      f.liTopComments && f.liTopComments.comments ? `Most-commented: ${who(f.liTopComments)} (${mdy(f.liTopComments.date)}), <b>${full(f.liTopComments.comments)} comments</b>.` : '');
  } else if (ch === 'ig') {
    headline = pick(/Instagram/) || `Instagram stands at ${full(f.igFoll)} followers.`;
    B.push(igReach(), f.igViews != null ? `28-day views were <b>${fmt(f.igViews)}</b>${f.igViewsThen ? `, ${upDown(pct(f.igViews, f.igViewsThen))} on the same reading` : ''}.` : '', igFoll(), igPosts(), igTop());
  } else if (ch === 'yt') {
    headline = f.ytGain != null ? `YouTube gained ${full(f.ytGain)} subscribers since ${mdy(f.ytFrom)}.` : `YouTube stands at ${full(f.ytTotal)} subscribers.`;
    const lastM = (f.ytMonths || []).filter(m => !m.partial && m.views != null).at(-1);
    B.push(yt(), f.yt28 && f.yt28.views != null ? `Last 28 days: <b>${fmt(f.yt28.views)}</b> views and ${f.yt28.watch ?? '—'} watch hours.` : '',
      lastM ? `${monthName(lastM.k)} closed at <b>${full(lastM.views)}</b> views and ${full(lastM.watch)} watch hours, all organic since the ad flight ended in August.` : '');
  } else if (ch === 'nl') {
    const cm = f.clicks && f.clicks.detail.match(/rate\s*([\d.]+)%.*?was\s*([\d.]+)%/i);
    const w = nlWindow(f.from, f.AS_OF);
    if (w && w.n) {
      const span = f.all ? `since ${mdy(f.from)}` : `in the last ${f.n} days`;
      const pw = f.all ? null : (() => { const t = new Date(f.from + 'T12:00:00Z'); const e = new Date(t); e.setUTCDate(e.getUTCDate() - 1); const b = new Date(t); b.setUTCDate(b.getUTCDate() - f.n); return nlWindow(b.toISOString().slice(0, 10), e.toISOString().slice(0, 10)); })();
      headline = `Verified human clicks were ${w.rate.toFixed(2)}% of delivered email across ${w.n} send${w.n > 1 ? 's' : ''} ${span}${pw && pw.n ? `, against ${pw.rate.toFixed(2)}% across ${pw.n} before` : ''}.`;
      B.push(`<b>${full(w.ck)}</b> verified human clicks on <b>${full(w.del)}</b> delivered emails ${span}; open rate ${w.open.toFixed(1)}%.`,
        w.subsEnd != null && w.subsStart != null ? `Active subscribers: <b>${full(w.subsEnd)}</b>, ${w.subsEnd >= w.subsStart ? 'up' : 'down'} ${full(Math.abs(w.subsEnd - w.subsStart))} ${span}.` : '',
        w.last ? `Latest send: "${esc(w.last.title)}" (${mdy(w.last.date)}), ${full(w.last.clicks)} verified clicks on ${full(w.last.delivered)} delivered.` : '',
        (f.all || f.n >= 30) ? ck() : '', 'List size includes imported addresses, so verified clicks are the better measure of readers.');
    } else {
      headline = cm ? `The verified-click rate fell from ${cm[2]}% to ${cm[1]}% of delivered email while the list grew on imports.` : 'Newsletter figures are monthly.';
      if (!f.all && f.n < 30) B.push(monthlyOnly); else B.push(nl(), ck(), 'List size includes imported addresses, so verified clicks are the better measure of readers.');
    }
  } else if (ch === 'site') {
    if (GA4.ready) {
      const g = GA4, top = g.lp[0], w = `the 30 days to ${mdy(g.w[1])}`, chs = g.chn.slice(0, 3);
      const topShare = top ? Math.round(+top.sessions / g.sess30 * 100) : null;
      headline = top && topShare >= 25 ? `${full(g.sess30)} site sessions in ${w}; ${top.landing_page} drew ${topShare}% of them.` : `${full(g.sess30)} site sessions in ${w}.`;
      const rs = retShare(g.full), rp = retShare(g.part);
      B.push(`GA4 figures cover ${w}, whatever time frame is selected above.`,
        `Where visits came from: ${chs.map(c => `${esc(c.channel.toLowerCase())} <b>${full(+c.sessions)}</b>`).join(', ')}.`,
        g.int30 ? `Left out of these figures: <b>${full(g.int30)}</b> internal sessions (${g.chnInt.map(c => `${esc(c.channel.replace(/^Internal:\s*/i, ''))} ${full(+c.sessions)}`).join(', ')}).` : '',
        `Share of sessions that were return visits: ${g.chn.filter(c => +c.sessions >= 100).map(c => `${esc(c.channel.toLowerCase())} ${Math.round(+c.returning_sessions / +c.sessions * 100)}%`).join(', ')}.`,
        rs != null ? `Returning visitors: <b>${rs.toFixed(0)}%</b> of ${monthName(g.full.key)}'s users (${full(g.full.ru)} of ${full(g.full.nu + g.full.ru)})${rp != null ? `; ${rp.toFixed(0)}% so far in ${monthName(g.part.key)}` : ''}${g.extOnly ? ', internal sources left out' : ''}.` : '',
        `Top landing pages: ${g.lp.filter(r => r.landing_page !== '(not set)').slice(0, 3).map(r => `${esc(r.landing_page)} (${full(+r.sessions)})`).join(', ')}.`,
        site(),
        'Engagement and conversion rates mean nothing yet: every GA4 event is marked as a key event (see Tracking issues).');
    } else {
      headline = f.sess ? `The site drew ${esc(f.sess.value_as_published)} sessions over ${esc(f.monthly)}.` : 'Site traffic.';
      if (!f.all && f.n < 30) B.push(monthlyOnly); else B.push(site(), 'New against returning visitors arrives with the weekly GA4 pull.');
    }
  }
  return { headline, bullets: B.filter(Boolean) };
}

/* ---------- chart for a channel and window ---------- */
async function drawChart(f, ch, S) {
  const host = $('glance-chart'), cap = $('glance-chart-cap'), css = C.css;
  host.innerHTML = '';
  const rows = f.cur, cats = rows.map(d => mdy(d.date));
  if (ch === 'all' || ch === 'li') { window.ATMLine('glance-chart', cats, [{ name: 'Organic impressions', color: css('--s1'), values: rows.map(d => d.li_org) }], { fmt: C.fmtK, zero: true, h: 200 }); cap.textContent = 'LinkedIn organic impressions per day'; return; }
  if (ch === 'ig') { window.ATMLine('glance-chart', cats, [{ name: 'Reach', color: css('--s2'), values: rows.map(d => d.ig_reach) }, { name: 'Views', color: css('--s4'), dash: true, values: rows.map(d => d.ig_views) }], { fmt: C.fmtK, zero: true, h: 200 }); cap.textContent = 'Instagram 28-day reach (solid) and views (dashed)'; return; }
  if (ch === 'yt') {
    const sr = (S.YT.subsRows || []).filter(r => f.all || r.date >= f.from);
    if (sr.length > 1) { window.ATMLine('glance-chart', sr.map(r => mdy(r.date)), [{ name: 'Subscribers', color: css('--s1'), values: sr.map(r => r.value) }], { fmt: C.fmtInt, intTicks: true, h: 200 }); cap.textContent = 'YouTube subscribers, on days with a reading'; return; }
    const ms = S.YT.months.filter(m => m.views != null);
    C.vbar('glance-chart', ms.map(m => m.m), ms.map(m => m.views), { fmt: C.fmtK, colors: ms.map(m => m.pre || m.partial ? css('--muted') : css('--s1')) }); cap.textContent = 'YouTube views per month'; return;
  }
  if (ch === 'site' && GA4.ready) {
    host.innerHTML = '';
    C.hbar('glance-chart', GA4.chn.map(r => ({ label: r.channel, value: +r.sessions })), { fmt: C.fmtInt, labW: 230, rowH: 26, aria: 'Site sessions by source, last 30 days' });
    cap.textContent = `Site sessions by source, ${mdy(GA4.w[0])} to ${mdy(GA4.w[1])} (GA4)${GA4.int30 ? `; ${full(GA4.int30)} internal sessions not shown` : ''}${GA4.auto30 ? `; ${full(GA4.auto30)} email visits that look automated not shown` : ''}`; return;
  }
  const mrows = await getMonthly(ch === 'nl' ? 's-nl' : 's-ga');
  host.innerHTML = '';
  if (!mrows.length) { host.innerHTML = '<p class="sub">Monthly data unavailable.</p>'; cap.textContent = ''; return; }
  C.vbar('glance-chart', mrows.map(r => r.category), mrows.map(r => num(r.value)), { fmt: C.fmtK, hideVals: true, every: 2 });
  cap.textContent = ch === 'nl' ? 'Newsletter active subscribers at month end (monthly)' : 'atm.media users per month (monthly)';
}

/* the latest subject-line test, for the Newsletter view; the full history is in Briefings, Editorial decisions */
function subjectCard() {
  const last = NL.tests.reduce((m, r) => r.date > m ? r.date : m, '');
  const L = NL.tests.filter(r => r.date === last).map(r => ({ ...r, n: +r.delivered, o: +r.unique_opens, rate: +r.unique_opens / +r.delivered * 100 })).sort((a, b) => b.rate - a.rate);
  const win = L.find(r => r.winner === 'yes') || L[0], ru = L.find(r => r !== win);
  let clear = false;
  if (ru) { const p = (win.o + ru.o) / (win.n + ru.n), se = Math.sqrt(p * (1 - p) * (1 / win.n + 1 / ru.n)); clear = se ? (win.rate - ru.rate) / 100 / se >= 1.96 : false; }
  const n = `"${win.subject_line}" won${ru ? ` by ${(win.rate - ru.rate).toFixed(1)} points over "${ru.subject_line}"` : ''}: ${clear ? 'a clear win' : 'too close to call'}. Every test is in Briefings, Editorial decisions.`;
  return { ch: 'nl', all: false, k: 'Latest subject-line test', v: win.rate.toFixed(1) + '%', p: `${mdy(last)}, ${L.length} lines, opens in the first hour`, now: null, prev: null, n };
}
/* ---------- key measures: each card belongs to a channel; "All" shows one or two per channel ---------- */
function measureCards(f, tiles, chan) {
  const period = f.all ? `since ${mdy(f.from)}` : `last ${f.n} days`, prevLabel = `prior ${f.n}d`;
  const syn = tileBy(tiles, /syndication multiplier/i), clicks = f.clicks;
  let ctrNow = null, ctrWas = null;
  if (clicks) { const m = clicks.detail.match(/rate\s*([\d.]+)%.*?was\s*([\d.]+)%/i); if (m) { ctrNow = +m[1]; ctrWas = +m[2]; } }
  const cards = [
    { ch: 'li', all: false, k: 'LinkedIn organic impressions', v: full(f.imp), p: period, now: f.imp, prev: f.all ? null : f.impPrev, prevLabel, fmtB: full, n: 'Reach follows the post: guest and honoree posts travel, house posts do not.' },
    { ch: 'li', all: true, k: 'LinkedIn comments per post', v: f.cpp != null ? f.cpp.toFixed(1) : '—', p: period, now: f.cpp, prev: f.all ? null : f.cppPrev, prevLabel, fmtB: x => x.toFixed(1), n: f.young ? 'Recent posts are still collecting comments, so a short window reads low against the one before.' : 'Comments follow people: guest and honoree posts draw the most.' },
    { ch: 'li', all: false, k: 'LinkedIn followers gained', v: `${sign(f.liGain)}${full(f.liGain)}`, p: `${period}, organic`, now: f.liGain, prev: f.all ? null : f.liGainPrev, prevLabel, fmtB: full, n: 'Organic gains only; LinkedIn\'s own total is in the Overview.' },
    { ch: 'li', all: true, k: 'Partner-repost lift', v: syn ? syn.value_as_published : '—', p: `${f.monthly}, monthly`, now: null, prev: null, n: syn ? `${syn.detail}.` : 'Arrives with the monthly figures.' },
    { ch: 'ig', all: true, k: 'Instagram reach, 28 days', v: fmt(f.igReach), p: `as of ${f.igReachDate ? mdy(f.igReachDate) : '—'}`, now: f.igReach, prev: f.igReachThen, prevLabel: f.igReachThenDate ? mdy(f.igReachThenDate) : '', fmtB: fmt, n: 'Collabs still win; the reach loss is in the other posts.' },
    { ch: 'ig', all: false, k: 'Instagram views, 28 days', v: fmt(f.igViews), p: `as of ${f.igReachDate ? mdy(f.igReachDate) : '—'}`, now: f.igViews, prev: f.igViewsThen, prevLabel: f.igReachThenDate ? mdy(f.igReachThenDate) : '', fmtB: fmt, n: 'Meta\'s rolling 28-day count of Reels, posts and Stories.' },
    { ch: 'ig', all: false, k: 'Instagram likes on new posts', v: full(f.igreactions), p: `${f.igPosts} posts, ${period}`, now: f.igreactions, prev: f.all ? null : f.igreactionsPrev, prevLabel, fmtB: full, n: f.young ? 'Recent posts are still collecting likes, so a short window reads low.' : 'Lifetime likes on posts published in the window.' },
    { ch: 'ig', all: false, k: 'Instagram followers', v: full(f.igFoll), p: f.igFollChange != null ? `${sign(f.igFollChange)}${full(f.igFollChange)} ${period}` : 'latest daily read', now: null, prev: null, n: 'Lifetime total from the daily reads.' },
    { ch: 'yt', all: true, k: 'YouTube subscribers gained', v: f.ytGain != null ? `${sign(f.ytGain)}${full(f.ytGain)}` : '—', p: f.ytGain != null ? `since ${mdy(f.ytFrom)} · ${full(f.ytTotal)} total` : `${full(f.ytTotal)} total; no reading at the start of this window`, now: f.ytGain, prev: f.all ? null : f.ytGainPrev, prevLabel, fmtB: full, n: 'All organic since the ad flight ended in August.' },
    ...(NL.ready ? [(() => { const w = nlWindow(f.from, f.AS_OF); return { ch: 'nl', all: false, k: 'Newsletter verified clicks', v: w && w.n ? full(w.ck) : '—', p: w && w.n ? `${period}, ${w.n} send${w.n > 1 ? 's' : ''}, beehiiv` : `${period}: no sends`, now: null, prev: null, n: w && w.rate != null ? `${w.rate.toFixed(2)}% of delivered email. Bot-filtered unique clickers.` : 'Bot-filtered unique clickers per send.' }; })()] : []),
    ...(NL.tests && NL.tests.length ? [subjectCard()] : []),
    /* the scanner gauge: every email visit GA4 counts (flagged or not) against beehiiv's bot-filtered clicks in the same 30 days.
       Near 1 means the visits are people; well above 1 means mail scanners (or other senders' email) are opening links. */
    ...(NL.ready && GA4.ready && GA4.w.length === 2 ? [(() => { const w = nlWindow(GA4.w[0], GA4.w[1]), r = w && w.ck ? GA4.emailAll30 / w.ck : null;
      return { ch: 'nl', all: false, k: 'Email visits per verified click', v: r != null ? r.toFixed(1) : '—', p: `${mdy(GA4.w[0])} to ${mdy(GA4.w[1])}, GA4 and beehiiv`, now: null, prev: null,
        n: r != null ? `${full(GA4.emailAll30)} email visits to the site against ${full(w.ck)} verified clicks on ${w.n} send${w.n > 1 ? 's' : ''}. Near 1 means the visits are people; well above 1 means mail scanners are opening links. Email visits also include other senders' emails, so a burst raises it.` : 'No sends in the window.' }; })()] : []),
    { ch: 'nl', all: true, k: 'Newsletter verified-click rate', v: ctrNow != null ? ctrNow.toFixed(2) + '%' : '—', p: `${f.monthly}, monthly, share of delivered email`, now: ctrNow, prev: ctrWas, prevLabel: 'month before', fmtB: x => x.toFixed(2) + '%', n: 'Bot-filtered clicks; list size alone is inflated by imports.' },
    ...(GA4.ready ? [
      { ch: 'site', all: false, k: 'Site sessions, last 30 days', v: full(GA4.sess30), p: `to ${mdy(GA4.w[1])}, GA4${GA4.int30 ? ', internal left out' : ''}`, now: null, prev: null, n: (GA4.lp[0] ? `${GA4.lp[0].landing_page} alone drew ${full(+GA4.lp[0].sessions)}.` : '') + (GA4.int30 ? ` Plus ${full(GA4.int30)} internal sessions, counted separately.` : '') + (GA4.auto30 ? ` Email visits that look automated are left out.` : '') },
      ...(GA4.auto30 ? [{ ch: 'site', all: false, k: 'Email visits that look automated', v: full(GA4.auto30), p: `to ${mdy(GA4.w[1])}, left out of the site figures`, now: null, prev: null,
        n: `Mail security scanners opening every link as an email arrives: under 3 seconds a visit, mostly from cloud data-center towns.` + GA4.autoNotes.map(r => ` Probable source, ${mdy(r.from)}${r.to !== r.from ? ` to ${mdy(r.to)}` : ''}: ${r.probable_source} (${r.landing_page.replace(/^\/episodes\//, '')}).`).join('') }] : []),
      { ch: 'site', all: false, k: 'Returning visitors', v: retShare(GA4.full) != null ? retShare(GA4.full).toFixed(1) + '%' : '—', p: `${monthName(GA4.full.key)}, share of users`, now: null, prev: null, n: GA4.part ? `${monthName(GA4.part.key)} so far: ${retShare(GA4.part).toFixed(1)}%. Almost every visit is a first visit.` : '' }
    ] : []),
    { ch: 'site', all: true, k: 'Homepage sign-up rate', v: 'Not yet', p: 'starts with October data', now: null, prev: null, n: 'The subscribe prompt moved up the homepage on Oct 1. Judge it on sign-ups per homepage session, not total subscribers.' }
  ];
  return chan && chan !== 'all' ? cards.filter(c => c.ch === chan) : cards.filter(c => c.all);
}
/* the monthly headline numbers, filed under the channel each one measures */
const tileCh = l => /linkedin/i.test(l) ? 'li' : /instagram/i.test(l) ? 'ig' : /youtube/i.test(l) ? 'yt' : /newsletter|verified human clicks/i.test(l) ? 'nl' : /atm\.media|session|site/i.test(l) ? 'site' : null;
function headlineTiles(tiles, chan) {
  // the month's syndication multiplier joins the headline numbers, filed under LinkedIn; the partner-repost section has the detail
  const syn = tileBy(tiles, /syndication multiplier/i);
  const list = (tiles || []).filter(t => /^A\b/.test(t.section)).concat(syn ? [syn] : []);
  return list.filter(t => chan === 'all' || (t === syn ? 'li' : tileCh(t.label)) === chan);
}
function headlineHTML(list, f) {
  if (!list.length) return '';
  return `<h4 class="hl-head">${esc(f.monthlyName)} headline numbers <span class="dim">· monthly, ${esc(f.monthly)}</span></h4><div class="hl-tiles">` +
    list.map(t => `<div class="hl"><div class="hv mono">${esc(t.value_as_published)}</div><div class="hk">${esc(t.label)}</div><div class="hd">${esc(t.detail)}</div></div>`).join('') + '</div>';
}
function measuresHTML(cards) {
  return cards.map(c => {
    const ch = c.now != null && c.prev != null && c.prev !== 0 ? pct(c.now, c.prev) : null;
    const chip = ch == null ? '' : `<span class="chip ${ch > 0.5 ? 'up' : ch < -0.5 ? 'down' : ''}">${ch > 0.5 ? '▲' : ch < -0.5 ? '▼' : '–'} ${pctTxt(ch)}</span>`;
    const mx = Math.max(c.now || 0, c.prev || 0) || 1;
    const bars = c.now != null && c.prev != null ? `<div class="bars" aria-hidden="true"><div class="bar"><span>now</span><i style="width:${Math.max(2, c.now / mx * 100)}%"></i></div><div class="bar prev"><span>${esc(c.prevLabel || 'before')}</span><i style="width:${Math.max(2, c.prev / mx * 100)}%"></i></div></div>` : '';
    return `<div class="measure"><div class="mk">${esc(c.k)}</div><div class="mv mono">${esc(c.v)}</div><div class="mp">${esc(c.p)}${c.now != null && c.prev != null ? ` · before: ${esc(c.fmtB(c.prev))}` : ''}</div>${chip}${bars}<div class="mn">${esc(c.n)}</div></div>`;
  }).join('');
}

/* ---------- overview band ---------- */
async function overview(S, tiles) {
  const igf = S.DAILY.filter(d => d.ig_runf != null).at(-1);
  const comp = S.COMP || {}, liTotal = S.LI_TOTAL ? S.LI_TOTAL.value : comp.atm ? comp.atm.total : num((tileBy(tiles, /^linkedin followers$/i) || {}).value_as_published);
  const nlTile = tileBy(tiles, /newsletter active subscribers/i), nlSubs = nlTile ? num(nlTile.value_as_published) : null;
  const parts = [['LinkedIn', liTotal, '--s1'], ['Instagram', igf?.ig_runf, '--s2'], ['Newsletter', nlSubs, '--s3'], ['YouTube', S.YT.total_subs, '--s4']].filter(p => p[1] != null);
  const total = parts.reduce((s, p) => s + p[1], 0), mx = Math.max(...parts.map(p => p[1]));
  $('ov-audience').innerHTML = `<div class="mk">Total audience</div><div class="mv mono">${full(total)}</div><div class="mp">follows and subscriptions across channels, not unique people</div>
    <div class="aud">${parts.map(p => `<div class="audrow"><span>${p[0]}</span><i style="width:${Math.max(3, p[1] / mx * 100)}%;background:var(${p[2]})"></i><b class="mono">${full(p[1])}</b></div>`).join('')}</div>
    <div class="mn">${S.LI_TOTAL ? `LinkedIn, Instagram and YouTube from the daily platform pull (${esc(S.LI_TOTAL.date.slice(5).replace('-', '/').replace(/^0/, ''))})` : `LinkedIn ${comp.atm ? 'total from the latest competitor read' : 'from the monthly figures'}; Instagram and YouTube from the latest daily reads`}; newsletter from the monthly figures.</div>`;
  const sess = tileBy(tiles, /atm\.media sessions/i);
  const per = tiles && tiles[0] ? (tiles[0].data_vintage.match(/\(([^)]+)\)/) || ['', 'latest month'])[1].replace(/ window/, '') : '';
  $('ov-site').innerHTML = `<div class="mk">Site traffic</div><div class="mv mono">${sess ? esc(sess.value_as_published) : '—'}</div><div class="mp">sessions, ${esc(per)}</div><div class="mn">${sess ? esc(sess.detail) : 'Arrives with the monthly figures.'}</div>`;
  if (GA4.ready) {
    const m = GA4.full, p = GA4.part, rs = retShare(m), rp = retShare(p);
    const bar = (lab, mm) => `<div class="audrow"><span>${lab}</span><i style="width:100%;background:linear-gradient(90deg,var(--s1) ${100 - retShare(mm)}%,var(--s4) 0)"></i><b class="mono">${retShare(mm).toFixed(0)}%</b></div>`;
    $('ov-newret').innerHTML = `<div class="mk">New vs returning visitors</div><div class="mv mono">${rs.toFixed(0)}% returning</div><div class="mp">${monthName(m.key)}: ${full(m.ru)} returning, ${full(m.nu)} new users</div>
      <div class="aud">${bar(monthName(m.key).slice(0, 3), m)}${p ? bar(monthName(p.key).slice(0, 3) + ' so far', p) : ''}</div>
      <div class="mn">Blue is new, magenta returning. GA4, weekly pull${GA4.meta.pulled ? ` (${mdy(GA4.meta.pulled)})` : ''}${GA4.extOnly ? '; internal sources left out' : ''}.</div>`;
  } else {
    $('ov-newret').innerHTML = `<div class="mk">New vs returning visitors</div><div class="mv mono dim">Coming soon</div><div class="mp">arrives with the weekly GA4 pull</div>`;
  }
  const series = [['LinkedIn impressions', 's-li'], ['Instagram views', 's-ig'], ['Site users', 's-ga']];
  const yoy = [];
  for (const [label, id] of series) {
    const ms = datedMonths(await getMonthly(id)).filter(m => m.key && m.value != null && !m.partial);
    const last = ms.at(-1), ly = last ? ms.find(m => m.key === `${last.y - 1}-${String(last.m + 1).padStart(2, '0')}`) : null;
    yoy.push({ label, last, ly, earliest: ms[0] });
  }
  const ready = yoy.filter(x => x.ly);
  const earliest = yoy.map(x => x.earliest).filter(Boolean).sort((a, b) => a.key < b.key ? -1 : 1)[0];
  $('ov-yoy').innerHTML = `<div class="mk">Year over year</div>` + (ready.length
    ? ready.map(x => `<div class="mp">${esc(x.label)}, ${monthName(x.last.key)}: <b>${full(x.last.value)}</b> against ${full(x.ly.value)} a year earlier (${pctTxt(pct(x.last.value, x.ly.value))})</div>`).join('')
    : `<div class="mv mono dim">From ${earliest ? `${monthName(earliest.key)} ${earliest.y + 1}` : 'next year'}</div><div class="mp">the monthly record starts in ${earliest ? `${monthName(earliest.key)} ${earliest.y}` : '—'}</div>`) +
    `<div class="mn">Turns on by itself once a month has a year of history. Site figures will not compare cleanly across the October server switch, which cut bot traffic.</div>`;
}

/* ---------- boot ---------- */
Promise.all([window.ATMDailyReady, window.ATMScoreReady]).then(async ([S, score]) => {
  const tiles = score ? score.tiles : [];
  $('loaded-at').textContent = 'Loaded ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (!S) { $('glance-list').innerHTML = '<li>Daily figures could not load. Try Refresh.</li>'; return; }
  await Promise.all([loadGA4(), loadNL()]);
  overview(S, tiles);
  // series per post, from the ATM Kitchen board where a post matches its item (js/tags.js), else from tags and text
  const T = window.ATMTags;
  const boardRows = await fetch(`data/board_tags.csv?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => t ? parseCSV(t) : []).catch(() => []);
  const btag = T ? T.boardTagger(boardRows, []) : () => ({});
  const serMap = new Map((S.POSTS || []).map(p => { const b = btag(p); return [p, 'seriesName' in b ? b.seriesName : (T ? T.seriesOf(p) : '')]; }));
  const sOf = p => serMap.get(p) || '';
  const WIN = { '7': 7, '14': 14, '30': 30, all: 'all' };
  const facts = Object.fromEntries(Object.keys(WIN).map(k => [k, windowFacts(S, WIN[k], tiles)]));
  const CH = { all: 'All channels', li: 'LinkedIn', ig: 'Instagram', yt: 'YouTube', nl: 'Newsletter', site: 'Site' };
  let win = '7', chan = 'all';
  const show = () => {
    const f = facts[win], r = readout(f, chan);
    $('glance-title').textContent = `${CH[chan]} · ${f.all ? `everything since ${longDate(f.from)}` : `the last ${f.n} days, to ${longDate(f.AS_OF)}`}`;
    $('glance-headline').innerHTML = r.headline ? esc(r.headline.charAt(0).toUpperCase() + r.headline.slice(1)) : '';
    $('glance-list').innerHTML = r.bullets.concat(seriesCallouts(f, chan, S.POSTS || [], sOf)).map(x => `<li>${x}</li>`).join('');
    $('measures').innerHTML = measuresHTML(measureCards(f, tiles, chan));
    $('headline-tiles').innerHTML = headlineHTML(headlineTiles(tiles, chan), f);
    drawChart(f, chan, S);
  };
  const bind = (key, set) => { const box = document.querySelector(`.seg[data-for="${key}"]`); if (!box) return; box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); set(b.dataset.v); show(); })); };
  bind('glance', v => { win = v; }); bind('channel', v => { chan = v; });
  show();
  $('measures-note').textContent = 'Measures follow the channel and time frame above. Repost lift, newsletter clicks and the headline numbers come from the monthly figures and show the latest month.';

  // peer watch in the Actions view
  const peer = S.COMP && S.COMP.peer, atm = S.COMP && S.COMP.atm;
  if (peer && $('peer-watch')) $('peer-watch').innerHTML = `<b>Peer watch, latest competitor read:</b> "${esc(peer.company)}" gained <b>${full(peer.newf)}</b> followers on <b>${full(peer.posts)}</b> post${peer.posts === 1 ? '' : 's'} in the last 30 days${atm ? `, while ATM gained ${full(atm.newf)} on ${full(atm.posts)} posts` : ''}. Follower gains without much posting are the signal to check for mis-tags.`;

  /* ---------- ask box: opens Claude with the question and the dashboard's current figures ---------- */
  const A = window.ATMAnalysis || [];
  const context = () => {
    const v = x => x == null ? '' : x;
    const lines = ['Figures from the ATM audience dashboard (https://atm.mattbecher.com).', `Daily figures run through ${facts['7'].AS_OF}; monthly figures cover ${facts['7'].monthly}.`];
    // the last 14 days of posts, read live from the sheet; they go first so they are never trimmed
    const all = (S.POSTS || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    if (all.length) {
      const d = new Date(all[0].date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 13);
      const from = d.toISOString().slice(0, 10);
      const recent = all.filter(p => p.date >= from);
      lines.push('', `POSTS, ${from} TO ${all[0].date} (date | channel | format | person | title | reach | reactions | comments | reposts):`);
      recent.slice(0, 40).forEach(p => lines.push(`- ${p.date} | ${p.ch} | ${v(p.fmt)} | ${v(p.person)} | ${(p.title || '').slice(0, 60)} | ${v(p.reach)} | ${v(p.reactions)} | ${v(p.comments)} | ${v(p.amp)}`));
    }
    lines.push('', 'KEY MEASURES (last 30 days where daily):');
    measureCards(facts['30'], tiles, 'all').forEach(c => lines.push(`- ${c.k}: ${c.v} (${c.p})${c.now != null && c.prev != null ? `, before ${c.fmtB(c.prev)}` : ''}`));
    for (const k of ['7', '30', 'all']) {
      const f = facts[k];
      lines.push('', f.all ? `ALL TIME (since ${f.from}):` : `LAST ${f.n} DAYS:`);
      for (const c of ['li', 'ig', 'yt'].concat(k === '7' ? [] : ['nl', 'site'])) readout(f, c).bullets.forEach(x => lines.push('- ' + plain(x)));
    }
    const comp = (S.COMP && S.COMP.rows) || [];
    if (comp.length) {
      lines.push('', `LINKEDIN PEER SET, LAST 30 DAYS (rank | page | followers | new followers | posts | comments)${S.COMP.note ? '. ' + S.COMP.note.replace(/[.\s]+$/, '') : ''}:`);
      comp.forEach(r => lines.push(`- ${r.rank} | ${r.company} | ${v0(r.total)} | ${v0(r.newf)} | ${v0(r.posts)} | ${v0(r.comments)}`));
    }
    const fnd = A.filter(r => r.kind === 'finding'), notes = A.filter(r => r.kind === 'note');
    if (fnd.length) { lines.push('', 'CURRENT ANALYSIS:'); fnd.forEach(r => lines.push(`- ${r.title} ${r.text}`)); }
    if (notes.length) { lines.push('', 'HOW TO READ THE NUMBERS:'); notes.forEach(r => lines.push(`- ${r.title} ${r.text}`)); }
    return lines.join('\n');
  };
  const v0 = x => x == null ? '' : x;
  // private Google Docs in the team's Drive folder; Claude opens them with the asker's own Google Drive connector
  const DATA_DOCS = [
    'https://docs.google.com/document/d/19b5mw0tal_AnMhi9zDKHxubRfOBpTCxsYHe1gJGbj3U/edit',
    'https://docs.google.com/document/d/1l_aBxfIJBxnhJhTatSo9tWnDVYldmPrjfhFm2yBJtS4/edit',
  ];
  $('ask-form').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('ask-q').value.trim(); if (!q) { $('ask-q').focus(); return; }
    let ctx = context();
    // the analysis and notes are also in the data file, so they go first when space runs short
    if (ctx.length > 7000) ctx = ctx.split('\nHOW TO READ THE NUMBERS:')[0];
    if (ctx.length > 7000) ctx = ctx.split('\nCURRENT ANALYSIS:')[0];
    if (ctx.length > 7000) ctx = ctx.slice(0, 7000) + '\n[trimmed]';
    const prompt = `I'm on the ATM team. Answer my question about ATM's audience.\n\nQuestion: ${q}\n\nFirst read the dashboard's two data Docs with Google Drive:\n- ${DATA_DOCS[0]} (monthly scorecard, every chart's data, the peer set, the current analysis and actions)\n- ${DATA_DOCS[1]} (every post from May to the last data refresh, tagged with speakers, companies and series through early October)\nThe last 14 days of posts and the live daily figures are below; use them for anything recent. If you can't open the Docs (Google Drive not connected, or no access to the folder), say so in one line, then answer from the figures below. Say plainly when the data can't answer the question, and what data would.\n\n${ctx}`;
    const url = 'https://claude.ai/new?q=' + encodeURIComponent(prompt);
    const w = window.open(url, '_blank', 'noopener');
    const note = $('ask-note'); note.hidden = false;
    note.innerHTML = w ? 'Opened in a new Claude chat with the latest figures and links to the full data. The answer appears there. Claude needs Google Drive connected to read the full data.' : `Your browser blocked the new tab. <a href="${url}" target="_blank" rel="noopener">Open the question in Claude</a>.`;
  });
});
})();

/* ---------- "How to use" guide ---------- */
(function () {
  const dlg = document.getElementById('guide'), btn = document.getElementById('guide-btn');
  if (!dlg || !btn) return;
  btn.addEventListener('click', () => { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); });
  dlg.querySelector('.guide-close').addEventListener('click', () => dlg.close ? dlg.close() : dlg.removeAttribute('open'));
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // click outside the panel closes it
  dlg.addEventListener('close', () => btn.focus());
})();
