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
    if (func.name === 'extractRadarListing' && globalThis.__newPages) { const p = globalThis.__newPages.shift() || { rows: [], next: false }; globalThis.__newCalls++; return [{ result: { rows: p.rows, next: p.next, loggedIn: true, me: 'bargainbed', url: 'https://www.blackhatworld.com/whats-new/posts/555/' } }]; }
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
ok('1.36.3: only NEW listed; already-shown ones are a count, not repeated', /NEW <a/.test(list) && !/\(1\) <a/.test(list) && /already shown \(not repeated\)/.test(list) && /(today|yesterday) \d\d:\d\d|[23] days ago/.test(list), list);
ok('unknown reply count is "?", never 0', /replies \?/.test(kws.formatList('x', 'buyers', [{ ...R(30, 'x'), replyCount: null, seen: 0 }], { now })));
let sh = kws.remember({}, [R(40, 'a', { rep: 3 })]); sh = kws.remember(sh, [R(40, 'a', { rep: 5 })]);
ok('each list send adds 1 to the count and stores the reply count', sh['40'].n === 2 && sh['40'].replies === 5);


{ const N = Date.parse('2026-12-04T05:00:00Z');   // 12:00 in Bangkok
  ok('"when": today / yesterday / n days ago, in your time zone', kws.when('2026-12-04T02:12:00Z', N, 'Asia/Bangkok') === 'today 09:12' && kws.when('2026-12-03T11:40:00Z', N, 'Asia/Bangkok') === 'yesterday 18:40' && kws.when('2026-12-01T05:00:00Z', N, 'Asia/Bangkok') === '3 days ago' && kws.when(null, N) === 'date unknown'); }

