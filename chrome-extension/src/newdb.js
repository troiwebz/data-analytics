// 1.33.0: the new-threads database. Every 3 hours BHW's newest list is read (stopping at what was already saved),
// and every thread STARTED in the last 7 days is kept here with its topic and kind. "db", "db 12h", "db casino" answer
// from this database with no BHW page; watch words (casino, peptide, gambling...) ping as soon as a read finds them.
// Pure functions only; the reading, storage and Telegram live in background.js.
import { TOPICS, TOPIC_LABELS, topicOf, kindOf, order, markSeen } from './kwsearch.js';
import { OFF_LIMITS, HELLO } from './hunt.js';

export const DB_DAYS = 7;
export const DB_MAX = 6000;
export const DB_EVERY_MIN = 180;          // a read every 3 hours
export const DB_MAX_PAGES = 10;           // per read; it stops as soon as it reaches what is already saved
export const DB_CATCHUP_PAGES = 25;       // a read that continues where a stopped one left off
export const DB_DEFAULT_HOURS = 24;
export const DB_ALERTS_PER_RUN = 8;
export const DEFAULT_WORDS = ['casino', 'peptide', 'gambling', 'igaming'];

const DAY = 86400000, HOUR = 3600000;
const t0 = (iso) => { const x = new Date(iso || 0).getTime(); return isFinite(x) && x > 0 ? x : 0; };
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rxEsc = (w) => String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]?');

/** Buyers (want to hire / need, HAF, Want to Buy) or generic (questions, discussions, everything else). */
export const kindIn = (row) => (kindOf(row) === 'buyers' ? 'buyers' : 'generic');

/** The first watch word in a title ("casino" also catches "casinos"), or ''. */
export function wordHit(title, words) {
  const t = String(title || '');
  for (const w of words || []) { const s = String(w || '').trim(); if (s && new RegExp(`(^|[^a-z0-9])${rxEsc(s)}`, 'i').test(t)) return s; }
  return '';
}

/**
 * Fold one read into the database. Rows need threadId, title, startedAt (or lastActivityAt). Out: stickies, sellers,
 * hellos, cloaking/evasion titles, seller boards. Returns { db, fresh } - fresh = ids saved for the first time.
 */
export function mergeDb(db, rows, { now = Date.now(), skipForum = null, skipTitle = [] } = {}) {
  const out = {};
  for (const [id, v] of Object.entries(db || {})) if (v && now - (t0(v.at) || v.savedAt || 0) < DB_DAYS * DAY) out[id] = v;
  const fresh = [];
  for (const r of rows || []) {
    if (!r || !r.threadId || !r.title || r.sticky) continue;
    const id = String(r.threadId);
    const at = r.startedAt || r.at || null;
    if (out[id]) {                                     // known: only the reply count and the date move
      const rc = Math.max(Number(r.replyCount ?? -1), Number(out[id].replyCount ?? -1));
      out[id] = { ...out[id], replyCount: rc < 0 ? null : rc, at: out[id].at || at };
      continue;
    }
    const title = String(r.title).replace(/^Re:\s*/i, '').trim();
    const forum = String(r.forum || '');
    if (skipForum && skipForum.test(forum)) continue;
    if (HELLO.test(title) || OFF_LIMITS.test(title) || /cloak/i.test(forum)) continue;
    if ((skipTitle || []).some((rx) => rx && rx.test(title))) continue;
    if (!t0(at) || now - t0(at) > DB_DAYS * DAY) continue;   // started more than 7 days ago: not new
    const item = { threadId: id, url: r.url, title, author: r.author || '', forum, at, replyCount: r.replyCount ?? null, savedAt: now };
    out[id] = { ...item, topic: topicOf(title), kind: kindIn(item) };
    fresh.push(id);
  }
  const ids = Object.keys(out);
  if (ids.length > DB_MAX) ids.sort((a, b) => t0(out[a].at) - t0(out[b].at)).slice(0, ids.length - DB_MAX).forEach((id) => delete out[id]);
  return { db: out, fresh };
}

