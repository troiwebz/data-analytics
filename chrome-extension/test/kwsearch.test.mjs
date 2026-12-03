// 1.30 keyword search (harness from wall.test). // 1.29.3: BHW's check - fixed 10-min re-checks, the check tab kept for a human tick and watched, nothing reads during a pause,
// the unread badge no longer re-reads the inbox on every HAF check.
const bags = { local: {}, sync: {} };
const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const mk = (area) => ({
  get: async (k) => { const bag = bags[area]; if (k == null) return clone(bag); const ks = Array.isArray(k) ? k : [k]; return Object.fromEntries(ks.filter((x) => x in bag).map((x) => [x, clone(bag[x])])); },
  set: async (o) => Object.assign(bags[area], clone(o)), remove: async (k) => { for (const x of (Array.isArray(k) ? k : [k])) delete bags[area][x]; }
});
const upd = []; let tabN = 0; const opened = []; const removed = []; const activated = [];
globalThis.__mode = 'ok';   // ok | check | tick
const tabState = {};        // tabId -> 'check' | 'bhw'
globalThis.chrome = {
  runtime: { onInstalled: { addListener: () => {} }, onStartup: { addListener: () => {} }, onMessage: { addListener: () => {}, removeListener: () => {} }, getManifest: () => ({ version: '1.29.3' }), getURL: (p) => 'chrome-extension://x/' + p, lastError: null, sendMessage: async () => ({}) },
  action: { onClicked: { addListener: () => {} } },
  tabs: { onRemoved: { addListener: () => {} }, onUpdated: { addListener: (f) => upd.push(f), removeListener: (f) => { const i = upd.indexOf(f); if (i >= 0) upd.splice(i, 1); } },
    create: async ({ url }) => { const id = ++tabN; opened.push(url); tabState[id] = globalThis.__mode === 'ok' ? 'bhw' : globalThis.__mode; setTimeout(() => upd.slice().forEach((f) => f(id, { status: 'complete' })), 1); return { id, windowId: 1 }; },
    remove: async (id) => { removed.push(id); delete tabState[id]; }, query: async () => [{ id: 999 }], update: async (id, o) => { if (o.active) activated.push(id); return {}; } },
  alarms: { onAlarm: { addListener: () => {} }, clear: async () => {}, create: () => {} },
  notifications: { create: (id, o, cb) => cb && cb(id), clear: () => {}, onClicked: { addListener: () => {} }, onButtonClicked: { addListener: () => {} } },
  scripting: { executeScript: async ({ target, func }) => {
    if (!func) return [{ result: null }];
    if (!(target.tabId in tabState)) throw new Error('No tab with id');
    const st = tabState[target.tabId];
    if (func.name === 'isChallengePage') return [{ result: st === 'check' || st === 'tick' }];
    if (func.name === 'needsHumanTick') return [{ result: st === 'tick' }];
    if (st !== 'bhw') return [{ result: { blocked: 'BHW blocked the page: Just a moment...' } }];
    if (func.name === 'pageHtml') return [{ result: { html: '<html><div class="structItemContainer"></div></html>', title: 'x' } }];
    if (func.name === 'extractRadarSearch') { const p = globalThis.__searchPages.shift() || { rows: [], next: false }; globalThis.__searchCalls++; return [{ result: { rows: p.rows, next: p.next, loggedIn: true, url: 'https://www.blackhatworld.com/search/123/?q=casino&o=date' } }]; }
    if (func.name === 'extractListing' || func.name === 'extractRadarListing') return [{ result: { rows: [], me: 'bargainbed', loggedIn: true } }];
    return [{ result: true }];   // the inline "is this BHW's layout" probe
  } },
  offscreen: { hasDocument: async () => true, createDocument: async () => {} },
  storage: { local: mk('local'), sync: mk('sync') }
};

