// 1.35.0 (owner 23 Dec): hidden buyers - people asking for a service, a price or a recommendation in ordinary
// threads, OUTSIDE Hire a Freelancer and Want to Buy. A list for the owner only: nothing here sends a PM, a reply
// or a post - only HAF and Want to Buy are ever contacted. Pure functions; reading and Telegram live in background.js.
import { topicOf, TOPIC_LABELS } from './kwsearch.js';
import { SELLER, OFF_LIMITS, HELLO } from './hunt.js';

export const KEEP_DAYS = 7;
export const HOURLY_MAX = 8;            // lines in one hourly message (the rest wait for the 9 PM top 10)
export const DAILY_TOP = 10;
export const SEARCH_HOURS = [9, 14, 20];   // owner's time: three small searches a day
export const SEARCH_QUERIES = ['who can', 'recommend', 'looking for', 'anyone know', 'how much', 'need someone', 'where to buy', 'any service'];
export const QUERIES_PER_RUN = 4;       // one result page each -> about 12 BHW pages a day
export const DAILY_HOUR = 21;

const OWN_BOARDS = /hire a freelancer|want to buy/i;          // handled by the HAF / WTB cards already
const NOT_HERE = /introduc|dispute|marketplace|for sale|selling|renting|seo - |packages|hosting|proxies|panels|freebies|giveaways|cloak/i;

