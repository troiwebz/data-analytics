// 1.28: "new today" - quiet collector store + ranking of threads started today.
import { mergeDay, pickToday, formatToday } from '../src/radar.js';
let fails = 0; const ok = (n, c, x) => { console.log(`${c ? '  ok ' : '  FAIL'} ${n}${!c && x !== undefined ? ' -> ' + JSON.stringify(x) : ''}`); if (!c) fails++; };
const now = Date.parse('2026-12-02T10:00:00Z');
const R = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/t.${id}/`, title, forum: o.forum || 'Black Hat SEO', forumNode: o.node || '28',
  startedAt: o.start || '2026-12-02T08:00:00Z', lastActivityAt: o.last || '2026-12-02T09:00:00Z', replyCount: o.rep ?? 0, views: o.views ?? 0 });
let store = mergeDay({}, [R(1, 'Peptides SEO question', { rep: 2, views: 40 }), R(2, 'Starting a online casino', { forum: 'BlackHat Lounge', node: '9', rep: 5, views: 90 })], now - 3600000);
store = mergeDay(store, [R(1, 'Peptides SEO question', { rep: 4, views: 70 }), R(3, 'Old thread bumped', { start: '2026-11-20T08:00:00Z', rep: 30 }),
  R(4, 'Run a simple Instagram ad for me', { forum: 'Hire a Freelancer', node: '76', rep: 1 }), R(5, 'Cheap proxies ⭐', { rep: 9 }),
  R(6, 'Hello everyone, new here', { forum: 'Introductions', node: '8' }), R(7, 'Want gmail accounts', { forum: 'Want To Buy', node: '201' })], now);
ok('merge keeps the higher reply/view counts', store['1'].replyCount === 4 && store['1'].views === 70);
ok('entries older than 48 h drop out', !mergeDay({ x: { threadId: 'x', title: 't', seenAt: now - 49 * 3600000 } }, [], now).x);
const dateOf = (iso) => String(iso).slice(0, 10);
const items = pickToday(Object.values(store), { today: '2026-12-02', dateOf });
ok('only threads started today, sales/intros/HAF/WTB out', items.map((q) => q.threadId).join() === '2,1', items.map((q) => q.threadId));
ok('ranked by replies (casino 5 before peptides 4)', items[0].threadId === '2');
ok('casino marked hot', items[0].hot === true && items[1].hot === false);
const msg = formatToday(items, { now });
ok('message lists replies and views', /5 replies · 90 views/.test(msg) && /New today/.test(msg));
ok('empty day says so', /No new discussion threads/.test(formatToday([])));
console.log(fails ? `${fails} FAILED` : 'all passed');