let sent = [];
globalThis.fetch = async (url, opts) => {
  const u = String(url); const b = JSON.parse(opts?.body || '{}');
  if (/api\.telegram\.org/.test(u)) {
    if (/getUpdates/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: true, result: [] }) };
    if (b.text) sent.push({ text: b.text, kb: b.reply_markup, html: b.parse_mode === 'HTML' });
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 7 } }) };
  }
  return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }), text: async () => '<html></html>' };
};
const { DEFAULT_CONFIG } = await import('../src/config.js');
const kws = await import('../src/kwsearch.js');
const bg = await import('../src/background.js');
await (await import('../src/telegram.js')).setToken('1234567890:AAtoken');
let fails = 0;
const ok = (n, c, e) => { if (!c) fails++; console.log(`${c ? '  ok' : 'FAIL'}  ${n}${c || e === undefined ? '' : `  -> ${JSON.stringify(e).slice(0, 400)}`}`); };
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...a) => realSetTimeout(f, Math.min(ms, 5), ...a);
const cfg = { ...DEFAULT_CONFIG, enabled: true, telegramChatId: '1', timezone: 'Asia/Bangkok' };
bags.local.config = { ...cfg, configVersion: 39 };
const now = Date.now(), H = 3600000;
const R = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/t.${id}/`, kind: o.kind || 'thread', title, author: o.author || `user${id}`,
  at: new Date(now - (o.h ?? 1) * H).toISOString(), replyCount: o.rep === undefined ? 2 : o.rep, forum: o.forum || 'Black Hat SEO' });

// ---- pure ----
let d = kws.dedupe([R(1, 'Need SEO for casino site'), R(1, 'Re: Need SEO for casino site', { kind: 'post', rep: null }), R(2, 'Casino links wanted', { author: 'bob', h: 30 }), R(3, 'Casino links wanted', { author: 'bob', h: 2 })]);
ok('the same thread listed twice is kept once', d.items.filter((i) => i.threadId === '1').length === 1);
ok('a repost (same author, same title) is kept once - the newest', d.items.filter((i) => /links wanted/.test(i.title)).length === 1 && d.items.find((i) => /links wanted/.test(i.title)).threadId === '3');
ok('duplicates are counted', d.dupes === 2, d.dupes);
ok('buyer / service / question sorting', kws.kindOf(R(9, 'Looking for casino SEO expert')) === 'buyers' && kws.kindOf(R(9, 'Casino backlinks - cheapest price', {})) === 'services'
  && kws.kindOf(R(9, 'Is casino SEO dead?')) === 'questions' && kws.kindOf(R(9, 'Casino traffic', { forum: 'Hire a Freelancer' })) === 'buyers' && kws.kindOf(R(9, 'Casino PBN', { forum: 'SEO - Link building' })) === 'services');
let m = kws.markSeen([R(5, 'a', { rep: 9 }), R(6, 'b')], { 5: { n: 2, replies: 6, at: now } });
ok('shown before -> (n) and +k replies since', m[0].seen === 2 && m[0].since === 3 && m[1].seen === 0);
ok('NEW first, then seen ones', kws.order(m)[0].threadId === '6');
const g0 = kws.groupsOf(kws.markSeen([R(11, 'Need casino SEO', { rep: 1 }), R(12, 'Hiring casino media buyer', { rep: 30 }), R(13, 'Casino SEO service ⭐', { rep: 2 }), R(14, 'Is casino SEO worth it?', { rep: 4 })], {}));
ok('groups: buyers 2, services 1, questions 1, low 2 (services never in low)', g0.buyers.length === 2 && g0.services.length === 1 && g0.questions.length === 1 && g0.low.length === 2, Object.fromEntries(Object.entries(g0).map(([k, v]) => [k, v.length])));
const list = kws.formatList('casino', 'buyers', kws.order(kws.markSeen([R(21, 'Need <b>casino</b> SEO', { rep: 1, h: 1 }), R(22, 'Old casino job', { rep: 9, h: 50 })], { 22: { n: 1, replies: 6, at: now } })), { now, tz: 'Asia/Bangkok' });
ok('every title is a tap-to-open link; HTML in titles is escaped', /<a href="https:\/\/www\.blackhatworld\.com\/seo\/t\.21\/">Need &lt;b&gt;casino&lt;\/b&gt; SEO<\/a>/.test(list), list);
ok('NEW and (1) +3 since shown, with reply counts and when', /NEW <a/.test(list) && /\(1\) <a/.test(list) && /9 replies \(\+3 since\)/.test(list) && /today \d\d:\d\d/.test(list) && /2 days ago/.test(list), list);
ok('unknown reply count is "?", never 0', /replies \?/.test(kws.formatList('x', 'buyers', [{ ...R(30, 'x'), replyCount: null, seen: 0 }], { now })));
let sh = kws.remember({}, [R(40, 'a', { rep: 3 })]); sh = kws.remember(sh, [R(40, 'a', { rep: 5 })]);
ok('each list send adds 1 to the count and stores the reply count', sh['40'].n === 2 && sh['40'].replies === 5);

// ---- live run ----
globalThis.__searchCalls = 0;
globalThis.__searchPages = [
  { rows: [R(101, 'Need SEO for new casino site', { rep: 2 }), R(102, 'Looking for igaming media buyer', { rep: 0 }), R(103, 'Casino backlinks cheapest ⭐', { rep: 3 }), R(101, 'Re: Need SEO for new casino site', { kind: 'post', rep: null })], next: true },
  { rows: [R(104, 'Is casino SEO still working?', { rep: 25 }), R(105, 'Need casino content writer', { rep: 4, author: 'amy' })], next: true },
  { rows: [R(106, 'Need casino content writer', { rep: 1, author: 'amy', h: 40 })], next: true },
  { rows: [R(999, 'page 4 must never be read')], next: false }
];
opened.length = 0; sent = [];
await bg.__kwRunForTest('casino', cfg);
ok('one search for the word only, 3 pages max (page 4 never read)', globalThis.__searchCalls === 3 && opened.length === 3 && opened.every((u) => /blackhatworld\.com\/search/.test(u)), { calls: globalThis.__searchCalls, opened });
ok('first page: newest first, last 30 days, threads grouped', /keywords=casino/.test(opened[0]) && /o=date/.test(opened[0]) && /newer_than/.test(opened[0]) && /grouped=1/.test(opened[0]), opened[0]);
const sum = sent[sent.length - 1];
ok('summary: totals, groups with NEW/seen split, duplicates removed, reply buckets', /<b>5<\/b> threads found \(2 duplicates removed\)/.test(sum.text) && /Buyers.*<b>3<\/b> - 3 NEW, 0 seen before/.test(sum.text) && /Replies: 0-5 on 4 · 6-20 on 0 · 20\+ on 1/.test(sum.text), sum.text);
ok('summary has the buttons', JSON.stringify(sum.kb).includes('kw:buyers') && JSON.stringify(sum.kb).includes('kw:services') && JSON.stringify(sum.kb).includes('kw:low'), sum.kb);
sent = [];
let r = await bg.__kwTapForTest({ threadId: 'buyers' }, cfg);
const l1 = sent[0];
ok('tap Buyers -> list of 3, all NEW, titles are links, sent as HTML', l1 && l1.html && (l1.text.match(/🆕 NEW <a href=/g) || []).length === 3 && !/\(1\)/.test(l1.text), l1 && l1.text);
// the same search again later: they come back as (1), never silently dropped, never doubled
globalThis.__searchPages = [{ rows: [R(101, 'Need SEO for new casino site', { rep: 6 }), R(107, 'Need casino affiliate manager', { rep: 0, h: 0.2 })], next: false }];
sent = []; await bg.__kwRunForTest('casino', cfg);
ok('second search: summary says what is NEW and what was seen', /Buyers.*<b>2<\/b> - 1 NEW, 1 seen before/.test(sent[sent.length - 1].text), sent[sent.length - 1].text);
sent = []; await bg.__kwTapForTest({ threadId: 'buyers' }, cfg);
ok('...list: NEW on top, the old one as (1) with +4 replies since', /🆕 NEW <a[^>]*>Need casino affiliate manager[\s\S]*\(1\) <a[^>]*>Need SEO for new casino site[\s\S]*6 replies \(\+4 since\)/.test(sent[0].text), sent[0].text);
// budget: 12 pages/hour -> 4 searches
bags.local.askReads = Array.from({ length: 11 }, () => Date.now());
sent = []; globalThis.__searchCalls = 0; await bg.__kwRunForTest('pbn', cfg);
ok('over the hourly page budget -> refused with a wait time, nothing read', globalThis.__searchCalls === 0 && /safe limit/.test(sent[0].text), sent);
bags.local.askReads = [];
// pause
bags.local.sourcesBackoffUntil = Date.now() + 600000; sent = []; globalThis.__searchCalls = 0;
await bg.__kwRunForTest('pbn', cfg);
ok('never during a BHW pause', globalThis.__searchCalls === 0 && /check is up/.test(sent[0].text), sent);
delete bags.local.sourcesBackoffUntil;
// old search buttons
bags.local.kwLast.at = Date.now() - 4 * H;
r = await bg.__kwTapForTest({ threadId: 'buyers' }, cfg);
ok('an old summary button asks for a fresh search', /old/.test(r), r);
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(0);