/**
 * "new" / "new 12 hours" / "new today" / "new yesterday" / "new 3d" / "new friday" / "new 20 dec" / "new casino today"
 * ("db ..." works the same) -> { fromMs, toMs, label, topic, word } in your time zone, or { cmd } for "new words",
 * "new add x", "new drop x", "new on" / "new off". null when the message is not one of these.
 */
export function parseNew(text, { now = Date.now(), tz, parseWhen } = {}) {
  const m = String(text || '').trim().toLowerCase().replace(/[?!.]+$/, '').match(/^\/?(?:new|db|database)(?:\s+(.+))?$/);
  if (!m) return null;
  if (/^threads?\s+(on|off)$/.test(String(m[1] || '').trim())) return null;   // the old "new threads on / off" switch keeps its meaning
  let rest = String(m[1] || '').trim().replace(/^threads?(\s+|$)/, '');
  if (/^(words?|alerts?|on|off|status|help)$/.test(rest) || /^(add|drop|remove)\s+\S/.test(rest)) return { cmd: rest };
  let fromMs = now - DB_DEFAULT_HOURS * HOUR, toMs = now, label = 'last 24 h', h;
  if ((h = rest.match(/(?:^|\s)(?:last\s+|past\s+)?(\d{1,3})\s*(h|hrs?|hours?)$/))) {
    const n = Math.max(1, Math.min(DB_DAYS * 24, Number(h[1]))); fromMs = now - n * HOUR; label = `last ${n} h`; rest = rest.slice(0, h.index).trim();
  } else if (rest && parseWhen) {
    const w = parseWhen(`x ${rest}`, { now, tz });
    if (w && w.error) return { error: w.error };
    if (w) {
      const start = (d) => dayStart(d, tz);
      fromMs = start(w.from); toMs = Math.min(now, start(addDay(w.to)) - 1); label = w.label;
      rest = String(w.kw || '').replace(/^x\s*/, '').trim();
    }
  }
  if (rest === 'today') { fromMs = dayStart(dayOfTz(now, tz), tz); label = 'today'; rest = ''; }
  const alias = { gambling: 'casino', gamble: 'casino', igaming: 'casino', betting: 'casino', casinos: 'casino', peptides: 'peptide', links: 'pbn', backlinks: 'pbn', ppc: 'ads', crypto: 'crypto' };
  const topic = TOPICS.some(([k]) => k === rest) ? rest : (alias[rest] || (rest === 'other' ? 'other' : ''));
  return { fromMs, toMs, label, topic, word: topic ? '' : rest.slice(0, 40) };
}
const dayOfTz = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const addDay = (ymd) => { const [y, mo, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, mo - 1, d + 1)).toISOString().slice(0, 10); };
/** The moment a day 'YYYY-MM-DD' starts in your time zone. */
export function dayStart(ymd, tz) {
  const [y, mo, d] = ymd.split('-').map(Number);
  let t = Date.UTC(y, mo - 1, d);
  for (let i = 0; i < 2; i++) {                       // shift by the zone's offset at that moment (twice for DST edges)
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    t -= asUtc - Date.UTC(y, mo - 1, d);
  }
  return t;
}

/** The threads in a window (and topic / word), marked NEW or (n) shown before, newest first. */
// 1.36.3: Hire a Freelancer and Want to Buy threads have their own cards - never in the new / topic lists (owner 24 Dec)
export const OWN_FORUM = /^(hire a freelancer|want to buy)$/i;
export function pick(db, { fromMs = 0, toMs = Infinity, topic = '', word = '', shown = {} } = {}) {
  const list = Object.values(db || {}).filter((v) => t0(v.at) >= fromMs && t0(v.at) <= toMs)
    .filter((v) => !OWN_FORUM.test(String(v.forum || '').trim()) && !['76', '92'].includes(String(v.forumNode || '')))
    .filter((v) => !topic || v.topic === topic)
    .filter((v) => !word || wordHit(v.title, [word]));
  return order(markSeen(list, shown));
}

