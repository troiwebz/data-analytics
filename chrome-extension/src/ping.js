// 1.36.0 niche pings: casino / peptide / betting ... threads, NEW or BUMPED, pinged on Telegram once.
// Source: the What's new page the new-threads database already reads every 15 min - no extra BHW page.
// A ping is a list for the owner: no card, no PM, no reply, nothing is sent to anyone on BHW.
// No repeats: one memory for every read, a thread is pinged once and never again (new or bumped);
// a starter bumping their own thread is not pinged; HAF / Want to Buy threads stay with their own cards;
// the same title by the same person on two boards is one line; ✗ hides a thread for good.

export const PING_MAX = 8;                        // lines per message; the rest is a count
export const KEEP_DAYS = 30;                      // how long "already pinged" is remembered
export const FRESH_HOURS = 6;                     // only rows with activity in the last 6 hours
export const OWN_NODES = ['76', '92'];            // Hire a Freelancer, Want to Buy: their own system
// 1.36.1: SEO buyers (buyer phrases only - plain "seo" would match every thread) and a 👀 Watch (learning) group:
// cloak (cloaker / cloaking) and replica - to see what others do. Watch threads are never a lead, card or PM.
export const SEO_WORDS = ['need seo', 'looking for seo', 'seo help', 'seo service', 'seo expert', 'seo agency', 'hire seo', 'seo freelancer', 'rank my site'];
export const WATCH_WORDS = ['cloak', 'replica'];
// 1.36.6: high-risk payment threads (owner 28 Dec: a payment-processor thread about peptide stores had no niche word in its title)
export const PAY_WORDS = ['payment process', 'payment gateway', 'payment provider', 'high risk', 'merchant account', 'credit card process', 'card process', 'prohibited'];
export const DEFAULT_WORDS = ['casino', 'peptide', 'gambling', 'igaming', 'betting', 'sportsbook', 'sarms', ...SEO_WORDS, ...WATCH_WORDS, ...PAY_WORDS];
export const OLD_DEFAULT_WORDS = ['casino', 'peptide', 'gambling', 'igaming'];
export const LOG_DAYS = 7;                        // the niche log behind "ping today"
export const LOG_MAX = 3000;

const CATS = [
  ['casino', '🎰 Casino', /^(casino|gambl|igaming|betting|sportsbook|slots?|poker|sweepstake)/i],
  ['peptide', '🧪 Peptides', /^(peptide|sarm|research chem|nootropic)/i],
  ['seo', '🔎 SEO buyers', /seo|rank my site/i],
  ['pay', '💳 Payments (high risk)', /^(payments?( |$)|high[ -]?risk|merchant account|(credit )?card process|prohibited)/i],
  ['watch', '👀 Watch (learning)', /^(cloak|replica)/i]
];
/** "ping casino" / "ping gambling" / "ping seo" / "ping cloaking" -> the category key, or '' for a plain word. */
export function catKeyOf(word) {
  const w = String(word || '').toLowerCase().trim();
  if (!w) return '';
  if (/^(watch|learning)$/.test(w)) return 'watch';
  if (/^seo( buyers?)?$/.test(w)) return 'seo';
  if (/^(pay|payments?|processors?|gateways?)$/.test(w)) return 'pay';
  const c = CATS.find(([, , rx]) => rx.test(w));
  return c ? c[0] : '';
}
/** The category of a watch word: Casino, Peptides, or the word itself. */
export function catOf(word) {
  const w = String(word || '').toLowerCase();
  for (const [key, label, rx] of CATS) if (rx.test(w)) return { key, label };
  return { key: w, label: `🔔 ${w.charAt(0).toUpperCase()}${w.slice(1)}` };
}

const rxEsc = (w) => String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]?');
/** The first watch word in a title ("casino" also catches "casinos"), or ''. */
export function wordHit(title, words) {
  const t = String(title || '');
  for (const w of words || []) { const s = String(w || '').trim(); if (s && new RegExp(`(^|[^a-z0-9])${rxEsc(s)}`, 'i').test(t)) return s; }
  return '';
}

const t0 = (v) => { const n = Date.parse(v || ''); return isFinite(n) ? n : 0; };
const low = (s) => String(s || '').trim().toLowerCase();
const normTitle = (s) => low(s).replace(/[^a-z0-9]+/g, ' ').trim();

/** Bumped = someone replied after it was started (more than 10 minutes later). */
export const isBump = (r) => Number(r.replyCount) > 0 && t0(r.lastActivityAt) - t0(r.startedAt) > 10 * 60000;

/**
 * The rows worth a ping. store = { pinged: {id: ms}, muted: {id: ms} }. leadIds = threads that already have a card.
 * Returns items { threadId, url, title, forum, word, cat, bump, at, replyCount }.
 */
