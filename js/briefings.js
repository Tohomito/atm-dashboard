/* Briefings view: three short reads.
   - Editorial decisions (Hannah): patterns from data/briefings.csv, rewritten weekly,
     with the supporting posts drawn live from the post data.
   - Roadmap and experiments: the ATM Optimization Roadmap (data/roadmap.csv) as one calendar for every type,
     beside the week's two experiments (data/briefings.csv) and the optimizations starting in the next 30 days.
   - Client and partner proof (Rob and Christine): proof points worked out live from the posts,
     filterable by partner, series or industry (data/companies.csv maps companies to partners and industries). */
(function () {
const D = window.ATMDaily;
const { fmt, full, esc, mdy, median, round, addDays } = D;
const $ = id => document.getElementById(id);

function parseCSV(t) {
  const rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; } else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; } else if (ch !== '\r') c += ch; }
  if (c || r.length) { r.push(c); rows.push(r); }
  const [h, ...rest] = rows.filter(x => x.length > 1 || x[0] !== '');
  return h ? rest.map(x => Object.fromEntries(h.map((k, i) => [k, x[i] ?? '']))) : [];
}
const getCSV = path => fetch(`${path}?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => t ? parseCSV(t) : []).catch(() => []);
const getJSON = path => fetch(`${path}?v=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const localISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const daysSince = iso => iso ? Math.round((Date.parse(localISO()) - Date.parse(iso.slice(0, 10))) / 864e5) : null;
const cut = (t, n) => { t = String(t || '').trim(); if (t.length <= n) return t; const c = t.slice(0, n); return c.slice(0, Math.max(c.lastIndexOf(' '), n - 15)).replace(/[\s,;:.]+$/, '') + '…'; };
const article = x => /^(8|11|18)(\D|$)/.test(String(x)) ? 'an' : 'a';
const dateTxt = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';

/* ---------- sub-tabs ---------- */
function setTab(t, push) {
  document.querySelectorAll('#brief-tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.b === t ? 'true' : 'false'));
  document.querySelectorAll('.brief-panel').forEach(p => p.hidden = p.id !== 'brief-' + t);
  if (push) history.replaceState(null, '', '#briefings/' + t);
  if (t === 'roadmap' && window.ATMRoadmapDraw) window.ATMRoadmapDraw();
}
document.addEventListener('click', e => { const a = e.target.closest('[data-btab]'); if (a) { e.preventDefault(); setTab(a.dataset.btab, true); } });
document.querySelectorAll('#brief-tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.b, true)));
const fromHash = () => { const m = location.hash.match(/^#briefings\/(\w+)/); return m && ['editorial', 'roadmap', 'proof'].includes(m[1]) ? m[1] : 'editorial'; };
setTab(fromHash(), false);
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#briefings')) setTab(fromHash(), false); });

/* ---------- series and partner tagging: js/tags.js ---------- */
const { seriesOf, boardTagger, boardKey } = window.ATMTags;
function tagger(companies) {
  const byName = new Map(), byNorm = new Map();
  for (const c of companies) { byName.set(c.name, c); byNorm.set(norm(c.name), c); if (!byNorm.has(norm(c.partner))) byNorm.set(norm(c.partner), c); }
  const COMMON = new Set(['Wheel', 'Unity', 'Puck', 'Clue', 'Smartly', 'Alltroo']);
  const escRe = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mentionable = companies.filter(c => c.industry !== 'ATM' && c.name && c.name.length >= 3 && !COMMON.has(c.name))
    .map(c => ({ partner: c.partner, industry: c.industry, re: new RegExp(`(?<![\\p{L}\\d])${escRe(c.name)}(?![\\p{L}\\d])`, 'u') }));
  return p => {
    const out = { partners: [], industry: '' };
    for (const raw of [p.company, p.client]) {
      if (!raw) continue;
      const c = byName.get(raw) || byNorm.get(norm(raw));
      const partner = c ? c.partner : raw;
      if (c && c.industry === 'ATM') continue;
      if (!out.partners.includes(partner)) out.partners.push(partner);
      if (!out.industry && c) out.industry = c.industry;
    }
    // no company parsed from the post: look for partner and company names in the post text itself
    // (campaign and launch posts name the brand, not a guest). Case-sensitive whole words; common words left out.
    if (!out.partners.length && (p.text || p.title)) {
      const txt = String(p.text || p.title);
      for (const c of mentionable) if (c.re.test(txt) && !out.partners.includes(c.partner)) { out.partners.push(c.partner); if (!out.industry) out.industry = c.industry; }
    }
    return out;
  };
}

/* ---------- editorial decisions ---------- */
function postRow(p, med) {
  const rel = p.reach && med[p.ch] ? p.reach / med[p.ch] : null;
  const who = p.person ? `${esc(p.person)}${p.company ? `, ${esc(p.company)}` : ''}` : esc(cut(p.title, 70));
  const link = p.url ? ` <a href="${esc(p.url)}" target="_blank" rel="noopener">open</a>` : '';
  return `<tr><td class="nw">${dateTxt(p.date)}</td><td>${p.ch === 'LinkedIn' ? 'LI' : 'IG'}</td><td>${who}${link}</td><td class="num">${full(p.reach)}</td><td class="num">${rel != null ? `<span class="chg ${rel >= 1 ? 'up' : 'down'}">${rel.toFixed(1)}×</span>` : '—'}</td><td class="num">${p.er != null ? p.er.toFixed(1) + '%' : '—'}</td><td class="num">${full(p.comments)}</td></tr>`;
}
function editorial(B, S) {
  const meta = B.find(r => r.kind === 'meta') || {};
  const posts = new Map(S.POSTS.filter(p => p.id).map(p => [p.id, p]));
  const sep = S.POSTS.filter(p => p.date >= '2026-09-01' && p.date <= '2026-09-30');
  const recent = S.POSTS.filter(p => p.date >= addDays(S.DAILY.at(-1).date, -30));
  const med = { LinkedIn: median(recent.filter(p => p.ch === 'LinkedIn').map(p => p.reach)), Instagram: median(recent.filter(p => p.ch === 'Instagram').map(p => p.reach)) };
  const pats = B.filter(r => r.kind === 'pattern'), exps = B.filter(r => r.kind === 'experiment');
  $('brief-editorial-meta').innerHTML = `<b>${esc(meta.title || 'This week')}.</b> ${esc(meta.text || '')}`;
  $('brief-patterns').innerHTML = pats.map((r, i) => {
    const sup = (r.posts || '').split(/\s+/).map(id => posts.get(id)).filter(Boolean);
    return `<article class="card brief-card"><div class="brief-num">${i + 1}</div><div>
      <h3>${esc(r.title)}</h3><div class="chips">${(r.tags || '').split(';').filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>
      <p>${esc(r.text)}</p>
      ${sup.length ? `<details class="fnote" open><summary>Supporting posts</summary><div class="tbl-wrap"><table class="mini"><thead><tr><th>Date</th><th></th><th>Post</th><th class="num">Impr / reach</th><th class="num">vs median</th><th class="num">Eng.</th><th class="num">Comments</th></tr></thead><tbody>${sup.map(p => postRow(p, med)).join('')}</tbody></table></div></details>` : ''}
    </div></article>`;
  }).join('') || '<p class="dim">No patterns written for this week yet.</p>';
  $('brief-experiments').innerHTML = exps.map((r, i) => `<article class="card exp-card">
      <h4><span class="k">${String.fromCharCode(65 + i)}</span>${esc(r.title)}</h4>${r.owner ? `<p class="owner">Owner: <b>${esc(r.owner)}</b></p>` : ''}
      <details><summary>What to do and how to measure it</summary><p>${esc(r.text)}</p>${r.next_step ? `<p class="brief-measure">${esc(r.next_step)}</p>` : ''}${r.tags ? `<div class="chips">${r.tags.split(';').filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}</details></article>`).join('') || '<p class="dim">No experiments written for this week yet.</p>';
  $('brief-editorial-note').textContent = `"vs median" compares each post with the median ${'LinkedIn'} or Instagram post of the last 30 days (${fmt(med.LinkedIn)} LinkedIn impressions, ${fmt(med.Instagram)} Instagram reach). September's medians were ${fmt(median(sep.filter(p => p.ch === 'LinkedIn').map(p => p.reach)))} and ${fmt(median(sep.filter(p => p.ch === 'Instagram').map(p => p.reach)))}.`;
}

/* ---------- client and partner proof ---------- */
let TAGGED = { posts: [], med: {} };
function proof(S, companies, syn, senior, func, execs, board = [], subjects = []) {
  const tag = tagger(companies), btag = boardTagger(board, companies);
  const ALL = S.POSTS.map(p => { const b = btag(p); const t = tag(p); return Object.assign({}, p, t, { seriesName: seriesOf(p) }, b, b.partners && !b.industry && t.industry ? { industry: t.industry } : {}); });
  // subject: the person interviewed; for a post with several guests or no single guest, the event (CES, the Upfronts, the Awards).
  // data/subjects.csv overrides by post key (LinkedIn post id, li:…, or Instagram link, ig:…).
  const perKey = new Map(); for (const r of board) for (const k of (r.posts || '').split(' ').filter(Boolean)) (perKey.get(k) || perKey.set(k, new Set()).get(k)).add(r.item_id);
  const EVENT = /awards|hall of achievement|espy|upfront|cannes|\bces\b|^events$/i;
  const SUBJ = new Map(subjects.map(r => [r.post_key, r.subject]));
  const subjectOf = p => {
    const k = boardKey(p); if (k && SUBJ.has(k)) return SUBJ.get(k);
    const ev = (p.programs || []).find(x => EVENT.test(x)) || '';
    if (k && (perKey.get(k) || new Set()).size >= 2) return ev;
    return p.person ? p.person.trim() : ev;
  };
  ALL.forEach(p => { p.subject = subjectOf(p); });
  // hand the board series and subject back to the shared posts, so the search on the posts table can find them
  S.POSTS.forEach((p, i) => { p.seriesTag = ALL[i].seriesName || ''; p.subject = ALL[i].subject || ''; p.programsTag = (ALL[i].programs || []).join(' '); });
  const first = ALL.reduce((m, p) => p.date < m ? p.date : m, '9999'), last = ALL.reduce((m, p) => p.date > m ? p.date : m, '');
  const count = key => { const m = new Map(); for (const p of ALL) for (const v of [].concat(p[key] || [])) if (v) m.set(v, (m.get(v) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
  const fill = (id, list, label) => { $(id).innerHTML = `<option value="">All ${label}</option>` + list.map(([v, n]) => `<option value="${esc(v)}">${esc(v)} (${n})</option>`).join(''); };
  fill('pf-partner', count('partners'), 'partners'); fill('pf-series', count('seriesName'), 'series'); fill('pf-industry', count('industry'), 'industries'); fill('pf-subject', count('subject'), 'subjects');
  const chMed = ch => median(ALL.filter(p => p.ch === ch).map(p => p.reach)), erMed = ch => median(ALL.filter(p => p.ch === ch).map(p => p.er));
  const MED = { LinkedIn: chMed('LinkedIn'), Instagram: chMed('Instagram') }, ERM = { LinkedIn: erMed('LinkedIn'), Instagram: erMed('Instagram') };
  TAGGED = { posts: ALL, med: MED }; // the Coming up cards' Build a pitch reads each partner's record from these

  // audience composition from the September LinkedIn page read
  const pctOf = (rows, re) => rows.filter(r => re.test(r.label)).reduce((s, r) => s + (parseFloat(r.value) || 0), 0);
  const dirPlus = round(pctOf(senior, /^(CXO|VP|Director|Owner|Partner)$/), 1);
  const adv = func.find(r => /advertising services/i.test(r.label));
  const topFn = func.filter(r => !/industry/i.test(r.label)).sort((a, b) => b.value - a.value).slice(0, 2).map(r => r.label.toLowerCase());

  // repost lift per post (data/syndication.csv): engagement on reposts that carried the reposter's own words,
  // read on each post's Reposts list (September: 17 posts with the most reposts; October onward: every post).
  // Each row is matched to its post by LinkedIn post id, or by date (within a day) and featured person or company.
  const dayGap = (a, b) => Math.abs((new Date(a + 'T12:00:00Z') - new Date(b + 'T12:00:00Z')) / 864e5);
  const liPosts = ALL.filter(p => p.ch === 'LinkedIn');
  const SYN = syn.filter(r => +r.syndicated > 0).map(r => {
    const org = +r.organic || 0, sy = +r.syndicated || 0, who = norm(String(r.person || '').split(',')[0]);
    const post = (r.post_id && liPosts.find(p => p.id === 'li:' + r.post_id))
      || liPosts.find(p => dayGap(p.date, r.date) <= 1 && (who ? norm(p.person || '').includes(who) || norm(p.title || '').startsWith(who) : r.company && norm(p.company || '') === norm(r.company)));
    return { label: r.label, month: r.month, date: r.date, reposters: r.reposters || '', post, org, syn: sy, lift: org ? (org + sy) / org : null,
      net: +r.reposter_followers || 0, atmF: +r.atm_followers || 0, unk: r.followers_unknown === '' || r.followers_unknown == null ? null : +r.followers_unknown,
      partners: post ? post.partners || [] : [], series: post ? post.seriesName || '' : '', industry: post ? post.industry || '' : '', subject: post ? post.subject || '' : '' };
  }).filter(r => r.lift != null).sort((a, b) => b.lift - a.lift);
  const synMonths = [...new Set(syn.map(r => r.month))].sort().map(k => new Date(k + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long' }));
  const synSpan = synMonths.length ? `${synMonths[0]}${synMonths.length > 1 ? ` to ${synMonths.at(-1)}` : ''}` : '';

  const card = (id, kicker, big, body, src, copy) => {
    $(id).innerHTML = `<div class="mk">${kicker}</div><div class="mv mono">${big}</div><p>${body}</p><p class="src">Source: ${src}</p><button type="button" class="copy-btn">Copy proof point</button>`;
    $(id).querySelector('.copy-btn').onclick = e => { navigator.clipboard?.writeText(copy).then(() => { e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy proof point', 1500); }); };
  };

  /* ---------- profiles shown when a partner, series or industry is selected ---------- */
  const eng = p => (p.reactions || 0) + (p.comments || 0) + (p.amp || 0);
  const titleOf = (() => {
    const m = new Map(); for (const e of execs) { m.set(norm(e.name), e.title); for (const a of String(e.also_known_as || '').split(/;|\|/)) if (a.trim()) m.set(norm(a), e.title); }
    return p => { if (!p.person) return ''; const t = m.get(norm(p.person)); if (t) return t; if (p.role) return p.role;
      const w = D.personFromLinkedIn(p.title || ''); return w && norm(w.person) === norm(p.person) ? w.role : ''; };
  })();
  const SENIOR = t => /\b(chief|ceo|cmo|cro|coo|cfo|cto|cco|president|founder|chair|partner|owner)\b/i.test(t) ? 'top' : /\b(vp|svp|evp|vice president|head of|general manager|gm|managing director|director)\b/i.test(t) ? 'senior' : t ? 'other' : '';
  const monthKey = d => d.slice(0, 7), monthLbl = k => new Date(k + '-15T12:00:00').toLocaleDateString('en-US', { month: 'short' });
  const monthsBetween = (from = first) => { const out = []; let k = monthKey(from); while (k <= monthKey(last)) { out.push(k); const [y, m] = k.split('-').map(Number); k = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; } return out; };
  const bars = (P, metric, from) => {
    const ks = monthsBetween(from), v = ks.map(k => P.filter(p => monthKey(p.date) === k).reduce((s, p) => s + metric(p), 0)), mx = Math.max(1, ...v);
    return `<div class="mbars" role="img" aria-label="${esc(ks.map((k, i) => `${monthLbl(k)} ${v[i]}`).join(', '))}">${ks.map((k, i) => `<div class="mb"><span class="mbv">${v[i] || ''}</span><i style="height:${Math.max(v[i] ? 6 : 1, Math.round(v[i] / mx * 52))}px"></i><span class="mbl">${monthLbl(k)}</span></div>`).join('')}</div>`;
  };
  const ratioTxt = r => r == null ? '—' : `${r.toFixed(1)}×`;
  const medBy = (P, ch) => median(P.filter(p => p.ch === ch).map(p => p.reach));
  const whoTxt = p => p.person ? `${p.person}${p.company ? ` (${p.company})` : ''}` : `"${cut((p.title || '').split(/(?<=[.!?])\s/)[0], 60)}"`;
  const bestOf = P => { const r = P.filter(p => p.reach != null).sort((a, b) => b.reach / MED[b.ch] - a.reach / MED[a.ch]); return r.find(p => p.er != null && ERM[p.ch] != null && p.er >= ERM[p.ch]) || r[0]; };
  const bestTxt = p => p ? `${whoTxt(p)} on ${p.ch}, ${dateTxt(p.date)}: ${full(p.reach)} ${p.ch === 'LinkedIn' ? 'impressions' : 'accounts reached'}, ${(p.reach / MED[p.ch]).toFixed(1)} times the median ATM ${p.ch} post` : '';
  const beatCount = P => { const xs = P.filter(p => p.reach != null && MED[p.ch]); return { n: xs.filter(p => p.reach > MED[p.ch]).length, of: xs.length }; };
  const chLine = (P, base) => ['LinkedIn', 'Instagram'].map(ch => { const m = medBy(P, ch), b = base ? medBy(base, ch) : MED[ch]; return m != null && b ? `${ch}: median ${full(m)} against ${full(b)} (${ratioTxt(m / b)})` : null; }).filter(Boolean);
  const hasPartner = (r, name) => (r.partners || []).includes(name);
  const synFor = f => SYN.filter(r => (!f.partners || hasPartner(r, f.partners)) && (!f.seriesName || r.series === f.seriesName) && (!f.industry || r.industry === f.industry) && (!f.subject || r.subject === f.subject));
  const synWho = r => r.reposters ? `, reposted by ${r.reposters}` : '';
  // reach of the reposters' own networks, when the weekly read recorded follower counts
  // potential audience only: follower totals overlap and say nothing about how many people saw the repost
  const synNet = r => r.net ? ` Potential audience: the people who reposted it have ${full(r.net)} followers between them${r.atmF ? `, ${(r.net / r.atmF).toFixed(1)} times ATM's ${full(r.atmF)}` : ''} (not deduplicated, and not how many saw it${r.unk ? `; ${r.unk} reposter${r.unk === 1 ? "'s" : "s'"} follower count${r.unk === 1 ? ' is' : 's are'} unknown` : ''}).` : (r.unk ? ` The reposters' follower counts are unknown so far.` : '');
  const synSent = r => `Reposts that carried the reposter's own words took ${r.label} (${dateTxt(r.date)}) to ${r.lift.toFixed(1)} times its organic engagement: ${full(r.org + r.syn)} reactions, comments and reposts against ${full(r.org)} on ATM's post alone${synWho(r)}.${synNet(r)}`;
  const synSrc = `LinkedIn Reposts lists, ${synSpan}, reposts with the reposter's own words; engagement = reactions + comments + reposts`;

  function partnerProfile(f, P, name) {
    // 1. who appeared, with titles where on record
    const people = new Map();
    for (const p of [...P].sort((a, b) => a.date < b.date ? -1 : 1)) if (p.person && !people.has(norm(p.person))) people.set(norm(p.person), { name: p.person, title: titleOf(p), first: p.date, eng: 0, posts: 0 });
    for (const p of P) { const x = p.person && people.get(norm(p.person)); if (x) { x.eng += eng(p); x.posts++; } }
    const ppl = [...people.values()].sort((a, b) => b.eng - a.eng);
    const top = ppl.filter(x => SENIOR(x.title) === 'top');
    const list = ppl.slice(0, 6).map(x => `<li><b>${esc(x.name)}</b>${x.title ? `, ${esc(x.title)}` : ''} <span class="dim">· first featured ${dateTxt(x.first)}</span></li>`).join('');
    const titled = ppl.filter(x => x.title).length;
    const s1 = ppl.length ? `${ppl.length} ${ppl.length === 1 ? 'person' : 'people'} from ${name} ${ppl.length === 1 ? 'has' : 'have'} appeared on ATM since ${dateTxt(ppl.reduce((m, x) => x.first < m ? x.first : m, '9999'))}${top.length ? `, including ${top.slice(0, 2).map(x => `${x.name} (${x.title})`).join(' and ')}` : ''}.${titled < ppl.length ? ` ${titled ? `${titled} ha${titled === 1 ? 's' : 've'} a title on record.` : 'None has a title on record yet.'}` : ''}` : `No named guest from ${name} is on record in these posts yet.`;
    card('pp-audience', 'Who appeared', String(ppl.length), `${esc(s1)}${list ? `<ul class="plist">${list}</ul>` : ''}`,
      'post tags and post text; titles from the ATM Kitchen board and post copy', s1);
    // 2. consistency
    const b = beatCount(P), best = bestOf(P), lines = chLine(P);
    const s2 = `${b.n} of ${b.of} ${name} posts beat the median ATM post on their channel. ${lines.join('; ')}.${best ? ` Strongest: ${bestTxt(best)}.` : ''}`;
    card('pp-content', 'Consistency, not one hit', `${b.n} of ${b.of}`, esc(s2) + (best && best.url ? ` <a href="${esc(best.url)}" target="_blank" rel="noopener">Open the post</a>` : ''),
      `LinkedIn and Instagram analytics; medians of all ATM posts ${dateTxt(first)}–${dateTxt(last)}`, s2);
    // 3. relationship over time, best format and channel, repost lift where on record
    const months = new Set(P.map(p => monthKey(p.date))).size;
    const fm = {}; for (const p of P) { const k = `${p.ch === 'LinkedIn' ? 'LinkedIn' : 'Instagram'} ${String(p.fmt || 'post').toLowerCase()}s`; (fm[k] ??= []).push(p.reach / MED[p.ch]); }
    const bestFmt = Object.entries(fm).filter(([, v]) => v.length >= 2).map(([k, v]) => [k, median(v)]).sort((a, b) => b[1] - a[1])[0];
    const syn = synFor(f)[0];
    const s3 = `${P.length} post${P.length === 1 ? '' : 's'} across ${months} month${months === 1 ? '' : 's'}, most recently ${dateTxt(P.reduce((m, p) => p.date > m ? p.date : m, ''))}.${bestFmt ? ` ${bestFmt[0][0].toUpperCase() + bestFmt[0].slice(1)} did best, at ${bestFmt[1].toFixed(1)} times the channel median.` : ''}${syn ? ` ${synSent(syn)}` : ''}`;
    card('pp-amp', 'Relationship over time', String(P.length), `${bars(P, () => 1)}<p>${esc(s3)}</p>`,
      `posts by month, LinkedIn and Instagram${syn ? `; ${synSrc}` : ''}`, s3);
  }

  function seriesProfile(f, P, name) {
    // 1. the run: episodes and whether reach is rising
    const sorted = [...P].sort((a, b) => a.date < b.date ? -1 : 1), half = Math.floor(sorted.length / 2);
    const rel = p => p.reach != null && MED[p.ch] ? p.reach / MED[p.ch] : null;
    const early = median(sorted.slice(0, half).map(rel)), late = median(sorted.slice(half).map(rel));
    const trend = early && late ? (late > early * 1.15 ? 'rising' : late < early * 0.85 ? 'falling' : 'steady') : null;
    const s1 = `${P.length} post${P.length === 1 ? '' : 's'} in ${name} from ${dateTxt(sorted[0].date)} to ${dateTxt(sorted.at(-1).date)}.${trend ? ` Reach is ${trend}: the later half ran at ${late.toFixed(1)} times the channel median, against ${early.toFixed(1)} times for the earlier half.` : ''}`;
    card('pp-audience', 'The run so far', String(P.length), `${bars(P, () => 1, sorted[0].date)}<p>${esc(s1)}</p>`, 'posts by month; reach against each channel\'s median', s1);
    // 2. series against everything else
    const rest = ALL.filter(p => !P.includes(p)), lines = chLine(P, rest);
    const erS = median(P.map(p => p.er)), erR = median(rest.map(p => p.er));
    const mainRatio = (() => { const m = medBy(P, 'LinkedIn'), r = medBy(rest, 'LinkedIn'); return m && r ? m / r : null; })();
    const s2 = `${name} posts against all other ATM posts. ${lines.join('; ')}.${erS != null && erR != null ? ` Median engagement rate ${erS.toFixed(1)}% against ${erR.toFixed(1)}%.` : ''}`;
    card('pp-content', `${name} against the rest`, mainRatio ? ratioTxt(mainRatio) : '—', esc(s2), 'LinkedIn and Instagram analytics, medians per post', s2);
    // 3. who it featured, best episode, repost lift
    const pe = {}; for (const p of P) for (const x of p.partners) pe[x] = (pe[x] || 0) + eng(p);
    const topP = Object.entries(pe).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const best = bestOf(P), syn = synFor(f);
    const s3 = `${topP.length ? `Partners featured, by engagement: ${topP.map(([k, v]) => `${k} (${full(v)})`).join(', ')}. ` : ''}${best ? `Best post: ${bestTxt(best)}.` : ''}${syn.length ? ` Reposts with the reposter's own words took ${syn.slice(0, 2).map(r => `${r.label} to ${r.lift.toFixed(1)}×`).join(' and ')} its organic engagement.` : ''}`;
    card('pp-amp', 'Who it featured', syn.length ? `${syn[0].lift.toFixed(1)}×` : String(topP.length), esc(s3), `post tags and analytics${syn.length ? `; ${synSrc}` : ''}`, s3);
  }

  function industryProfile(f, P, name) {
    // 1. share of voice and how it performs
    const share = P.length / ALL.length * 100, b = beatCount(P);
    const rest = ALL.filter(p => !P.includes(p)), lines = chLine(P, rest);
    const s1 = `${name} accounts for ${share.toFixed(0)}% of ATM's posts (${P.length} of ${ALL.length}). Against the rest: ${lines.join('; ')}. ${b.n} of ${b.of} beat their channel's median.`;
    card('pp-audience', 'Share of voice', `${share.toFixed(0)}%`, `${bars(P, () => 1)}<p>${esc(s1)}</p>`, 'post tags and data/companies.csv; LinkedIn and Instagram analytics', s1);
    // 2. top partners
    const pe = {}; for (const p of P) for (const x of p.partners) { (pe[x] ??= { eng: 0, n: 0 }); pe[x].eng += eng(p); pe[x].n++; }
    const topP = Object.entries(pe).sort((a, b) => b[1].eng - a[1].eng).slice(0, 6);
    const s2 = `Top ${name} partners by engagement: ${topP.map(([k, v]) => `${k} (${v.n} post${v.n === 1 ? '' : 's'}, ${full(v.eng)})`).join('; ')}.`;
    card('pp-content', 'Top partners', String(Object.keys(pe).length), `<ul class="plist">${topP.map(([k, v]) => `<li><b>${esc(k)}</b> <span class="dim">· ${v.n} post${v.n === 1 ? '' : 's'}, ${full(v.eng)} reactions, comments and shares</span></li>`).join('')}</ul>`, 'post tags; engagement = reactions + comments + reposts or shares', s2);
    // 3. guest seniority
    const people = new Map(); for (const p of P) if (p.person && !people.has(norm(p.person))) people.set(norm(p.person), titleOf(p));
    const ts = [...people.values()], top = ts.filter(t => SENIOR(t) === 'top').length, sen = ts.filter(t => SENIOR(t) === 'senior').length, known = ts.filter(Boolean).length;
    const s3a = `${people.size} guests from ${name} companies have appeared. Of the ${known} with a title on record, ${top} are C-suite, president or founder and ${sen} are VP, head or director level.`;
    // repost lift across the industry's posts that drew reposts with the reposter's own words
    const syn = synFor(f), so = syn.reduce((a, r) => a + r.org, 0), ss = syn.reduce((a, r) => a + r.syn, 0);
    const s3b = syn.length ? ` On ${syn.length} ${name} post${syn.length === 1 ? '' : 's'}, reposts that carried the reposter's own words added ${full(ss)} engagements to ${full(so)} on ATM's posts (${((so + ss) / so).toFixed(1)} times in total). The biggest was ${syn[0].label} at ${syn[0].lift.toFixed(1)} times${synWho(syn[0])}.` : ` No repost with the reposter's own words is on record for ${name} posts in ${synSpan}.`;
    const s3 = s3a + s3b;
    card('pp-amp', 'Guest seniority and reposts', `${top + sen} of ${known}`, esc(s3), `titles from the ATM Kitchen board and post copy; ${synSrc}`, s3);
  }

  /* ---------- how the series and programs compare (Editorial tab, #brief-series) ---------- */
  try { seriesCompare(ALL, MED, SYN, last); } catch (e) { console.error('series compare', e); }

  const draw = () => {
    const f = { partners: $('pf-partner').value, seriesName: $('pf-series').value, industry: $('pf-industry').value, subject: $('pf-subject').value };
    const P = ALL.filter(p => (!f.partners || (p.partners || []).includes(f.partners)) && (!f.seriesName || p.seriesName === f.seriesName) && (!f.industry || p.industry === f.industry) && (!f.subject || p.subject === f.subject));
    const label = [f.subject, f.partners, f.seriesName, f.industry].filter(Boolean).join(' · ');
    drawTopPosts(P, label);
    const li = P.filter(p => p.ch === 'LinkedIn'), ig = P.filter(p => p.ch === 'Instagram');
    const liImpr = li.reduce((s, p) => s + (p.reach || 0), 0), igReach = ig.reduce((s, p) => s + (p.reach || 0), 0);
    const verb = f.partners || f.subject ? 'featuring' : 'in';
    $('pf-scope').innerHTML = P.length ? `<b>${P.length}</b> post${P.length === 1 ? '' : 's'}${label ? ` ${verb} <b>${esc(label)}</b>` : ''} from ${dateTxt(first)} to ${dateTxt(last)}: ${li.length} on LinkedIn, ${ig.length} on Instagram.` : `No posts match ${esc(label)}. Try a broader filter.`;
    if (!P.length) { ['pp-audience', 'pp-content', 'pp-amp'].forEach(id => $(id).innerHTML = ''); return; }
    const profile = f.partners || f.seriesName || f.industry;
    const audLine = `${dirPlus}% of ATM's LinkedIn followers are director level or above${adv ? `, and ${adv.value}% work in advertising services` : ''} (LinkedIn page admin, September).`;
    if (profile) {
      $('pf-scope').innerHTML += ` <span class="dim">Audience: ${esc(audLine)}</span>`;
      if (f.partners) partnerProfile(f, P, f.partners); else if (f.seriesName) seriesProfile(f, P, f.seriesName); else industryProfile(f, P, f.industry);
      return;
    }

    // 1. audience relevance
    const reachTxt = `${label ? `Posts featuring ${label}` : 'These posts'} drew ${full(liImpr)} LinkedIn impressions${ig.length ? ` and reached ${full(igReach)} Instagram accounts` : ''}.`;
    const aud = `${dirPlus}% of ATM's LinkedIn followers are director level or above${adv ? `, and ${adv.value}% work in advertising services` : ''}; ${topFn.join(' and ')} are the largest job functions.`;
    card('pp-audience', 'Audience relevance', `${dirPlus}%`, `${esc(aud)} ${esc(reachTxt)}`,
      'LinkedIn page admin, follower composition (September); post figures from LinkedIn and Instagram analytics',
      `${aud} ${reachTxt} (Source: LinkedIn page admin, September; LinkedIn and Instagram analytics, ${dateTxt(first)}–${dateTxt(last)}.)`);

    // 2. strongest piece of content: highest reach against its channel's median
    // a post that reached far but drew little engagement (often boosted) is weak proof, so prefer posts at or above the median engagement rate
    const ranked = P.filter(p => p.reach != null).sort((a, b) => b.reach / MED[b.ch] - a.reach / MED[a.ch]);
    const best = ranked.find(p => p.er != null && ERM[p.ch] != null && p.er >= ERM[p.ch]) || ranked[0];
    if (best) {
      const x = best.reach / MED[best.ch], unit = best.ch === 'LinkedIn' ? 'impressions' : 'accounts reached';
      const who = best.person ? `${best.person}${best.company ? ` (${best.company})` : ''}` : `"${cut((best.title || '').split(/(?<=[.!?])\s/)[0], 80)}"`;
      const sent = `${who}, ${best.ch}, ${dateTxt(best.date)}: ${full(best.reach)} ${unit}, ${x.toFixed(1)} times the median ATM ${best.ch} post${best.er != null && ERM[best.ch] ? `, with ${article(best.er.toFixed(1))} ${best.er.toFixed(1)}% engagement rate against ${article(ERM[best.ch].toFixed(1))} ${ERM[best.ch].toFixed(1)}% median` : ''}${best.comments ? ` and ${full(best.comments)} comment${best.comments === 1 ? '' : 's'}` : ''}.`;
      card('pp-content', 'Strongest content example', `${x.toFixed(1)}×`, esc(sent) + (best.url ? ` <a href="${esc(best.url)}" target="_blank" rel="noopener">Open the post</a>` : ''),
        `${best.ch} analytics; median of all ${best.ch} posts ${dateTxt(first)}–${dateTxt(last)} (${full(MED[best.ch])})`, sent);
    }

    // 3. partner amplification
    const synHit = synFor(f);
    const amp = P.reduce((s, p) => s + (p.amp || 0), 0), topAmp = P.filter(p => p.amp).sort((a, b) => b.amp - a.amp)[0];
    if (synHit.length) {
      const r = synHit[0];
      const sent = synSent(r);
      card('pp-amp', 'Partner amplification', `${r.lift.toFixed(1)}×`, esc(sent) + (synHit.length > 1 ? ` <span class="dim">${synHit.slice(1, 3).map(s => `${esc(s.label)}: ${s.lift.toFixed(1)}×`).join('; ')}.</span>` : ''),
        synSrc, sent);
    } else {
      const sent = `${label ? `Posts featuring ${label}` : 'These posts'} were reposted or shared ${full(amp)} times${topAmp ? `; the most shared was ${topAmp.person || `"${cut((topAmp.title || '').split(/(?<=[.!?])\s/)[0], 60)}"`} (${topAmp.ch}, ${dateTxt(topAmp.date)}, ${full(topAmp.amp)})` : ''}.`;
      card('pp-amp', 'Partner amplification', full(amp), `${esc(sent)} <span class="dim">No repost with the reposter's own words is on record for this selection in ${esc(synSpan)}.</span>`,
        'LinkedIn reposts and Instagram shares, per post', sent);
    }
  };
  /* top posts for the current filters: the 50 highest by the chosen sort, all time or the last 30 days */
  const CAP = 50; let tpWin = 'all', tpKey = 'reach', tpDir = 'desc', tpLast = [], tpLabel = '';
  const TCOLS = [
    { k: 'date', label: 'Date', show: p => `<span class="dim">${mdy(p.date)}</span>` },
    { k: 'ch', label: 'Channel', show: p => p.ch === 'LinkedIn' ? 'LI' : 'IG' },
    { k: 'subject', label: 'Subject', show: p => p.subject ? esc(p.subject) : '<span class="dim">—</span>' },
    { k: 'company', label: 'Company', show: p => p.company ? esc(p.company) : '<span class="dim">—</span>' },
    { k: 'title', label: 'Post', cls: 'post', show: p => (p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(cut(p.title, 110))}</a>` : esc(cut(p.title, 110))) },
    { k: 'reach', label: 'Impr / reach', num: 1, cls: 'num', show: p => full(p.reach) },
    { k: 'x', label: 'Vs median', num: 1, cls: p => 'num' + (p.x != null && p.x >= 1 ? ' beat' : ''), show: p => p.x == null ? '—' : p.x.toFixed(1) + '×' },
    { k: 'er', label: 'Eng. rate', num: 1, cls: p => 'num' + (p.er != null && ERM[p.ch] != null && p.er >= ERM[p.ch] ? ' beat' : ''), show: p => p.er == null ? '—' : p.er.toFixed(2) + '%' },
    { k: 'comments', label: 'Comments', num: 1, cls: 'num', show: p => full(p.comments) },
    { k: 'amp', label: 'Reposts / shares', num: 1, cls: 'num', show: p => full(p.amp) }
  ];
  ALL.forEach(p => { p.x = p.reach != null && MED[p.ch] ? p.reach / MED[p.ch] : null; });
  function drawTopPosts(P, label) {
    if (P) { tpLast = P; tpLabel = label; }
    const from = addDays(last, -29);
    const pool = tpLast.filter(p => tpWin === 'all' || p.date >= from);
    const c = TCOLS.find(x => x.k === tpKey);
    const rows = [...pool].sort((a, b) => {
      let x = a[tpKey], y = b[tpKey];
      if (c.num) { if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; }
      else { x = String(x ?? '').toLowerCase(); y = String(y ?? '').toLowerCase(); if (!x && y) return 1; if (!y && x) return -1; }
      const r = x < y ? -1 : x > y ? 1 : 0; return tpDir === 'asc' ? r : -r;
    }).slice(0, CAP);
    const t = $('pp-top');
    t.innerHTML = '<tr>' + TCOLS.map(c => `<th class="sortable" data-k="${c.k}"${c.k === tpKey ? ` aria-sort="${tpDir === 'asc' ? 'ascending' : 'descending'}"` : ''}>${c.label}${c.k === tpKey ? (tpDir === 'asc' ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>'
      + (rows.length ? rows.map(p => '<tr>' + TCOLS.map(c => `<td${c.cls ? ` class="${typeof c.cls === 'function' ? c.cls(p) : c.cls}"` : ''}>${c.show(p)}</td>`).join('') + '</tr>').join('') : `<tr><td colspan="${TCOLS.length}" class="dim">No posts in this window. Try All time.</td></tr>`);
    t.querySelectorAll('th.sortable').forEach(th => th.onclick = () => { const k = th.dataset.k, cc = TCOLS.find(x => x.k === k); if (tpKey === k) tpDir = tpDir === 'asc' ? 'desc' : 'asc'; else { tpKey = k; tpDir = cc.num ? 'desc' : 'asc'; } drawTopPosts(); });
    const span = tpWin === 'all' ? `from ${dateTxt(first)} to ${dateTxt(last)}` : `from ${dateTxt(from)} to ${dateTxt(last)}`;
    const sortName = c.label.toLowerCase();
    $('pp-top-title').textContent = tpLabel ? `Top posts: ${tpLabel}` : 'Top posts, all of ATM';
    $('pp-top-sub').innerHTML = pool.length > CAP
      ? `The top ${CAP} of ${full(pool.length)} posts ${span}, by ${esc(sortName)}. Click a header to re-rank all ${full(pool.length)}; add a filter above to narrow the list. Green beats the channel's median.`
      : `${pool.length ? `All ${full(pool.length)}` : 'No'} post${pool.length === 1 ? '' : 's'} ${span}, by ${esc(sortName)}. Click a header to sort. Green beats the channel's median.`;
  }
  document.querySelectorAll('[data-for="pptop"] button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('[data-for="pptop"] button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    tpWin = b.dataset.v; drawTopPosts();
  }));

  ['pf-partner', 'pf-series', 'pf-industry', 'pf-subject'].forEach(id => $(id).addEventListener('change', draw));
  $('pf-clear').addEventListener('click', () => { ['pf-partner', 'pf-series', 'pf-industry', 'pf-subject'].forEach(id => $(id).value = ''); draw(); });
  draw();
}


/* ---------- series and programs side by side ----------
   Every post tagged with a series (ATM Kitchen board, or the series named in the post) or a program (board),
   all channels and dates in the post data. Reach is each post's impressions (LinkedIn) or reach (Instagram)
   against its channel's median, so LinkedIn and Instagram posts can be pooled. Groups with fewer than
   MIN posts are listed last and marked: too few to judge. */
function seriesCompare(ALL, MED, SYN, last) {
  const MIN = 10, box = $('brief-series');
  if (!box) return;
  const rel = p => p.reach != null && MED[p.ch] ? p.reach / MED[p.ch] : null;
  const mean = a => { a = a.filter(x => x != null); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
  const stats = (name, P) => {
    const sorted = [...P].sort((a, b) => a.date < b.date ? -1 : 1), h = Math.floor(sorted.length / 2);
    const early = median(sorted.slice(0, h).map(rel)), late = median(sorted.slice(h).map(rel));
    const trend = sorted.length >= 6 && early && late ? (late > early * 1.15 ? 'Rising' : late < early * 0.85 ? 'Falling' : 'Steady') : '';
    const syn = SYN.filter(r => r.post && P.includes(r.post)), so = syn.reduce((a, r) => a + r.org, 0), ss = syn.reduce((a, r) => a + r.syn, 0);
    return { name, n: P.length, li: P.filter(p => p.ch === 'LinkedIn').length, ig: P.filter(p => p.ch === 'Instagram').length,
      reach: median(P.map(rel)), er: median(P.map(p => p.er)), com: mean(P.map(p => p.comments)), trend, early, late,
      lift: so ? (so + ss) / so : null, synN: syn.length, lastDate: sorted.at(-1)?.date || '' };
  };
  const group = key => { const m = new Map(); for (const p of ALL) for (const v of [].concat(p[key] || [])) if (v) (m.get(v) || m.set(v, []).get(v)).push(p); return m; };
  const order = rows => [...rows].sort((a, b) => ((b.n >= MIN) - (a.n >= MIN)) || ((b.reach ?? -1) - (a.reach ?? -1)));
  const ser = order([...group('seriesName')].map(([k, P]) => stats(k, P)));
  const SKIP_PROGRAMS = new Set(['One-off social', 'One-off moment']); // catch-alls, not programs to compare
  const prg = order([...group('programs')].filter(([k]) => !SKIP_PROGRAMS.has(k)).map(([k, P]) => stats(k, P)));
  const allCom = mean(ALL.map(p => p.comments)), allEr = median(ALL.map(p => p.er));
  const x = v => v == null ? '—' : `<span class="chg ${v >= 1.1 ? 'up' : v <= 0.9 ? 'down' : ''}">${v.toFixed(1)}×</span>`;
  const row = r => `<tr${r.n < MIN ? ' class="dim"' : ''}><td>${esc(r.name)}${r.n < MIN ? ' <span class="chip" style="white-space:nowrap">too few to judge</span>' : ''}</td>` +
    `<td class="num">${r.n}<span class="dim"> (${r.li} LI, ${r.ig} IG)</span></td><td class="num">${x(r.reach)}</td>` +
    `<td class="num">${r.er != null ? r.er.toFixed(1) + '%' : '—'}</td><td class="num">${r.com != null ? r.com.toFixed(1) : '—'}</td>` +
    `<td>${r.trend ? `<span class="chg ${r.trend === 'Rising' ? 'up' : r.trend === 'Falling' ? 'down' : ''}">${r.trend}</span>` : '<span class="dim">—</span>'}</td>` +
    `<td class="num">${r.lift ? `${r.lift.toFixed(2)}×<span class="dim"> (${r.synN})</span>` : '—'}</td><td class="nw">${dateTxt(r.lastDate)}</td></tr>`;
  const head = `<thead><tr><th>Name</th><th class="num">Posts</th><th class="num">Reach vs median</th><th class="num">Engagement rate</th><th class="num">Comments per post</th><th>Reach trend</th><th class="num">Repost lift (posts)</th><th>Latest</th></tr></thead>`;
  const lead = rows => {
    const ok = rows.filter(r => r.n >= MIN && r.reach != null);
    if (ok.length < 2) return '';
    const top = ok[0], low = ok.at(-1), com = [...ok].sort((a, b) => (b.com ?? 0) - (a.com ?? 0))[0], fall = ok.filter(r => r.trend === 'Falling');
    const andList = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
    return `Of those with ${MIN} or more posts, ${top.name} reached the most, at ${top.reach.toFixed(1)} times the channel median per post, and ${low.name} the least, at ${low.reach.toFixed(1)} times. ` +
      (com.com > allCom ? `${com.name} drew the most comments, ${com.com.toFixed(1)} per post against ${allCom.toFixed(1)} across all ATM posts.`
        : `None drew more comments per post than the ATM average of ${allCom.toFixed(1)}; ${com.name} came closest, at ${com.com.toFixed(1)}.`) +
      (fall.length ? ` Reach is falling for ${andList(fall.map(r => r.name))}: their later posts reached less than their earlier ones.` : '');
  };
  box.innerHTML = `<div class="card"><p class="sub" style="margin-top:0">${esc(lead(ser))}</p>
    <div class="tbl-wrap"><table class="mini">${head}<tbody>${ser.map(row).join('')}</tbody></table></div>
    <h4 style="margin:18px 0 6px">Programs</h4><p class="sub" style="margin-top:0">${esc(lead(prg))}</p>
    <div class="tbl-wrap"><table class="mini">${head}<tbody>${prg.map(row).join('')}</tbody></table></div>
    <p class="src">Posts on LinkedIn and Instagram from ${dateTxt(ALL.reduce((m, p) => p.date < m ? p.date : m, '9999'))} to ${dateTxt(last)}, tagged from the ATM Kitchen board (data/board_tags.csv) or the series named in the post. Reach vs median: each post's impressions (LinkedIn) or reach (Instagram) against its channel's median, so green is above the typical ATM post and red below. Engagement rate is the median per post; all ATM posts: ${allEr != null ? allEr.toFixed(1) + '%' : '—'}. Reach trend compares the later half of a group's posts with the earlier half. Repost lift: engagement on reposts that carried the reposter's own words, added to ATM's own, on the group's posts with such reposts (data/syndication.csv, September onward). Groups with fewer than ${MIN} posts are marked too few to judge.</p></div>`;
}

/* ---------- repost run log (data/repost_runs.csv): when LinkedIn's Reposts lists were last read ---------- */
function repostRuns(R) {
  const el = $('repost-runs');
  if (!el || !R.length) return;
  const runs = [...R].sort((a, b) => a.run_date < b.run_date ? -1 : 1), last = runs.at(-1), ok = runs.filter(r => r.status === 'ok').at(-1);
  const age = ok ? Math.round((Date.now() - new Date(ok.run_date + 'T12:00:00')) / 864e5) : null;
  const okTxt = ok ? `Reposts last read ${dateTxt(ok.run_date)} (${esc(ok.kind)} run): ${ok.posts_read || '?'} posts from ${dateTxt(ok.posts_from)} to ${dateTxt(ok.posts_to)}, ${ok.reposts} reposts, ${ok.with_words} with the reposter's own words.` : 'No repost read on record.';
  const warn = last.status !== 'ok' ? ` <span class="chg down">The ${dateTxt(last.run_date)} run did not complete: ${esc(last.note || 'no reason recorded')}.</span>`
    : age != null && age > 8 ? ` <span class="chg down">That is ${age} days ago; the weekly read may have been missed.</span>` : '';
  el.innerHTML = okTxt + warn + ' <span class="dim">Run log: data/repost_runs.csv.</span>';
}

/* ---------- record of past tests and standing practices (data/tests.csv) ---------- */
function tests(T) {
  const ORDER = ['Running', 'Keep doing', 'No clear effect', 'Not decided', 'Not measured', 'Stopped'];
  const CLS = { 'Running': 'run', 'Keep doing': 'keep', 'No clear effect': 'none', 'Not decided': 'open', 'Not measured': 'open', 'Stopped': 'stop' };
  const rows = T.filter(r => r.name).sort((a, b) => (ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict)) || (a.started < b.started ? 1 : -1));
  const present = ORDER.filter(v => rows.some(r => r.verdict === v));
  let cur = '';
  const seg = $('test-seg');
  const draw = () => {
    seg.innerHTML = [['', `All (${rows.length})`]].concat(present.map(v => [v, `${v} (${rows.filter(r => r.verdict === v).length})`]))
      .map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('');
    seg.querySelectorAll('button').forEach(b => b.onclick = () => { cur = b.dataset.v; draw(); });
    $('brief-tests').innerHTML = rows.filter(r => !cur || r.verdict === cur).map(r => `<article class="test-row">
      <span class="pill ${CLS[r.verdict] || 'open'}"><i></i>${esc(r.verdict)}</span>
      <div><h4>${esc(r.name)}<span class="when">since ${esc(dateTxt(r.started))}</span></h4>
      <div class="chips">${(r.area || '').split(';').filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>
      <p>${esc(r.evidence)}</p>
      ${r.adherence ? `<p><b>Followed:</b> ${esc(r.adherence)}</p>` : ''}
      ${r.next_step ? `<p><b>Next:</b> ${esc(r.next_step)}</p>` : ''}
      <p class="meta">Source: ${esc(r.source || '—')}</p></div></article>`).join('') || '<p class="dim">Nothing recorded yet.</p>';
  };
  draw();
}

/* ---------- newsletter subject-line tests (data/newsletter/subject_tests.csv, from beehiiv) ----------
   Each test sends every line to an equal share of a sample for one hour, then the line with the most unique opens goes
   to everyone else. A gap counts as clear when a two-proportion test puts it beyond what chance would produce 95 times in 100. */
const zTwo = (o1, n1, o2, n2) => { const p = (o1 + o2) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); return se ? (o1 / n1 - o2 / n2) / se : 0; };
function subjectTests(R) {
  const host = $('brief-subjects'); if (!host) return;
  if (!R.length) { host.innerHTML = '<p class="dim">No subject-line tests on file yet.</p>'; return; }
  const byPost = new Map(); for (const r of R) (byPost.get(r.post_id) || byPost.set(r.post_id, []).get(r.post_id)).push({ ...r, n: +r.delivered, o: +r.unique_opens, rate: +r.unique_opens / +r.delivered * 100 });
  const tests = [...byPost.values()].map(L => {
    L.sort((a, b) => b.rate - a.rate);
    const win = L.find(x => x.winner === 'yes') || L[0], ru = L.find(x => x !== win);
    const z = ru ? zTwo(win.o, win.n, ru.o, ru.n) : 0;
    return { date: L[0].date, title: L[0].send_title, pct: L[0].sample_pct, lines: L, win, ru, gap: ru ? win.rate - ru.rate : 0, clear: z >= 1.96, control: win.role === 'control' };
  }).sort((a, b) => a.date < b.date ? 1 : -1);
  const clear = tests.filter(t => t.clear);
  // style against style, compared inside each test that tried both, since base open rates differ from send to send
  const within = (a, b) => { const d = []; for (const t of tests) { const A = t.lines.filter(x => x.style === a), B = t.lines.filter(x => x.style === b); if (!A.length || !B.length) continue;
      const m = L => L.reduce((s, x) => s + x.rate, 0) / L.length; d.push({ t, diff: m(A) - m(B) }); } return d; };
  const nh = within('names', 'hook'), tc = within('title case', 'lowercase');
  const verdict = c => c ? 'a clear win' : 'too close to call';
  const lead = [`${tests.length} test${tests.length === 1 ? '' : 's'} since ${dateTxt(tests.at(-1).date)}. ${clear.length ? `${(['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][clear.length] || clear.length)} produced a clear winner (${clear.map(t => dateTxt(t.date)).join(', ')}); the rest` : 'None produced a clear winner: every gap'} fell within what chance alone would produce, given about ${full(Math.round(median(tests.map(t => t.win.n)) / 10) * 10)} people per line over one hour.`];
  if (nh.length) { const up = nh.filter(x => x.diff > 0).length, avg = nh.reduce((s, x) => s + x.diff, 0) / nh.length;
    lead.push(`Lines that list two or more people or brands beat single-hook lines in ${up} of the ${nh.length} tests that tried both, by ${Math.abs(avg).toFixed(1)} points on average${up === nh.length && nh.length >= 5 ? '. No single gap was clear, but a lead in every test is unlikely to be chance alone; a few more tests would settle it' : up === nh.length ? '. No single gap was clear, and that is too few tests to call it a pattern yet' : ''}.`); }
  if (tc.length) { const up = tc.filter(x => x.diff > 0), cl = tests.filter(t => t.clear && tc.some(x => x.t === t));
    const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
    lead.push(`Capitalization was tested ${tc.length} times: title case won ${times(up.length)}${cl.length ? `${up.length === cl.length ? ',' : ', including'} the ${cl.length === 1 ? 'one clear result' : 'clear results'} (${cl.map(t => `${dateTxt(t.date)}, by ${t.gap.toFixed(1)} points`).join('; ')})` : ''}, and lowercase won ${times(tc.length - up.length)} by gaps within chance.`); }
  const three = tests.filter(t => t.lines.length >= 3).length;
  const rec = three ? `Recommend testing two lines instead of three. With three, each line goes to about a third of the sample, so only large gaps can be read; ${three} of the ${tests.length} tests split three ways.` : '';
  const style = s => ({ names: 'Names', hook: 'Single hook', event: 'Event', 'title case': 'Title case', lowercase: 'Lowercase' }[s] || s || '—');
  const rows = tests.map(t => t.lines.map((x, i) => `<tr${i === 0 ? ' class="first"' : ''}><td>${i === 0 ? dateTxt(t.date) : ''}</td><td class="sl${x === t.win ? ' win' : ''}">${esc(x.subject_line)}${x.role === 'control' ? ' <span class="dim">(control)</span>' : ''}</td><td>${style(x.style)}</td><td class="num${x === t.win ? ' win' : ''}">${x.rate.toFixed(1)}%</td><td class="num">${full(x.n)}</td><td>${i === 0 ? `${x === t.win ? 'Won' : ''} ${t.ru ? `by ${t.gap.toFixed(1)} pts: ${verdict(t.clear)}` : ''}` : (x === t.win ? 'Won' : '')}</td></tr>`).join('')).join('');
  host.innerHTML = `<div class="subj-lead">${lead.map(x => `<p>${esc(x)}</p>`).join('')}${rec ? `<p><b>${esc(rec)}</b></p>` : ''}</div>
    <div class="tblwrap tall"><table class="posts subj-tbl"><tr><th>Send</th><th>Subject line</th><th>Style</th><th>Opened, first hour</th><th>Delivered</th><th>Result</th></tr>${rows}</table></div>
    <p class="src">Source: beehiiv A/B test results per send. Opens are unique opens in the test's first hour on a ${[...new Set(tests.map(t => t.pct + '%'))].join(' or ')} sample, so they run below the send's final open rate. Clear means the gap between the winner and the next line is beyond what chance would produce 95 times in 100 (two-proportion test). Names: lists two or more people or brands. Single hook: one idea, which may name one person.</p>`;
}

/* ---------- coming up: roadmap overlaps and event pitches (Client and partner proof, #pp-coming) ----------
   data/roadmap.csv is the ATM Optimization Roadmap (Idea Bank, Scheduled and Running items), refreshed by tools/roadmap.py.
   data/event_fit.csv names, per event item, the partners it fits and one pitch line. Partner project counts come from
   the ATM Kitchen board (data/board_tags.csv). The cards follow the partner and industry filters. */
const LANES = [
  { type: 'Campaign', c: 'var(--s1)' }, { type: 'Content initiative', c: 'var(--s2)' }, { type: 'Platform', c: 'var(--s3)' },
  { type: 'Measurement', c: 'var(--warn)' }, { type: 'Paid ads', c: 'var(--s4)' }, { type: 'Event', c: 'var(--s7)' }];
const MAX_OV = 6; // overlaps listed per card, campaigns first
const ALWAYS_ON = 180; // items running longer than this many days are background, not an overlap
const shortName = s => cut(String(s).replace(/^(EVENT|SERIES|CLIENT SERIES|SERIES LAUNCH):\s*/i, ''), 44);
const dayNum = iso => Date.parse(iso + 'T12:00:00Z') / 864e5;
const span = r => r.start && r.end ? dayNum(r.end) - dayNum(r.start) + 1 : 0;
const rangeTxt = r => !r.start ? 'dates to come' : (r.start === r.end ? dateTxt(r.start) : `${dateTxt(r.start)} to ${dateTxt(r.end)}`) + (r.est ? ' (est. dates)' : '');
/* events with no dates on the board yet take the estimate in data/event_fit.csv (last year's dates moved to the same weekdays);
   dates added on the board win */
const withEstimates = (R, FIT) => { const est = new Map(FIT.filter(f => f.est_start).map(f => [String(f.item_id), f]));
  return R.map(r => !r.start && est.has(String(r.item_id)) ? Object.assign({}, r, { start: est.get(String(r.item_id)).est_start, end: est.get(String(r.item_id)).est_end || est.get(String(r.item_id)).est_start, est: true }) : r); };

/* the starter prompt behind "Build a pitch in Claude": the event, the roadmap around it, and each partner's record on ATM
   from the tagged post data (posts, how many beat the channel median, the strongest post) */
function pitchPrompt({ ev, F, partners, overlaps, fp }) {
  const { posts, med } = TAGGED, x = p => med[p.ch] ? p.reach / med[p.ch] : null;
  const rec = ({ p, n }) => {
    const mine = posts.filter(q => (q.partners || []).includes(p) && q.reach != null);
    if (!mine.length) return `- ${p}: ${n ? `${n} project${n === 1 ? '' : 's'} on the ATM Kitchen board, ` : ''}no tagged ATM posts yet.`;
    const above = mine.filter(q => x(q) >= 1).length, best = mine.slice().sort((a, b) => (x(b) || 0) - (x(a) || 0))[0];
    const who = [best.person, best.company].filter(Boolean).join(', ');
    return `- ${p}: ${n ? `${n} project${n === 1 ? '' : 's'} on the ATM Kitchen board; ` : ''}${mine.length} ATM post${mine.length === 1 ? '' : 's'} since ${dateTxt(mine.reduce((m, q) => q.date < m ? q.date : m, '9999'))}, ${above} above ATM's median reach. Strongest: ${best.ch}, ${dateTxt(best.date)}${who ? `, ${who}` : ''}, ${fmt(best.reach)} ${best.ch === 'LinkedIn' ? 'impressions' : 'reach'} (${x(best).toFixed(1)} times the median): "${cut(best.title || best.text || '', 140)}"`;
  };
  const focus = fp && partners.some(q => q.p === fp) ? fp : '';
  return `I'm on the ATM team. ATM is a B2B media publisher covering advertising, technology and media, with interview series, event coverage and client series on LinkedIn, Instagram, YouTube, atm.media and a newsletter. Help me build a pitch around an upcoming event${focus ? ` for ${focus}` : ''}.

Event: ${shortName(ev.item)}, ${rangeTxt(ev)}${ev.est ? '. The dates are estimated from last year\'s; say so in anything written for the partner' : ''}.
Idea from our roadmap: ${F.pitch || ev.goal || 'none written yet'}
On ATM's roadmap at the same time: ${overlaps.length ? overlaps.map(w => `${shortName(w.item)} (${laneName(w.type)}, ${w.status}, ${rangeTxt(w)})`).join('; ') : 'nothing else'}.

Partners it fits, with their record on ATM (from the ATM dashboard's post data, LinkedIn and Instagram):
${(focus ? partners.filter(q => q.p === focus) : partners).map(rec).join('\n') || '- none listed yet'}

${focus ? `Write for ${focus}` : 'First recommend which partner to lead with and why, then write for that partner'}: a one-paragraph pitch; three content ideas tied to the event and ATM's formats; the proof points to cite, using only the figures above; and a short email I could send. Ask me what you need to know about the partner relationship before you write the email. House rules: no em dashes; "ATM", never "ATM Media"; the partner's name first in any "X x ATM" pairing; DIRECTV in capitals; dentsu lowercase. Never include fees, prices or budgets.`;
}

function comingUp(R, FIT, BT, companies) {
  const host = $('pp-coming'); if (!host) return;
  if (!R.length) { host.innerHTML = '<p class="dim">The roadmap export has not run yet.</p>'; return; }
  const projects = new Map(); for (const r of BT) for (const p of String(r.partner || '').split(', ').filter(Boolean)) projects.set(p, (projects.get(p) || 0) + 1);
  const industryOf = new Map(companies.map(c => [c.partner, c.industry]));
  const fit = new Map(FIT.map(f => [String(f.item_id), { partners: f.partners.split(';').map(x => x.trim()).filter(Boolean), pitch: f.pitch }]));
  const today = localISO(), horizon = addDays(today, 90);
  const events = R.filter(r => r.type === 'Event');
  const work = R.filter(r => r.type !== 'Event' && r.type !== 'Process optimization' && r.start && span(r) <= ALWAYS_ON);
  const overlapsOf = ev => work.filter(w => w.start <= ev.end && w.end >= ev.start);
  const PITCH = new Map();

  const draw = () => {
    const fp = $('pf-partner').value, fi = $('pf-industry').value;
    const keep = ev => { const F = fit.get(String(ev.item_id)); if (!fp && !fi) return true; if (!F) return false;
      return F.partners.some(p => (!fp || p === fp) && (!fi || industryOf.get(p) === fi)); };
    const soon = events.filter(e => e.start && e.end >= today && e.start <= horizon && keep(e)).sort((a, b) => a.start < b.start ? -1 : 1);
    const later = events.filter(e => (!e.start || e.start > horizon) && keep(e));
    const scope = [fp, fi].filter(Boolean).join(' · ');
    const cards = soon.map(ev => {
      const F = fit.get(String(ev.item_id)) || { partners: [], pitch: ev.goal };
      const ov = overlapsOf(ev), tests = ov.filter(w => w.type === 'Measurement');
      const rank = w => LANES.findIndex(l => l.type === w.type) * 10 + (w.status === 'Idea Bank' ? 5 : 0);
      const all = ov.filter(w => w.type !== 'Measurement').sort((a, b) => rank(a) - rank(b) || (a.start < b.start ? -1 : 1));
      const rest = all.slice(0, MAX_OV), more = all.length - rest.length;
      const chip = w => `<span class="chip" title="${esc(laneName(w.type))}, ${esc(w.status)}, ${esc(rangeTxt(w))}"><i style="background:${laneOf(w.type).c}"></i>${esc(shortName(w.item))}${w.status === 'Idea Bank' ? ' (idea)' : ''}</span>`;
      const partners = F.partners.map(p => ({ p, n: projects.get(p) || 0 })).sort((a, b) => (b.p === fp) - (a.p === fp) || b.n - a.n);
      const pLine = partners.map(x => `${x.p}${x.n ? ` (${x.n} project${x.n === 1 ? '' : 's'})` : ''}`).join(', ');
      PITCH.set(String(ev.item_id), { ev, F, partners, overlaps: all, fp });
      return `<article class="card coming-card"><div class="coming-when">${esc(rangeTxt(ev))}</div><div>
        <h3>${esc(shortName(ev.item))}</h3>
        ${F.pitch ? `<p>${esc(F.pitch)}</p>` : ''}
        ${rest.length ? `<div class="coming-ov"><b>Overlaps with</b> ${rest.map(chip).join(' ')}${more ? `<span class="ov-rest" hidden> ${all.slice(MAX_OV).map(chip).join(' ')}</span> <button type="button" class="ov-more" aria-expanded="false">and ${more} more</button>` : ''}</div>` : '<p class="coming-ov dim">Nothing else on the roadmap runs that week.</p>'}
        ${partners.length ? `<p class="coming-ov"><b>Pitch to</b> ${partners.map(x => `<span class="chip${x.p === fp ? ' on' : ''}">${esc(x.p)}${x.n ? ` · ${x.n}` : ''}</span>`).join(' ')}</p>` : ''}
        ${tests.length ? `<p class="coming-warn">Read with care: ${tests.map(w => esc(shortName(w.item))).join(' and ')} run${tests.length === 1 ? 's' : ''} through this event, so its result may reflect the event.</p>` : ''}
        <button type="button" class="copy-btn pitch-btn" data-item="${esc(String(ev.item_id))}">Build a pitch in Claude</button><p class="pitch-note sub" hidden></p></div></article>`;
    });
    host.innerHTML = (cards.length ? cards.join('') : `<p class="dim">No events in the next 90 days${scope ? ` fit ${esc(scope)}` : ''}.</p>`)
      + (later.length ? `<p class="sub coming-later"><b>Later${scope ? ` for ${esc(scope)}` : ''}:</b> ${later.sort((a, b) => (a.start || '9999') < (b.start || '9999') ? -1 : 1).map(e => `${esc(shortName(e.item))} (${esc(e.start ? dateTxt(e.start) + (e.est ? ', est.' : '') : 'dates to come')}${e.status === 'Idea Bank' ? ', idea' : ''})`).join(', ')}.</p>` : '');
    host.querySelectorAll('.ov-more').forEach(b => b.onclick = () => { const r = b.previousElementSibling, open = r.hidden; r.hidden = !open; b.setAttribute('aria-expanded', String(open)); b.textContent = open ? 'show fewer' : `and ${r.querySelectorAll('.chip').length} more`; });
    host.querySelectorAll('.pitch-btn').forEach(b => b.onclick = () => {
      const url = 'https://claude.ai/new?q=' + encodeURIComponent(pitchPrompt(PITCH.get(b.dataset.item)));
      const w = window.open(url, '_blank', 'noopener'), note = b.nextElementSibling; note.hidden = false;
      note.innerHTML = w ? 'Opened a new Claude chat with the event, the roadmap around it and each partner\'s record on ATM. Pick the partner there and refine.' : `Your browser blocked the new tab. <a href="${url}" target="_blank" rel="noopener">Open the pitch in Claude</a>.`;
    });
  };
  ['pf-partner', 'pf-industry'].forEach(id => $(id).addEventListener('change', draw));
  $('pf-clear').addEventListener('click', draw);
  draw();
}

/* ---------- roadmap and experiments tab (#brief-roadmap) ----------
   One calendar for every type: all items share the timeline, coloured by type, with the legend below, so a month reads
   across campaigns, content, platform, measurement, paid ads and events at once. Beside it: the week's experiments and the
   optimizations that start in the next 30 days. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const laneOf = t => LANES.find(l => l.type === t) || { type: t, c: 'var(--muted)' };
const laneName = t => t === 'Content initiative' ? 'Content' : t;

function roadmapTab(R) {
  const mapHost = $('rm-map'), legend = $('rm-legend'), soonHost = $('rm-soon'); if (!mapHost) return;
  if (!R.length) { mapHost.innerHTML = '<p class="dim">The roadmap export has not run yet.</p>'; soonHost.innerHTML = ''; return; }
  const today = localISO();
  let months = 6, lastW = 0;
  const draw = force => {
    const w = Math.max(560, Math.floor(mapHost.clientWidth)); if (!mapHost.clientWidth || (!force && w === lastW)) return; lastW = w;
    roadmapMap(R, mapHost, legend, today, months, w);
  };
  $('rm-seg').querySelectorAll('button').forEach(b => b.onclick = () => {
    months = Number(b.dataset.m); $('rm-seg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); draw(true);
  });
  window.ATMRoadmapDraw = () => draw(false);
  if (window.ResizeObserver) new ResizeObserver(() => draw(false)).observe(mapHost);
  draw(true);

  // optimizations starting soon: scheduled or running work (not events) that starts in the next 30 days, or started in the last 14
  const soon = R.filter(r => r.type !== 'Event' && r.status !== 'Idea Bank' && r.start && r.start <= addDays(today, 30) && r.start >= addDays(today, -14) && (!r.end || r.end >= today))
    .sort((a, b) => a.start < b.start ? -1 : 1);
  const MAX = 8, ideas = R.filter(r => r.status === 'Idea Bank' && r.type !== 'Event').length;
  soonHost.innerHTML = (soon.length ? `<ul>${soon.slice(0, MAX).map(r => `<li><i style="background:${laneOf(r.type).c}"></i><div>${esc(shortName(r.item))}<div class="when">${esc(laneName(r.type))} · ${esc(r.status)} · ${esc(r.start < today ? 'started ' + dateTxt(r.start) : rangeTxt(r))}</div></div></li>`).join('')}</ul>${soon.length > MAX ? `<p class="sub">And ${soon.length - MAX} more on the calendar.</p>` : ''}`
    : '<p class="dim">Nothing scheduled starts in the next 30 days.</p>') + (ideas ? `<p class="sub" style="margin-top:10px">${ideas} more idea${ideas === 1 ? '' : 's'} wait in the Idea Bank, dashed on the calendar.</p>` : '');
}

function roadmapMap(R, host, legend, today, nMonths, W) {
  const m0 = today.slice(0, 7) + '-01', d0 = dayNum(m0);
  const end = new Date(m0 + 'T12:00:00Z'); end.setUTCMonth(end.getUTCMonth() + nMonths); const d1 = dayNum(end.toISOString().slice(0, 10));
  const X0 = 8, PW = W - X0 - 8, X = iso => X0 + Math.max(0, Math.min(1, (dayNum(iso) - d0) / (d1 - d0))) * PW;
  const items = R.filter(r => r.start && r.type !== 'Process optimization' && span(r) <= ALWAYS_ON && dayNum(r.end) >= d0 && dayNum(r.start) < d1)
    .sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : LANES.findIndex(l => l.type === a.type) - LANES.findIndex(l => l.type === b.type));
  const months = Array.from({ length: nMonths }, (_, i) => { const d = new Date(m0 + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + i); return d.toISOString().slice(0, 10); });
  const RH = 19, TOP = 48, placed = [];
  // events first, in rows of their own at the top; everything else packs below them
  const pack = (list, base) => { const rows = [];
    for (const r of list) {
      const L = laneOf(r.type), pt = span(r) <= 5, xs = pt ? X(r.start) - 6 : X(r.start), xe = pt ? xs + 12 : Math.max(X(r.end), xs + 6);
      const name = cut(shortName(r.item), 34) + (r.status === 'Idea Bank' ? ' (idea)' : '') + (r.est ? ' (est.)' : ''), tw = name.length * 6.1;
      const inside = xe - xs > tw + 14, left = !inside && xe + 6 + tw > W - 8;
      const lx = inside ? xs + 7 : left ? xs - 6 : xe + 6, from = left ? xs - 6 - tw - 8 : xs, to = inside || left ? xe + 4 : xe + 6 + tw + 10;
      let k = rows.findIndex(e => e <= from); if (k < 0) { k = rows.length; rows.push(0); } rows[k] = to;
      placed.push({ r, L, xs, xe, lx, left, name, k: base + k, pt });
    }
    return rows.length; };
  const nEv = pack(items.filter(r => r.type === 'Event'), 0), SEP = nEv ? 8 : 0;
  const nAll = nEv + pack(items.filter(r => r.type !== 'Event'), nEv);
  const rows = { length: nAll };
  const H = TOP + rows.length * RH + SEP + 10;
  let body = '';
  for (const p of placed) {
    const cy = TOP + p.k * RH + (p.k >= nEv ? SEP : 0) + 10, idea = p.r.status === 'Idea Bank';
    body += `<g><title>${esc(p.r.item)}: ${esc(laneName(p.r.type))}, ${esc(p.r.status)}, ${esc(rangeTxt(p.r))}</title>${p.pt ? `<path d="M${(p.xs + 6).toFixed(1)} ${cy - 7}l7 7l-7 7l-7 -7z" style="fill:${p.L.c};stroke:${p.L.c}" class="rm-bar pt${idea ? ' idea' : ''}${p.r.est ? ' est' : ''}"/>` : `<rect x="${p.xs.toFixed(1)}" y="${cy - 7}" width="${(p.xe - p.xs).toFixed(1)}" height="14" rx="7" style="fill:${p.L.c};stroke:${p.L.c}" class="rm-bar${idea ? ' idea' : ''}"/>`}<text x="${p.lx.toFixed(1)}" y="${cy + 4}" class="rm-name"${p.left ? ' text-anchor="end"' : ''}>${esc(p.name)}</text></g>`;
  }
  // event weeks: shaded by how many other types run alongside the event that week
  let strip = '';
  for (let a = d0; a < d1; a += 7) {
    const b = a + 6, on = items.filter(r => dayNum(r.start) <= b && dayNum(r.end) >= a), ev = on.filter(r => r.type === 'Event'); if (!ev.length) continue;
    const types = new Set(on.filter(r => r.type !== 'Event').map(r => r.type)).size, wk = new Date(a * 864e5).toISOString().slice(0, 10);
    const x = X(wk), x2 = X(new Date((Math.min(a + 7, d1)) * 864e5).toISOString().slice(0, 10));
    strip += `<rect x="${x.toFixed(1)}" y="30" width="${Math.max(2, x2 - x - 1).toFixed(1)}" height="8" class="rm-hot h${Math.max(1, Math.min(types, 4))}"><title>Week of ${dateTxt(wk)}: ${ev.map(r => esc(shortName(r.item))).join(', ')}, alongside ${types} other type${types === 1 ? '' : 's'}</title></rect>`;
  }
  const axis = months.map((m, i) => `<line x1="${X(m).toFixed(1)}" x2="${X(m).toFixed(1)}" y1="2" y2="${H - 6}" class="rm-grid"/><text x="${(X(m) + 5).toFixed(1)}" y="18" class="rm-month">${MONTHS[Number(m.slice(5, 7)) - 1]}${i === 0 || m.slice(5, 7) === '01' ? ` ${m.slice(0, 4)}` : ''}</text>`).join('');
  const nowX = X(today).toFixed(1);
  if (nEv && nAll > nEv) body = `<line x1="8" x2="${W - 8}" y1="${TOP + nEv * RH + SEP / 2 + 1}" y2="${TOP + nEv * RH + SEP / 2 + 1}" class="rm-sep"/>` + body;
  host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="ATM Optimization Roadmap for the next ${nMonths} months, all types on one timeline">${axis}${strip}${body}<line x1="${nowX}" x2="${nowX}" y1="26" y2="${H - 6}" class="rm-now"/></svg>`;
  $('rm-title').textContent = `On the roadmap, ${MONTHS[Number(m0.slice(5, 7)) - 1]} ${m0.slice(0, 4)} to ${months.at(-1) ? MONTHS[Number(months.at(-1).slice(5, 7)) - 1] + ' ' + months.at(-1).slice(0, 4) : ''}`;
  const count = t => items.filter(r => r.type === t).length;
  legend.innerHTML = LANES.filter(l => count(l.type)).map(l => `<span style="color:${l.c}"><i style="background:color-mix(in srgb, ${l.c} 25%, transparent)"></i><span style="color:var(--ink2)">${esc(laneName(l.type))} <b>${count(l.type)}</b></span></span>`).join('')
    + `<span><i class="dash" style="color:var(--ink2)"></i>Idea Bank</span><span><i class="dia" style="background:var(--ink2);border:0"></i>Five days or less</span><span>Events sit in the top rows; (est.) marks dates estimated from last year</span><span><i class="hot"></i>Event week (darker: more types that week)</span><span><i class="now"></i>Today</span>`;
}

Promise.all([window.ATMDailyReady, window.ATMScoreReady]).then(async ([S]) => {
  if (!S || !S.POSTS) return;
  const [B, companies, syn, senior, func, execs, T, BT, RR, SJ, ST, RM, EF] = await Promise.all([getCSV('data/briefings.csv'), getCSV('data/companies.csv'),
    getCSV('data/syndication.csv'), getCSV('data/scorecard/charts/c-senior.csv'), getCSV('data/scorecard/charts/c-func.csv'), getCSV('data/execs.csv'), getCSV('data/tests.csv'), getCSV('data/board_tags.csv'), getCSV('data/repost_runs.csv'), getCSV('data/subjects.csv'), getCSV('data/newsletter/subject_tests.csv'), getCSV('data/roadmap.csv'), getCSV('data/event_fit.csv')]);
  const meta = B.find(r => r.kind === 'meta');
  if (meta) $('brief-eyebrow').textContent = `Briefings · ${meta.title}`;
  try { editorial(B, S); } catch (e) { console.error('editorial briefing', e); }
  try { tests(T); } catch (e) { console.error('tests', e); }
  try { subjectTests(ST); } catch (e) { console.error('subject tests', e); }
  try { repostRuns(RR); } catch (e) { console.error('repost runs', e); }
  try { proof(S, companies, syn, senior, func, execs, BT, SJ); } catch (e) { console.error('proof briefing', e); }
  const RME = withEstimates(RM, EF);
  try { comingUp(RME, EF, BT, companies); } catch (e) { console.error('coming up', e); }
  try { roadmapTab(RME); } catch (e) { console.error('roadmap tab', e); }
  document.documentElement.dataset.briefReady = '1';
});
})();