/** What the person is asking, strongest first: [why, regex, points]. Titles and the first lines of the post. */
const ASKS = [
  ['has a budget', /\b(budget|will pay|willing to pay|paying (for|someone)|pay (someone|for (a|an|this|it|some)))\b|\$\s?\d/i, 4],
  ['wants to hire', /\b(hire|hiring|outsourc\w*|freelancer (for|to)|agency (for|to|that))\b/i, 4],
  ['asking who can do it', /\b(who can|can (anyone|someone|somebody|any one) (help|do|make|build|write|get|recommend|provide|create|fix|rank|set ?up)|anyone (able|willing|here who|who can|offer\w*|provid\w*|sell\w*|do(ing)? this))\b/i, 4],
  ['looking for a service', /\b(looking for (a|an|some|someone|good|reliable|trusted|legit|quality|cheap|the best)\b|need(ed|ing)? (a|an|some|someone|somebody|help with|good|reliable|quality)\b|seeking|in search of|wtb)\b/i, 3],
  ['asking for a recommendation', /\b(recommend(ation)?s?|suggest(ion)?s? (for|a|an|me)|any (good|reliable|trusted|legit|decent|real) (service|provider|agency|seller|vendor|writer|dev|developer|seo|link|pbn|source|supplier|company|team|freelancer)s?|anyone (know|tried|used|recommend)|best (service|provider|agency|place|seller|vendor|company|source|supplier)s? (for|to))\b/i, 3],
  ['asking where to buy', /\bwhere (can|do|to|should) (i |we )?(buy|get|order|find|source)\b/i, 3],
  ['asking a price', /\b(how much (does|do|would|should|is|are|for|to|it)|what('s| is| are) the (price|cost|rate)s?|price (for|of)|cost (of|to)|is it worth (paying|buying|it)|quote)\b/i, 3]
];

/**
 * Score one thread. In: { title, forum, snippet?, replyCount? }. Out: null (not a hidden buyer) or
 * { score, why, niche, nicheLabel }. A seller, a hello, a cloaking title or a HAF / WTB / seller board is never one.
 */
export function judge(row) {
  const title = String(row?.title || '').replace(/^Re:\s*/i, '').trim();
  const forum = String(row?.forum || '');
  if (!title || OWN_BOARDS.test(forum) || NOT_HERE.test(forum)) return null;
  if (SELLER.test(title) || HELLO.test(title) || OFF_LIMITS.test(title) || /cloak/i.test(title)) return null;
  const text = `${title} ${String(row.snippet || '').slice(0, 300)}`;
  let best = null;
  for (const [why, rx, pts] of ASKS) {
    if (rx.test(title)) { best = best && best.pts >= pts + 1 ? best : { why, pts: pts + 1 }; }       // in the title counts more
    else if (rx.test(text) && (!best || best.pts < pts)) best = { why, pts };
  }
  if (!best) return null;
  const niche = topicOf(text);
  let score = best.pts + (niche !== 'other' ? 3 : 0);
  if (row.replyCount != null && Number(row.replyCount) <= 5) score += 1;    // still early - few others got there first
  return { score, why: best.why, niche, nicheLabel: niche === 'other' ? 'General' : (TOPIC_LABELS[niche] || niche) };
}

/** Fold rows into the hidden-buyer store { [threadId]: item }; drops items older than KEEP_DAYS. Returns { store, added }. */
export function addFound(store, rows, { now = Date.now(), via = 'new' } = {}) {
  const out = {};
  for (const [id, v] of Object.entries(store || {})) if (v && now - (v.foundAt || 0) < KEEP_DAYS * 86400000) out[id] = v;
  const added = [];
  for (const r of rows || []) {
    if (!r || !r.threadId || out[String(r.threadId)]) continue;
    const j = judge(r);
    if (!j) continue;
    const id = String(r.threadId);
    out[id] = { threadId: id, url: r.url || '', title: String(r.title).replace(/^Re:\s*/i, '').trim(), author: r.author || '', forum: r.forum || '',
      at: r.at || r.startedAt || null, replyCount: r.replyCount ?? null, ...j, via, foundAt: now, sentAt: 0 };
    added.push(id);
  }
  return { store: out, added };
}

const byScore = (a, b) => (b.score - a.score) || ((Date.parse(b.at || 0) || b.foundAt) - (Date.parse(a.at || 0) || a.foundAt));
/** Not yet sent in an hourly message, best first. */
export const unsent = (store) => Object.values(store || {}).filter((v) => !v.sentAt).sort(byScore);
/** Found in [fromMs, toMs], best first. */
export const between = (store, fromMs, toMs = Infinity) => Object.values(store || {}).filter((v) => v.foundAt >= fromMs && v.foundAt <= toMs).sort(byScore);

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ICON = { casino: '🎰', peptide: '💉', pbn: '🔗', seo: '📈', ads: '📣', crypto: '🪙', other: '💬' };
function ago(item, now) {
  const t = Date.parse(item.at || '') || item.foundAt;
  const m = Math.max(0, Math.round((now - t) / 60000));
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
function line(i, n, now) {
  const link = i.url ? `<a href="${esc(i.url)}">${esc(i.title.slice(0, 90))}</a>` : esc(i.title.slice(0, 90));
  return `${n}. ${ICON[i.niche] || '💬'} <b>${esc(i.nicheLabel)}</b> · ${link}\n    Why: ${esc(i.why)} · ${ago(i, now)}${i.forum ? ` · ${esc(i.forum)}` : ''}`;
}
const FOOT = '\nList only - nothing was sent to them. You decide who to contact.';

/** The hourly message: only what is new since the last one. '' when there is nothing. */
export function formatHourly(items, { now = Date.now() } = {}) {
  if (!items.length) return '';
  const shown = items.slice(0, HOURLY_MAX);
  const lines = [`🎯 <b>Hidden buyers</b> - ${items.length} new (outside HAF / Want to Buy)`, ''];
  shown.forEach((i, k) => lines.push(line(i, k + 1, now)));
  if (items.length > shown.length) lines.push('', `…and ${items.length - shown.length} more - send "buyers today".`);
  lines.push(FOOT);
  return lines.join('\n');
}

/** The 9 PM top 10, or the answer to "buyers today" / "buyers yesterday". */
export function formatDaily(items, { label = 'today', now = Date.now() } = {}) {
  const top = items.slice(0, DAILY_TOP);
  const lines = [`🎯 <b>Hidden buyers ${esc(label)}</b>: ${items.length} found${items.length > top.length ? ` · top ${top.length}` : ''}`, ''];
  if (!top.length) lines.push('None found yet. The new threads are checked every hour, and BHW is searched at 9 AM, 2 PM and 8 PM.');
  top.forEach((i, k) => lines.push(line(i, k + 1, now)));
  if (top.length && top.length < DAILY_TOP) lines.push('', `Only ${top.length} ${label} - BHW did not have more.`);
  lines.push(FOOT);
  return lines.join('\n');
}

/** "buyers", "buyers today", "buyers yesterday", "hidden buyers", "buyers on" / "buyers off" -> { day } | { cmd } | null. */
export function parseAsk(text) {
  const m = String(text || '').trim().toLowerCase().replace(/[?!.]+$/, '').match(/^\/?(?:hidden\s+)?buyers?(?:\s+(today|yesterday|on|off))?$/);
  if (!m) return null;
  if (m[1] === 'on' || m[1] === 'off') return { cmd: m[1] };
  return { day: m[1] || 'today' };
}

/** The queries for one search run: a different slice each run so all of them come round in two runs. */
export const queriesFor = (run) => {
  const k = (Number(run) || 0) % Math.ceil(SEARCH_QUERIES.length / QUERIES_PER_RUN);
  return SEARCH_QUERIES.slice(k * QUERIES_PER_RUN, k * QUERIES_PER_RUN + QUERIES_PER_RUN);
};