export function pickPings(rows, { words = DEFAULT_WORDS, store = {}, leadIds = new Set(), skipForum = null, skipTitle = [], now = Date.now(), freshHours = FRESH_HOURS } = {}) {
  const pinged = store.pinged || {}, muted = store.muted || {};
  const out = [], seenIds = new Set(), seenTitles = new Map();
  for (const r of rows || []) {
    const id = String(r.threadId || '');
    if (!id || seenIds.has(id) || pinged[id] || muted[id] || leadIds.has(id)) continue;
    if (r.sticky || r.mine) continue;
    if (OWN_NODES.includes(String(r.forumNode || ''))) continue;
    if (skipForum && skipForum.test(String(r.forum || ''))) continue;
    if (skipTitle.some((rx) => rx && rx.test(String(r.title || '')))) continue;
    const word = wordHit(r.title, words);
    if (!word) continue;
    const at = t0(r.lastActivityAt) || t0(r.startedAt);
    if (at && now - at > freshHours * 3600000) continue;
    const bump = isBump(r);
    if (bump && r.author && r.lastPoster && low(r.author) === low(r.lastPoster)) continue;   // the starter bumping their own thread
    const tk = `${low(r.author)}|${normTitle(r.title)}`;
    if (seenTitles.has(tk)) { seenTitles.get(tk).also.push(id); seenIds.add(id); continue; }   // same title, same person, another board: one line, both remembered
    seenIds.add(id);
    const item = { threadId: id, url: r.url, title: r.title, forum: r.forum || '', word, cat: catOf(word), bump, at, replyCount: r.replyCount ?? null, also: [] };
    seenTitles.set(tk, item);
    out.push(item);
  }
  return out;
}

/** Every id a list covers, the merged cross-posts included. */
export const idsOf = (items) => (items || []).flatMap((it) => [it.threadId, ...(it.also || [])]);

/** Remember what was pinged (and forget entries older than KEEP_DAYS). */
export function remember(store, ids, { now = Date.now() } = {}) {
  const keep = (m) => Object.fromEntries(Object.entries(m || {}).filter(([, t]) => now - Number(t) < KEEP_DAYS * 86400000));
  const pinged = keep(store && store.pinged);
  for (const id of ids || []) pinged[String(id)] = now;
  return { ...(store || {}), pinged, muted: { ...((store && store.muted) || {}) } };
}
export function mute(store, id, { now = Date.now() } = {}) {
  return { ...(store || {}), pinged: { ...((store && store.pinged) || {}) }, muted: { ...((store && store.muted) || {}), [String(id)]: now } };
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hm = (ms, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));

/** One message: categories with counts, then the threads, numbered (the ✗ buttons use the same numbers). */
export function formatPings(items, { tz, more = 0 } = {}) {
  const groups = new Map();
  for (const it of items) { const g = groups.get(it.cat.key) || { label: it.cat.label, list: [] }; g.list.push(it); groups.set(it.cat.key, g); }
  const head = [...groups.values()].map((g) => `${g.label} (${g.list.length})`).join(' · ');
  const lines = [`🔔 <b>${head}</b>`];
  let n = 0;
  for (const g of groups.values()) {
    lines.push('', `<b>${g.label}</b>`);
    for (const it of g.list) {
      n++; it.n = n;
      const rep = it.replyCount == null ? '' : ` · ${it.replyCount} repl${it.replyCount === 1 ? 'y' : 'ies'}`;
      lines.push(`${n}. <a href="${esc(it.url)}">${esc(it.title)}</a>\n    ${it.bump ? '🔄 bumped' : '🆕 new'}${it.at ? ` ${hm(it.at, tz)}` : ''}${rep}${it.forum ? ` · ${esc(it.forum)}` : ''}`);
    }
  }
  if (more > 0) lines.push('', `…and ${more} more - send "new casino today" (or the word) for the full list.`);
  lines.push('', '<i>List only - nothing was sent to anyone. ✗ hides a thread for good.</i>');
  return lines.join('\n');
}

/** ✗ 1, ✗ 2 ... - callback "px:<threadId>". */
export function pingKeyboard(items) {
  const btns = items.map((it, i) => ({ text: `✗ ${it.n || i + 1}`, callback_data: `px:${it.threadId}` }));
  const rows = [];
  for (let i = 0; i < btns.length; i += 4) rows.push(btns.slice(i, i + 4));
  return rows.length ? { inline_keyboard: rows } : null;
}

// ---- 1.36.1 the niche log ("ping today") and the "ping" command -------------------------------------------------