// ---- 1.31.2: links survive long lists; pages, replies/day, growth, going hot ----
{ const longList = Array.from({ length: 40 }, (_, i) => ({ ...R(600 + i, `Casino SEO service with a very long sales title number ${i} - guaranteed results, white hat, fast delivery & reports`, { rep: i, forum: 'SEO - Link building' }), seen: 0, since: null }));
  const t = kws.formatList('casino', 'services', longList, { now, tz: 'Asia/Bangkok' });
  const links = (t.match(/<a href="[^"]+">[^<]*<\/a>/g) || []).length;
  ok('a long Services list stays under Telegram\'s limit, every link whole, and says how many more', t.length <= 4000 && links >= 10 && (t.match(/<a /g) || []).length === links && /…and \d+ more/.test(t), { len: t.length, links });
  ok('...and only the ones that fitted count as shown', kws.fitCount(longList, { now }) === links); }
{ const it = kws.applyMetrics([{ ...R(700, 'Casino thread', { rep: 45, h: 48 }) }, { ...R(701, 'Quiet thread', { rep: 2, h: 48 }) }, { ...R(702, 'Unknown', { rep: null }) }], {}, now);
  ok('pages = replies / 20 (45 replies = 3 pages, 2 replies = 1 page, unknown = none)', it[0].pages === 3 && it[1].pages === 1 && it[2].pages === null);
  ok('replies a day since it started (45 in 48 h = 23/day); 🔥 at 10+/day', it[0].perDay === 23 && it[0].hot === true && it[1].perDay === 1 && it[1].hot === false);
  const line = kws.lineOf(it[0], { now, tz: 'Asia/Bangkok' });
  ok('the line shows pages, per day and the 🔥', /^🔥 🆕 NEW <a/.test(line) && /45 replies · 3 pages · 23\/day/.test(line), line); }
{ let snap = kws.updateSnap({}, [{ threadId: '800', replyCount: 10 }], now - 8 * H);
  const g = kws.applyMetrics([{ ...R(800, 'Old service thread', { rep: 30, h: 24 * 20 }) }], snap, now);
  ok('growth since the last look: +20 in 8 h, and that makes it 🔥 going hot even though it is old', g[0].grew && g[0].grew.d === 20 && g[0].grew.h === 8 && g[0].hot === true && /\+20 in 8 h/.test(kws.lineOf(g[0], { now })), g[0]);
  const snap2 = kws.updateSnap(snap, [{ threadId: '800', replyCount: 30 }], now);
  const snap3 = kws.updateSnap(snap2, [{ threadId: '800', replyCount: 31 }], now + 10 * 60000);
  ok('a search 10 min later keeps the older snapshot (growth always spans an hour or more)', snap3['800'].r === 30 && snap3['800'].at === now);
  ok('no growth shown on the first look', kws.applyMetrics([{ ...R(801, 'x', { rep: 3 }) }], {}, now)[0].grew === null); }
{ const g = kws.groupsOf(kws.applyMetrics([{ ...R(900, 'Need casino SEO', { rep: 30, h: 24 }), seen: 0 }, { ...R(901, 'Casino question?', { rep: 1, h: 24 }), seen: 0 }], {}, now));
  ok('a 🔥 Going hot button comes first (after the New / HAF / All row) when something is hot', g.hot.length === 1 && JSON.stringify(kws.summaryKeyboard(g).inline_keyboard[1][0]).includes('kw:hot') && JSON.stringify(kws.summaryKeyboard(g).inline_keyboard[0]).includes('kw:all')); }

{ const K = await import('../src/keywords.js');
  ok('1.32: 11 categories x 10 keywords, no duplicate keywords', K.CLUSTERS.length === 11 && K.CLUSTERS.every((c) => c.words.length === 10) && new Set(K.CLUSTERS.flatMap((c) => c.words)).size === 110);
  const all = [...K.categoriesKeyboard().inline_keyboard.flat(), ...K.CLUSTERS.flatMap((c) => K.clusterKeyboard(c).inline_keyboard.flat())];
  ok('1.32: every button fits Telegram (callback data under 64 bytes)', all.every((b) => Buffer.byteLength(b.callback_data) <= 64));
  ok('1.32: a keyword button maps back to its word', K.wordOf('pbn.4') === 'niche edits' && K.wordOf('buyer.0') === 'looking for' && K.wordOf('x.1') === ''); }

{ const it = kws.applyMetrics([{ ...R(950, 'Slow thread', { rep: 4, h: 24 * 20 }) }], {}, now)[0];
  ok('1.32.2: a slow thread shows <1/day (as &lt;1 so Telegram keeps the links), never 0/day', /4 replies · 1 page · &lt;1\/day/.test(kws.lineOf(it, { now })), kws.lineOf(it, { now })); }
// 1.32.3: Telegram HTML guard - only <a href="...">, </a>, <b>, </b> may appear; any other "<" makes Telegram drop ALL formatting (the links).
const htmlOk = (t) => { const bad = String(t).match(/<(?!a href="[^"<>]*">|\/a>|b>|\/b>)/g); return !bad; };
{ const mixed = kws.applyMetrics([{ ...R(960, 'Slow <b>bold</b> & "quoted" thread ⭕✅', { rep: 4, h: 24 * 20 }), seen: 1, since: 0 }, { ...R(961, 'Hot one 🔥', { rep: 90, h: 24 }), seen: 0 }, { ...R(962, 'Unknown', { rep: null }), seen: 0 }], { 960: { r: 1, at: now - 9 * H } }, now);
  const t1 = kws.formatList('x < y & z', 'services', mixed, { now, tz: 'Asia/Bangkok' });
  const g = kws.groupsOf(mixed);
  const t2 = kws.formatSummary('x < y & z', g, { total: 3, dupes: 1, pages: 2, online: '' });
  const ng = kws.newGroups([], { now }).groups;
  const t3 = kws.formatNewSummary(ng, { total: 0, pages: 1, sinceMs: now - 24 * H, tz: 'Asia/Bangkok', stopped: 'x' });
  const t4 = kws.formatList('New threads', 'casino', mixed, { now, label: 'Casino / gambling' });
  ok('1.32.3: every list / summary is valid Telegram HTML (no stray "<"), so links always survive', [t1, t2, t3, t4].every(htmlOk), [t1, t2, t3, t4].filter((t) => !htmlOk(t)).map((t) => t.match(/<(?!a href="[^"<>]*">|\/a>|b>|\/b>).{0,20}/g))); }
// ---- live run ----
globalThis.__searchCalls = 0;
globalThis.__searchPages = [
  { rows: [R(101, 'Need SEO for new casino site', { rep: 2 }), R(102, 'Looking for igaming media buyer', { rep: 0 }), R(103, 'Casino backlinks cheapest ⭐', { rep: 3 }), R(101, 'Re: Need SEO for new casino site', { kind: 'post', rep: null })], next: true },
  { rows: [R(104, 'Is casino SEO still working?', { rep: 25 }), R(105, 'Need casino content writer', { rep: 4, author: 'amy' })], next: true },
  { rows: [R(106, 'Need casino content writer', { rep: 1, author: 'amy', h: 40 })], next: true },
  { rows: [R(102, 'Re: Looking for igaming media buyer', { kind: 'post', rep: null })], next: true },
  { rows: [R(104, 'Re: Is casino SEO still working?', { kind: 'post', rep: null })], next: true },
  { rows: [R(999, 'page 6 is a post page: no word in the title, never listed', { kind: 'post', rep: null })], next: true },
  { rows: [], next: false }
];
opened.length = 0; sent = [];
await bg.__kwRunForTest('casino', cfg);
ok('one search for the word only: 5 title pages max + 2 pages of newest posts (1.36.5)', globalThis.__searchCalls === 7 && opened.length === 7 && opened.every((u) => /blackhatworld\.com\/search/.test(u)), { calls: globalThis.__searchCalls, opened });
ok('first page: thread titles only, newest first, last 30 days, threads grouped', /c\[title_only\]=1/.test(opened[0]) && /keywords=casino/.test(opened[0]) && /o=date/.test(opened[0]) && /newer_than/.test(opened[0]) && /grouped=1/.test(opened[0]), opened[0]);
const sum = sent[sent.length - 1];
ok('summary: totals, groups with NEW/seen split, duplicates removed, reply buckets', /<b>5<\/b> threads found \(4 duplicates removed\)/.test(sum.text) && /Buyers.*<b>3<\/b> - 3 NEW, 0 seen before/.test(sum.text) && /Replies: 0-5 on 4 · 6-20 on 0 · 20\+ on 1/.test(sum.text), sum.text);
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
ok('1.36.3: ...list: the NEW one only, the old one not repeated', /🆕 NEW <a[^>]*>Need casino affiliate manager/.test(sent[0].text) && !/Need SEO for new casino site/.test(sent[0].text) && /1 already shown/.test(sent[0].text), sent[0].text);
// 1.32.6: no search cap - even after many searches this hour, your search still runs
bags.local.askReads = Array.from({ length: 30 }, () => Date.now());
sent = []; globalThis.__searchCalls = 0; await bg.__kwRunForTest('pbn', cfg);
ok('many searches this hour -> still searches, never "send it again in N min"', globalThis.__searchCalls > 0 && !/safe limit/.test(JSON.stringify(sent)), sent);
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


// ---- 1.36.5: older threads with the word in the title and NEW replies (owner 26 Dec: "iptv" gave 1, BHW showed 3 more) ----
{ ok('titleHas: every word, any case, word start', kws.titleHas('IPTV ads rejected', 'iptv') && kws.titleHas('I need help for my iptv website', 'iptv') && kws.titleHas('Need Google Ads help', 'google ads') && !kws.titleHas('Powerfull Casino PBN Backlinks', 'iptv') && !kws.titleHas('HAF Reddit Marketer', 'iptv'));
  const Pst = (id, title, no, o = {}) => ({ ...R(id, title, { kind: 'post', rep: null, ...o }), postNo: no });
  const act = kws.activeItems([Pst(301, 'How do some IPTV sites keep their homepage on Google after DMCA?', 30), Pst(302, 'Powerfull Casino PBN Backlinks', 108, { forum: 'SEO - Link building' }), Pst(303, 'I need help for my iptv website', 14), Pst(301, 'How do some IPTV sites keep their homepage on Google after DMCA?', 29, { h: 9 }), Pst(304, 'iptv already found by title', 3)], 'iptv', new Set(['304']));
  ok('active: only title matches, one per thread, not the ones the title search already has', act.items.map((i) => i.threadId).join() === '301,303' && act.items.every((i) => i.revived), act.items.map((i) => i.threadId));
  ok('active: "Post #30" = 29 replies (never "?")', act.items[0].replyCount === 29 && act.items[1].replyCount === 13, act.items.map((i) => i.replyCount));
  const m5 = kws.applyMetrics(kws.markSeen(act.items, {}), {}, now);
  const g5 = kws.groupsOf(m5);
  ok('active: own group + button, counted in New and All', g5.active.length === 2 && g5.all.length === 2 && g5.fresh.length === 2 && JSON.stringify(kws.summaryKeyboard(g5)).includes('kw:active'));
  ok('active: summary line', /🔄 Active again \(older threads, new replies in these days\): <b>2<\/b>/.test(kws.formatSummary('iptv', g5, { total: 2, pages: 3 })));
  const ln = kws.lineOf(m5[0], { now, tz: 'Asia/Bangkok' });
  ok('active: the line says "last reply ..." and no fake per-day rate', /last reply (today|yesterday) \d\d:\d\d · 29 replies · 2 pages/.test(ln) && !/\/day/.test(ln), ln);
  ok('range url without title-only for the posts pass', !/title_only/.test(kws.rangeUrl('iptv', '2026-12-20', '2026-12-26', { titleOnly: false })) && /newer_than\]=2026-12-19/.test(kws.rangeUrl('iptv', '2026-12-20', '2026-12-26', { titleOnly: false })));
  // live: title search gives 1, the posts pass adds the 2 older threads
  globalThis.__searchCalls = 0; opened.length = 0; sent = [];
  globalThis.__searchPages = [
    { rows: [R(310, 'i want to promote my iptv website', { rep: 9 })], next: false },
    { rows: [Pst(302, 'Powerfull Casino PBN Backlinks', 108, { forum: 'SEO - Link building' }), Pst(301, 'How do some IPTV sites keep their homepage on Google after DMCA?', 30), Pst(305, 'HAF Reddit Marketer', 7, { forum: 'Hire a Freelancer' }), Pst(303, 'I need help for my iptv website', 14), Pst(310, 'i want to promote my iptv website', 10)], next: false }
  ];
  await bg.__kwRunForTest('iptv', cfg);
  const s5 = sent[sent.length - 1];
  ok('live: 1 title page + 1 posts page; posts page is the full search (no title-only)', globalThis.__searchCalls === 2 && /title_only/.test(opened[0]) && !/title_only/.test(opened[1]) && /keywords=iptv/.test(opened[1]) && /o=date/.test(opened[1]), opened);
  ok('live: 3 threads (1 started in the days + 2 active again); sellers / HAF replies without the word in the title left out', /<b>3<\/b> threads found/.test(s5.text) && /Active again[^\n]*<b>2<\/b>/.test(s5.text) && JSON.stringify(s5.kb).includes('Active again (2)'), s5.text);
  sent = []; await bg.__kwTapForTest({ threadId: 'active' }, cfg);
  ok('live: tap Active again -> the 2 threads, with links', /How do some IPTV sites/.test(sent[0].text) && /I need help for my iptv website/.test(sent[0].text) && !/Casino PBN|Reddit Marketer/.test(sent[0].text) && (sent[0].text.match(/<a href=/g) || []).length === 2, sent[0] && sent[0].text); }

// ---- 1.31 "new": topics ----
ok('topics: casino first, then PBN, SEO, ads, crypto, other', kws.topicOf('Casino SEO in 2027') === 'casino' && kws.topicOf('Selling PBN links? no - need PBN advice') === 'pbn'
  && kws.topicOf('Google core update hit my site') === 'seo' && kws.topicOf('Facebook ads account banned') === 'ads' && kws.topicOf('Best crypto airdrops') === 'crypto' && kws.topicOf('My cat') === 'other');
const L = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/n.${id}/`, title, author: o.author || `u${id}`, forum: o.forum || 'Black Hat SEO',
  startedAt: new Date(now - (o.h ?? 1) * H).toISOString(), lastActivityAt: new Date(now - (o.la ?? o.h ?? 1) * H).toISOString(), replyCount: o.rep ?? 1 });
bags.local.kwShown = {}; bags.local.askReads = []; delete bags.local.newCursor;
globalThis.__newCalls = 0;
globalThis.__newPages = [
  { rows: [L(201, 'Starting an online casino, need advice', { rep: 3 }), L(202, 'Best traffic for igaming offers?', { rep: 0 }), L(203, 'Cheap casino backlinks ⭐'), L(204, 'Hello everyone, new here'), L(205, 'Need casino SEO', { forum: 'Hire a Freelancer' })], next: true },
  { rows: [L(206, 'PBN footprints in 2027', { h: 5 }), L(207, 'Core update killed my rankings', { h: 6 }), L(208, 'Old thread bumped about casino', { h: 80, la: 7 })], next: true },
  { rows: [L(209, 'Crypto airdrop farming', { h: 10 }), L(210, 'My cat walked on my keyboard', { h: 11 })], next: true },
  { rows: [L(211, 'Facebook ads banned again', { h: 20 }), L(212, 'Something old', { h: 30, la: 30 })], next: true },
  { rows: [L(213, 'page 5 - older activity', { h: 40, la: 40 })], next: true },
  { rows: [L(299, 'page 6 must never be read', { h: 1 })], next: false }
];
opened.length = 0; sent = [];
let nr = await bg.__newRunForTest(cfg);
ok('"new" reads BHW\'s newest list, stops at activity older than 24 h (here page 4), never past 5', globalThis.__newCalls === 4 && opened.every((u) => /whats-new/.test(u)) && /whats-new\/posts\/555\/page-2$/.test(opened[1]), { calls: globalThis.__newCalls, opened });
const ns = sent[sent.length - 1];
ok('summary: started-in-24h count, topic count, sellers/hellos/HAF left out', /<b>7<\/b> new threads · <b>6<\/b> with a topic \(6 NEW to you\)/.test(ns.text), ns.text);
const kb = JSON.stringify(ns.kb);
ok('one button per topic with its count', kb.includes('Casino / gambling (2)') && kb.includes('PBN / links (1)') && kb.includes('SEO / AEO (1)') && kb.includes('Ads / PPC (1)') && kb.includes('Crypto (1)') && kb.includes('Other (1)') && kb.includes('All with a topic (6)') && kb.includes('nw:casino'), ns.kb);
sent = []; await bg.__kwTapForTest({ action: 'nw', threadId: 'casino' }, cfg);
ok('tap Casino: exactly those threads, links, NEW, replies', (sent[0].text.match(/🆕 NEW <a href=/g) || []).length === 2 && /Starting an online casino/.test(sent[0].text) && /Casino \/ gambling: <b>2 new/.test(sent[0].text) && !/backlinks|Hire|bumped/.test(sent[0].text), sent[0].text);
// 8 hours later: only up to where you were last time; seen ones as (1)
globalThis.__newCalls = 0;
globalThis.__newPages = [
  { rows: [L(220, 'Sweepstakes casino legal?', { h: 0.5 }), L(201, 'Starting an online casino, need advice', { rep: 7, h: 1 })], next: true },
  { rows: [L(221, 'Something older than last check', { h: 2, la: -1 })], next: true }
];
bags.local.newCursor = Date.now() + 1;   // pretend the last "new" was just now: page 1 already reaches it
sent = []; nr = await bg.__newRunForTest(cfg);
ok('next time: stops as soon as it reaches what you already got (1 page)', globalThis.__newCalls === 1, globalThis.__newCalls);
sent = []; await bg.__kwTapForTest({ action: 'nw', threadId: 'casino' }, cfg);
ok('1.36.3: ...the casino list: the NEW one only, the old one not repeated', /🆕 NEW <a[^>]*>Sweepstakes casino legal\?/.test(sent[0].text) && !/Starting an online casino/.test(sent[0].text) && /1 already shown/.test(sent[0].text), sent[0].text);
globalThis.__newPages = null;

// 1.31.1: busy forum - activity stays recent on every page: stops at 10 pages, never more
bags.local.askReads = []; delete bags.local.newCursor; globalThis.__newCalls = 0;
globalThis.__newPages = Array.from({ length: 12 }, (_, i) => ({ rows: [L(400 + i, `Casino thread ${i}`, { h: 0.5 + i * 0.1 })], next: true }));
sent = []; await bg.__newRunForTest(cfg);
ok('"new" reads at most 10 pages, even on a very busy day', globalThis.__newCalls === 10, globalThis.__newCalls);
globalThis.__newPages = null; bags.local.askReads = [];
bags.local.sourcesBackoffUntil = Date.now() + 600000; sent = [];
nr = await bg.__newRunForTest(cfg);
ok('"new" never reads during a BHW pause', nr.skipped === 'wall' && /check is up/.test(sent[0].text));
delete bags.local.sourcesBackoffUntil;

// ---- 1.32.8: keyword + today / yesterday / dates
{
  const tz = 'Asia/Bangkok', N = Date.parse('2026-12-22T07:00:00Z');
  const P = (t) => kws.parseWhen(t, { now: N, tz });
  ok('parse: "peptide today" = today only', JSON.stringify(P('peptide today')) === JSON.stringify({ kw: 'peptide', from: '2026-12-22', to: '2026-12-22', label: 'today (22 Dec)' }), P('peptide today'));
  ok('parse: "casino yesterday" = yesterday only', P('casino yesterday').from === '2026-12-21' && P('casino yesterday').to === '2026-12-21');
  ok('parse: dates 20 dec / dec 20 / 20/12 / 2026-12-20 all = 20 Dec', ['peptide 20 dec', 'peptide dec 20', 'peptide 20/12', 'peptide 2026-12-20'].every((t) => P(t).from === '2026-12-20' && P(t).to === '2026-12-20'));
  ok('parse: ranges 18-21 dec, 18 dec to 21 dec, 18/12 - 21/12', ['peptide 18-21 dec', 'peptide 18 dec to 21 dec', 'peptide 18/12 - 21/12'].every((t) => P(t).from === '2026-12-18' && P(t).to === '2026-12-21'));
  ok('parse: 3d = last 3 days with today, weekday = last such day', P('seo 3d').from === '2026-12-20' && P('peptide fri').from === '2026-12-18');
  ok('parse: two words kept ("google ads today")', P('google ads today').kw === 'google ads');
  ok('parse: plain word / "new today" / "next 5" are not dated', P('peptide') === null && P('new today') === null && P('next 5') === null);
  ok('parse: future and older than 30 days give a clear message', /has not come yet/.test(P('peptide 2027-01-02').error) && /older than 30 days/.test(P('peptide 1 nov').error));
  ok('BHW url uses its Newer than / Older than boxes, one day slack', kws.rangeUrl('peptide', '2026-12-20', '2026-12-21') === 'https://www.blackhatworld.com/search/search?keywords=peptide&c[title_only]=1&c[newer_than]=2026-12-19&c[older_than]=2026-12-22&o=date');

  // a real run through the Telegram text: "peptide yesterday"
  const today = kws.dayOf(Date.now(), tz), yday = kws.addDays(today, -1);
  const at = (d, hm) => new Date(`${d}T${hm}:00+07:00`).toISOString();
  const D = (id, title, d, o = {}) => ({ ...R(id, title, o), at: at(d, o.t || '12:00') });
  globalThis.__searchCalls = 0;
  globalThis.__searchPages = [{ rows: [
    D(901, 'Need peptide SEO expert', yday, { forum: 'Hire a Freelancer', rep: 0 }),
    D(902, 'Peptide store backlinks wanted', yday, { forum: 'Want to Buy', rep: 1, t: '00:30' }),
    D(903, 'Peptide niche ranking question', yday, { t: '23:50' }),
    D(904, 'Peptide thread from today', today),
    D(905, 'Peptide thread from 2 days ago', kws.addDays(today, -2))
  ], next: false }];
  bags.local.askReads = []; delete bags.local.kwShown; opened.length = 0; sent = [];
  const handled = await bg.__takeAskForTest('peptide yesterday', cfg);
  const url = opened.find((u) => /search/.test(u)) || '';
  ok('Telegram "peptide yesterday" runs one dated BHW title search + one newest-posts page (1.36.5)', handled === true && globalThis.__searchCalls === 2 && url.includes(`c[newer_than]=${kws.addDays(yday, -1)}`) && url.includes(`c[older_than]=${today}`), { handled, opened });
  const sm = sent[sent.length - 1];
  ok('only yesterday\'s threads count (today and 2 days ago dropped)', /<b>3<\/b> threads found/.test(sm.text) && /yesterday/.test(sm.text), sm.text);
  ok('summary shows New / HAF / All counts', /🆕 New \(not shown to you before\): <b>3<\/b>\n💼 HAF \(Hire a Freelancer \+ Want to Buy\): <b>2<\/b>\nAll: <b>3<\/b>/.test(sm.text), sm.text);
  const k1 = sm.kb.inline_keyboard[0].map((b) => b.text).join(' | ');
  ok('first button row: New / HAF / All', k1 === '🆕 New (3) | 💼 HAF (2) | All (3)', k1);
  sent = []; await bg.__kwTapForTest({ action: 'kw', threadId: 'haf' }, cfg);
  ok('tap HAF: the 2 HAF / Want to Buy threads as links', (sent[0].text.match(/<a href=/g) || []).length === 2 && /Need peptide SEO expert/.test(sent[0].text) && !/ranking question/.test(sent[0].text), sent[0].text);
  sent = []; await bg.__kwTapForTest({ action: 'kw', threadId: 'all' }, cfg);
  ok('1.36.3: tap All after HAF: HAF ones not repeated, the other NEW', !/\(1\) <a/.test(sent[0].text) && /2 already shown/.test(sent[0].text) && /🆕 NEW <a[^>]*>Peptide niche ranking question/.test(sent[0].text), sent[0].text);
  sent = []; await bg.__takeAskForTest('peptide 2027-01-02', cfg);
  ok('a future date: a clear message, no BHW page', /has not come yet/.test(sent[0].text) && globalThis.__searchCalls === 2, sent);
  globalThis.__searchCalls = 0;
  globalThis.__searchPages = Array.from({ length: 12 }, (_, i) => ({ rows: [D(1000 + i, `Peptide busy ${i}`, yday)], next: true }));
  sent = []; await bg.__takeAskForTest('peptide yesterday', cfg);
  ok('a search by day reads up to 10 title pages + 2 newest-posts pages, never more, and says BHW has more', globalThis.__searchCalls === 12 && /<b>12<\/b> threads found/.test(sent[sent.length - 1].text) && /BHW has more results after 10 pages/.test(sent[sent.length - 1].text), { calls: globalThis.__searchCalls, t: sent[sent.length - 1].text.slice(-200) });
  globalThis.__searchCalls = 0;
  globalThis.__searchPages = [{ rows: [D(1100, 'Peptide quiet', yday)], next: false }];
  sent = []; await bg.__takeAskForTest('peptide yesterday', cfg);
  ok('a quiet day stops after 1 title page + 1 newest-posts page', globalThis.__searchCalls === 2);
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(0);