/** Buyers / Generic / All, then one group per topic. */
export function groupsDb(items) {
  const g = { buyers: [], generic: [], all: [] };
  for (const [k] of [...TOPICS, ['other']]) g[`t-${k}`] = [];
  for (const it of items) { g[it.kind === 'buyers' ? 'buyers' : 'generic'].push(it); g.all.push(it); g[`t-${it.topic || 'other'}`].push(it); }
  for (const k of Object.keys(g)) g[k] = order(g[k]);
  return g;
}
export const DB_LABELS = { buyers: '🛒 Buyers', generic: '💬 Generic', all: 'All', ...Object.fromEntries([...TOPICS.map(([k]) => k), 'other'].map((k) => [`t-${k}`, TOPIC_LABELS[k] || 'Other'])) };

const hm = (ms, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
export function formatDbSummary(g, { label = 'last 24 h', topic = '', word = '', saved = 0, lastRead = 0, nextRead = 0, tz, words = [], on = true } = {}) {
  const what = topic ? ` · ${esc(TOPIC_LABELS[topic] || 'Other')}` : word ? ` · "${esc(word)}"` : '';
  const lines = [`🆕 <b>New threads</b> - ${esc(label)}${what}`];
  lines.push(`Database: ${saved} threads (7 days)${lastRead ? ` · updated ${hm(lastRead, tz)}` : ' · not read yet'}${on && nextRead ? ` · next ${hm(nextRead, tz)}` : on ? '' : ' · reading every 3 h is OFF ("new on")'}`);
  lines.push('');
  if (!g.all.length) { lines.push('Nothing in this window yet.'); return lines.join('\n'); }
  const nw = (l) => l.filter((i) => !i.seen).length;
  lines.push(`<b>${g.all.length}</b> threads · 🆕 <b>${nw(g.all)}</b> new to you`);
  lines.push(`🛒 Buyers (want to hire / need, outside HAF and Want to Buy): <b>${g.buyers.length}</b> (${nw(g.buyers)} new)`);
  lines.push(`💬 Generic (questions, discussions): <b>${g.generic.length}</b> (${nw(g.generic)} new)`);
  if (!topic && !word) {
    const tops = [...TOPICS.map(([k]) => k), 'other'].filter((k) => g[`t-${k}`].length).map((k) => `${TOPIC_LABELS[k] || 'Other'} ${g[`t-${k}`].length}`);
    if (tops.length) lines.push(`Topics: ${tops.join(' · ')}`);
  }
  if (words.length) lines.push(`🔔 Alert words: ${words.map(esc).join(', ')}`);
  lines.push('', '<b>Tap a button</b> for the list. Buttons: <b>new for you / all</b>.');
  return lines.join('\n');
}

/** Row 1: Buyers / Generic / All; then the topics with something in them (not when the list is one topic already). */
export function dbKeyboard(g, { topics = true } = {}) {
  // 1.36.4: short names so Telegram never cuts the numbers off - "Casino 1/3" = 1 new for you / 3 in all
  const short = (k) => String(DB_LABELS[k] || k).split(' / ')[0];
  const btn = (k) => ({ text: `${short(k)} ${g[k].filter((i) => !i.seen).length}/${g[k].length}`, callback_data: `db:${k}` });
  const rows = [['buyers', 'generic', 'all'].filter((k) => g[k].length).map(btn)].filter((r) => r.length);
  if (topics) {
    const keys = [...TOPICS.map(([k]) => `t-${k}`), 't-other'].filter((k) => g[k] && g[k].length);
    for (let i = 0; i < keys.length; i += 3) rows.push(keys.slice(i, i + 3).map(btn));
  }
  return rows.length ? { inline_keyboard: rows } : null;
}

/** The instant ping for a watch word. */
export function formatAlert(item, word, { tz } = {}) {
  const rep = item.replyCount == null ? '' : ` · ${item.replyCount} repl${item.replyCount === 1 ? 'y' : 'ies'}`;
  return `🔔 <b>${esc(word)}</b> - new thread${item.kind === 'buyers' ? ' · 🛒 buyer' : ''}\n<a href="${esc(item.url)}">${esc(item.title)}</a>\n${t0(item.at) ? hm(t0(item.at), tz) : ''}${rep}${item.forum ? ` · ${esc(item.forum)}` : ''}`;
}