/** Fold hits into the log { id: item } - newest activity wins; entries older than LOG_DAYS go. */
export function logMerge(log, items, { now = Date.now() } = {}) {
  const out = {};
  for (const [id, v] of Object.entries(log || {})) if (v && now - (v.at || v.seen || 0) < LOG_DAYS * 86400000) out[id] = v;
  for (const it of items || []) {
    const old = out[it.threadId];
    out[it.threadId] = { threadId: it.threadId, url: it.url, title: it.title, forum: it.forum, word: it.word, catKey: it.cat.key,
      bump: it.bump || !!(old && old.bump), at: Math.max(it.at || 0, (old && old.at) || 0) || now, replyCount: it.replyCount, seen: (old && old.seen) || now };
  }
  const ids = Object.keys(out);
  if (ids.length > LOG_MAX) ids.sort((a, b) => out[a].at - out[b].at).slice(0, ids.length - LOG_MAX).forEach((id) => delete out[id]);
  return out;
}

/**
 * "ping" / "ping today" / "ping yesterday" / "ping 6h" / "ping casino" / "ping casino today" / "ping replica 3h".
 * -> { fresh, fromMs, toMs, label, cat, word } or null. fresh = read BHW now (if the last read is over 10 min old):
 * only when no time is given. Default window: 1 hour; with a topic or word: 24 hours.
 */
export function parsePing(text, { now = Date.now(), dayStart } = {}) {
  const m = String(text || '').trim().toLowerCase().replace(/[?!.]+$/, '').match(/^\/?ping(?:\s+(.+))?$/);
  if (!m) return null;
  let rest = String(m[1] || '').trim(), when = '', h;
  if ((h = rest.match(/(?:^|\s)(today|yesterday|(\d{1,3})\s*(h|hrs?|hours?|d|days?))$/))) { when = h[1]; rest = rest.slice(0, h.index).trim(); }
  const cat = catKeyOf(rest);
  const word = cat ? '' : rest.slice(0, 40);
  let fromMs, toMs = now, label;
  if (!when) { const hrs = (cat || word) ? 24 : 1; fromMs = now - hrs * 3600000; label = `last ${hrs} h`; }
  else if (when === 'today') { fromMs = dayStart ? dayStart(0) : now - 24 * 3600000; label = 'today'; }
  else if (when === 'yesterday') { toMs = dayStart ? dayStart(0) - 1 : now - 24 * 3600000; fromMs = dayStart ? dayStart(-1) : now - 48 * 3600000; label = 'yesterday'; }
  else { const n = Math.max(1, Math.min(LOG_DAYS * 24, Number(h[2]) * (/^d/.test(h[3]) ? 24 : 1))); fromMs = now - n * 3600000; label = `last ${n} h`; }
  return { fresh: !when, fromMs, toMs, label, cat, word };
}

/** The log entries a "ping" asks for, newest first; muted ones left out. */
export function pickLog(log, q, { muted = {} } = {}) {
  const rx = q.word ? new RegExp(`(^|[^a-z0-9])${rxEsc(q.word)}`, 'i') : null;
  return Object.values(log || {})
    .filter((v) => v && !muted[v.threadId] && v.at >= q.fromMs && v.at <= q.toMs)
    .filter((v) => (q.cat ? v.catKey === q.cat : rx ? rx.test(v.title) : true))
    .sort((a, b) => b.at - a.at);
}

const LABELS = Object.fromEntries(CATS.map(([k, l]) => [k, l]));
/** The answer to "ping": counts per category, then the threads (up to max), ✓ on ones already pinged. */
export function formatPingList(list, q, { tz, pinged = {}, note = '', max = 15 } = {}) {
  const what = q.cat ? LABELS[q.cat] : q.word ? `"${esc(q.word)}"` : 'Casino · Peptides · SEO buyers · Watch';
  const lines = [`📡 <b>Ping</b> - ${what} - ${esc(q.label)}`];
  if (!list.length) {
    lines.push('', 'Nothing in this window.', q.fresh ? 'Try "ping today" for the whole day.' : '');
  } else {
    const groups = new Map();
    for (const v of list) { const g = groups.get(v.catKey) || []; g.push(v); groups.set(v.catKey, g); }
    lines.push([...groups.entries()].map(([k, g]) => `${LABELS[k] || k} (${g.length})`).join(' · '));
    let n = 0;
    for (const [k, g] of groups) {
      if (n >= max) break;
      lines.push('', `<b>${LABELS[k] || k}</b>`);
      for (const v of g) {
        if (n >= max) break;
        n++;
        lines.push(`${n}. <a href="${esc(v.url)}">${esc(v.title)}</a>\n    ${v.bump ? '🔄 bumped' : '🆕 new'} ${hm(v.at, tz)}${v.forum ? ` · ${esc(v.forum)}` : ''}${pinged[v.threadId] ? ' · ✓ pinged' : ''}`);
      }
    }
    if (list.length > n) lines.push('', `…and ${list.length - n} more - add a topic (ping casino today) or a shorter time (ping 3h).`);
  }
  if (note) lines.push('', note);
  lines.push('', '<i>List only - nothing was sent to anyone.</i>');
  return lines.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
}
