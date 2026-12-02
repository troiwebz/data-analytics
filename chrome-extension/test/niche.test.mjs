// 1.29: fresh + bumped finder - classification, no duplicates, page counts, compare scoring.
import { addRows, classify, remember, formatNiche, familyTerms, relevanceRx, boardsFor, pagesOf, pickWinner, formatCompare } from '../src/niche.js';
let fails = 0; const ok = (n, c, x) => { console.log(`${c ? '  ok ' : '  FAIL'} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x) : ''}`); if (!c) fails++; };
const now = Date.parse('2026-12-03T10:00:00Z');
const d = (h) => new Date(now - h * 3600000).toISOString();
const bumpSince = Date.parse('2026-12-02T00:00:00Z');
const rx = relevanceRx(familyTerms('casino'));
const S = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/t.${id}/`, title, kind: o.kind || 'thread', at: o.at ?? d(5), replyCount: o.rep === undefined ? 3 : o.rep, forum: o.forum || 'Google Ads', snippet: o.snip || '' });
const L = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/t.${id}/`, title, forum: o.forum || 'Google Ads', forumNode: o.node || '83', startedAt: o.start ?? d(200), lastActivityAt: o.last ?? d(2), replyCount: o.rep ?? 4, views: o.views ?? 300, lastMine: !!o.mine });

ok('family: casino searches gambling, igaming, betting too', familyTerms('casino').slice(0, 4).join() === 'casino,gambling,igaming,betting');
ok('family: unknown word is just itself', familyTerms('tiktok shop').join() === 'tiktok shop');
ok('peptides has its own family', familyTerms('peptides').includes('nutra'));
ok('relevance: "Gambling offers on push" is on-topic, "SEO for dentists" is not', rx.test('Gambling offers on push') && !rx.test('SEO for dentists'));
ok('pages: 0-19 replies = 1 page, 20-39 = 2, 40 = 3, unknown = null', pagesOf(0) === 1 && pagesOf(19) === 2 - 1 && pagesOf(20) === 2 && pagesOf(40) === 3 && pagesOf(null) === null);
ok('casino boards are the PPC boards (ids, no extra page)', boardsFor('casino').map((b) => b.id).join() === '83,219,175');
ok('unknown word: boards come from where its search hits are', boardsFor('tiktok shop', [{ id: '279', slug: 'tiktok', name: 'TikTok' }], ['TikTok', 'TikTok', 'Lounge']).map((b) => b.id).join() === '279');

const m = new Map();
addRows(m, [S(1, 'Casino traffic from push, who does it?', { at: d(5), rep: 2 }), S(2, 'Best GEO for casino PPC?', { kind: 'post', at: d(3), rep: null }), S(3, '⭐ Casino backlinks $5', { at: d(4) }),
  S(4, 'Casino SEO mega thread', { at: d(30), rep: 85 }), S(5, 'Need casino ads expert', { forum: 'Hire a Freelancer' }), S(6, 'Facebook ads for dentists', { snip: 'nothing about it' })], 'A');
addRows(m, [L(2, 'Best GEO for casino PPC?', { start: d(300), last: d(2), rep: 14 }), L(7, 'Gambling creatives keep getting rejected', { start: d(150), last: d(20), rep: 6 }),
  L(8, 'Old betting thread nobody answers', { start: d(500), last: d(100), rep: 1 }), L(9, 'Igaming funnels - mine was last', { start: d(90), last: d(1), mine: true })], 'C');
ok('a search post row + a board row merge into one thread with the board data', m.get('2').replyCount === 14 && m.get('2').methods.size === 2);
let r = classify([...m.values()], { now, rx, bumpSince });
ok('FRESH: started in the last 3 days only', r.fresh.map((q) => q.threadId).join() === '1', r.fresh.map((q) => q.threadId));
ok('BUMPED: new post since yesterday, newest first', r.bumped.map((q) => q.threadId).join() === '2,7', r.bumped.map((q) => q.threadId));
ok('left out: seller, HAF board, over 2 pages, off-topic, old, last post mine', r.out.sales === 2 && r.out.long === 1 && r.out.offTopic === 1 && r.out.old === 1 && r.out.yours === 1, r.out);
ok('page counts shown with each thread', r.bumped[0].pages === 1);

const shown = remember({}, [...r.fresh, ...r.bumped], now);
r = classify([...m.values()], { now, rx, bumpSince, shown });
ok('NO DUPLICATES: the same search again shows nothing already shown', !r.fresh.length && !r.bumped.length && r.out.shownBefore === 3, r.out);
addRows(m, [L(7, 'Gambling creatives keep getting rejected', { start: d(150), last: d(0.2), rep: 7 })], 'C');
r = classify([...m.values()], { now, rx, bumpSince, shown });
ok('a shown thread comes back ONLY after a newer post, and only in BUMPED', r.bumped.map((q) => q.threadId).join() === '7' && !r.fresh.length, r);
r = classify([...m.values()], { now, rx, bumpSince, state: { replied: { 7: { at: now } } } });
ok('a thread you replied to after its last post is left out', !r.bumped.some((q) => q.threadId === '7'));
r = classify([...m.values()], { now, rx, bumpSince, state: { hidden: { 1: 1 } } });
ok('a thread you hid never comes', !r.fresh.some((q) => q.threadId === '1'));

const many = new Map();
addRows(many, Array.from({ length: 12 }, (_, i) => S(100 + i, `Casino question ${i}`, { at: d(1 + i) })), 'A');
r = classify([...many.values()], { now, rx, bumpSince });
ok('at most 5 fresh; the rest wait for next time (not lost, not marked shown)', r.fresh.length === 5 && r.moreFresh === 7);

r = classify([...m.values()], { now: now, rx, bumpSince });
const msg = formatNiche('casino', r, { now, online: '👥 Online 1,240 · traffic HIGH', pages: 4 });
ok('message: online + traffic, FRESH and BUMPED sections, replies and pages', /Online 1,240 · traffic HIGH/.test(msg) && /🆕 <b>FRESH<\/b>/.test(msg) && /🔁 <b>BUMPED<\/b>/.test(msg) && /14 replies · 1 page/.test(msg), msg);
const unk = new Map(); addRows(unk, [S(50, 'Casino offers?', { kind: 'post', at: d(2), rep: null })], 'A');
const ru = classify([...unk.values()], { now, rx, bumpSince });
ok('unknown reply count says "replies: ?", never 0', /replies: \?/.test(formatNiche('casino', ru, { now })) && !/ 0 replies/.test(formatNiche('casino', ru, { now })));

const scores = [{ method: 'A', pages: 2, fresh: 3, bumped: 1, relevant: 20, total: 20 }, { method: 'B', pages: 3, fresh: 2, bumped: 1, relevant: 15, total: 30 }, { method: 'C', pages: 3, fresh: 1, bumped: 8, relevant: 12, total: 60 }, { method: 'D', pages: 0, fresh: 1, bumped: 0, relevant: 1, total: 1 }];
ok('compare: most good threads per page wins (C: 9 in 3 pages)', pickWinner(scores) === 'C');
ok('compare table names every way and the winner', /A · title search/.test(formatCompare('casino', scores, { winner: 'C' })) && /🏆 Best for "casino": <b>C · board pages/.test(formatCompare('casino', scores, { winner: 'C' })));
console.log(fails ? `${fails} FAILED` : 'all passed');
