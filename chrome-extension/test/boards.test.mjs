// 1.37.0 boards: first page of one board -> threads you have not replied to (harness from kwsearch.test).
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
const boards = await import('../src/boards.js');
const L = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/t.${id}/`, title, author: o.author || `user${id}`, lastPoster: o.last || `poster${id}`, forum: '', forumNode: '',
  startedAt: new Date(now - 50 * H).toISOString(), lastActivityAt: new Date(now - (o.h ?? 1) * H).toISOString(), replyCount: o.rep === undefined ? 4 : o.rep, views: o.views === undefined ? 1234 : o.views,
  sticky: !!o.sticky, locked: !!o.locked, mine: !!o.mine });

// ---- pure ----
const P = (t) => boards.parseBoards(t);
ok('"boards" / "board" / "/boards" -> the menu', P('boards').menu && P('board').menu && P('/boards').menu && !P('boards').board);
ok('"boards google" / "boards google ads" / "board cloaking" / "boards facebook" -> that board', P('boards google').board.id === '83' && P('boards google ads').board.id === '83' && P('board cloaking').board.id === '2' && P('boards facebook').board.id === '219' && P('boards facebook ads').board.id === '219');
ok('an unknown board -> the menu, saying so', P('boards xyz').menu && P('boards xyz').unknown === 'xyz' && /No board called "xyz"/.test(boards.menuText('xyz')));
ok('other texts are not for boards', P('casino') === null && P('new') === null && P('ping casino') === null && P('boarding pass') === null);
const kb = boards.menuKeyboard().inline_keyboard.flat();
ok('menu: a button per board, Google Ads / Facebook Ads / Cloaking first, data fits Telegram', kb.length === boards.BOARDS.length && kb[0].text === 'Google Ads' && kb[1].text === 'Facebook Ads' && /Cloaking/.test(kb[2].text) && kb.every((b) => /^bd:\d+$/.test(b.callback_data)));
ok('board address', boards.boardUrl(boards.boardById('83')) === 'https://www.blackhatworld.com/forums/google-ads.83/' && boards.boardUrl(boards.boardById('2')) === 'https://www.blackhatworld.com/forums/cloaking-and-content-generators.2/');
const rows = [L(1, 'Pinned rules', { sticky: true }), L(2, 'Google Ads suspended again', { rep: 12, h: 2 }), L(3, 'I replied here', { mine: true }), L(4, 'Closed thread', { locked: true }),
  L(5, 'Ads account for sale $50'), L(6, 'PMax not spending <help>', { rep: 0, h: 0.5, views: 45 }), L(7, 'Also replied', { mine: true }), L(8, 'Old one', { h: 30, rep: 230, views: 15400 })];
const { SELLER_TITLE } = await import('../src/radar.js');
const pk = boards.pick(rows, { skipTitle: [SELLER_TITLE], shown: { 8: now } });
ok('pick: threads with your mark are hidden and counted; pinned / locked / sales skipped', pk.total === 8 && pk.replied === 2 && pk.skipped === 3 && pk.open.map((r) => r.threadId).join() === '6,2,8', pk.open.map((r) => r.threadId));
const out = boards.format(boards.boardById('83'), pk, { now, tz: 'Asia/Bangkok' });
ok('list: header counts', /📋 <b>Google Ads<\/b> - first page: 8 threads/.test(out.text) && /✅ 2 you replied \(hidden\) · <b>3 not replied<\/b> · 3 pinned \/ locked \/ sales \(hidden\)/.test(out.text), out.text);
ok('list: total posts in each thread (replies + 1), views, last reply', /<b>13<\/b> posts · 1\.2K views · last reply (today|yesterday) \d\d:\d\d by poster2/.test(out.text) && /<b>1<\/b> post · 45 views/.test(out.text) && /<b>231<\/b> posts · 15K views/.test(out.text), out.text);
ok('list: titles are links, HTML escaped, 🆕 only on ones not shown before', /🆕 <a href="https:\/\/www\.blackhatworld\.com\/seo\/t\.6\/">PMax not spending &lt;help&gt;<\/a>/.test(out.text) && /3\. <a href=[^>]*>Old one/.test(out.text) && !/I replied here|Pinned rules|for sale/.test(out.text));
ok('list: says nothing was typed or sent', /nothing was typed or sent on BHW/.test(out.text) && out.sent.length === 3);
const htmlOk = (t) => !String(t).match(/<(?!a href="[^"<>]*">|\/a>|b>|\/b>)/g);
ok('valid Telegram HTML', htmlOk(out.text) && htmlOk(boards.menuText('a<b')));
ok('all replied -> says so', /You replied in every open thread/.test(boards.format(boards.boardById('83'), boards.pick([L(3, 'x', { mine: true })]), { now }).text));
const long = boards.format(boards.boardById('83'), boards.pick(Array.from({ length: 60 }, (_, i) => L(100 + i, `A long Google Ads question title number ${i} about suspended accounts and payments and more words`))), { now });
ok('a long page stays under Telegram\'s limit and says how many more', long.text.length <= 4000 && /…and \d+ more not replied/.test(long.text) && long.sent.length < 60, long.text.length);
ok('remember: shown ids kept 30 days', (() => { const s = boards.remember({ 1: now - 40 * 86400000, 2: now - 86400000 }, [{ threadId: '9' }], now); return !s['1'] && s['2'] && s['9'] === now; })());

// ---- live ----
globalThis.__newCalls = 0; globalThis.__newPages = []; opened.length = 0; sent = [];
ok('"boards" -> menu with buttons, no BHW page', await bg.__boardsCommandForTest('boards', cfg) === true && opened.length === 0 && /Boards/.test(sent[0].text) && JSON.stringify(sent[0].kb).includes('bd:83'), sent);
ok('"casino" is not a boards command', await bg.__boardsCommandForTest('casino', cfg) === false);
globalThis.__newPages = [{ rows, next: true }]; sent = []; opened.length = 0;
let r = await bg.__boardTapForTest({ action: 'bd', threadId: '83' }, cfg);
ok('tap Google Ads -> exactly 1 BHW page, that board\'s first page', opened.length === 1 && opened[0] === 'https://www.blackhatworld.com/forums/google-ads.83/' && globalThis.__newCalls === 1, opened);
ok('...and the list of not-replied threads, as HTML', sent.length === 1 && sent[0].html && /3 not replied/.test(sent[0].text) && (sent[0].text.match(/<a href=/g) || []).length === 3 && /3 not replied/.test(r), sent[0] && sent[0].text);
globalThis.__newPages = [{ rows, next: false }]; sent = []; opened.length = 0;
await bg.__boardsCommandForTest('boards google', cfg);
ok('"boards google" reads it directly; the second time nothing is 🆕 (already shown), but all 3 still listed', opened.length === 1 && !/🆕 <a/.test(sent[0].text) && (sent[0].text.match(/<a href=/g) || []).length === 3, sent[0] && sent[0].text);
bags.local.sourcesBackoffUntil = Date.now() + 600000; sent = []; opened.length = 0;
await bg.__boardsCommandForTest('boards cloaking', cfg);
ok('never during a BHW pause', opened.length === 0 && /check is up/.test(sent[0].text), sent);
delete bags.local.sourcesBackoffUntil;
globalThis.__mode = 'check'; sent = []; opened.length = 0; globalThis.__newPages = [{ rows, next: false }];
await bg.__boardsCommandForTest('boards cloaking', cfg);
ok('BHW check on the page -> stops, says so, no list', !sent.some((m) => /not replied/.test(m.text)) && sent.some((m) => /check/i.test(m.text)), sent.map((m) => m.text.slice(0, 80)));
globalThis.__mode = 'ok';
const { GUIDE } = bg;
ok('pinned guide has the boards lines', !GUIDE || /boards/.test(Array.isArray(GUIDE) ? GUIDE.join('\n') : String(GUIDE)));
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
