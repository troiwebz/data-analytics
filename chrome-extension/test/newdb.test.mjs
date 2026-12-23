// 1.33.0 new-threads database (harness from kwsearch.test)
// the unread badge no longer re-reads the inbox on every HAF check.
const bags = { local: {}, sync: {} };
const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const mk = (area) => ({
  get: async (k) => { const bag = bags[area]; if (k == null) return clone(bag); const ks = Array.isArray(k) ? k : [k]; return Object.fromEntries(ks.filter((x) => x in bag).map((x) => [x, clone(bag[x])])); },
  set: async (o) => Object.assign(bags[area], clone(o)), remove: async (k) => { for (const x of (Array.isArray(k) ? k : [k])) delete bags[area][x]; }
});
globalThis.__newUrls = []; const upd = []; let tabN = 0; const opened = []; const removed = []; const activated = [];
globalThis.__mode = 'ok';   // ok | check | tick
const tabState = {};        // tabId -> 'check' | 'bhw'
globalThis.chrome = {
  runtime: { onInstalled: { addListener: () => {} }, onStartup: { addListener: () => {} }, onMessage: { addListener: () => {}, removeListener: () => {} }, getManifest: () => ({ version: '1.29.3' }), getURL: (p) => 'chrome-extension://x/' + p, lastError: null, sendMessage: async () => ({}) },
  action: { onClicked: { addListener: () => {} } },
  tabs: { onRemoved: { addListener: () => {} }, onUpdated: { addListener: (f) => upd.push(f), removeListener: (f) => { const i = upd.indexOf(f); if (i >= 0) upd.splice(i, 1); } },
    create: async ({ url }) => { const id = ++tabN; opened.push(url); globalThis.__lastUrl = url; tabState[id] = globalThis.__mode === 'ok' ? 'bhw' : globalThis.__mode; setTimeout(() => upd.slice().forEach((f) => f(id, { status: 'complete' })), 1); return { id, windowId: 1 }; },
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
    if (func.name === 'extractRadarListing' && globalThis.__newPages) { const p = globalThis.__newPages.shift() || { rows: [], next: false }; globalThis.__newCalls++; globalThis.__newUrls.push(globalThis.__lastUrl); if (p.block) return [{ result: { blocked: 'BHW blocked the page: Just a moment...' } }]; return [{ result: { rows: p.rows, next: p.next, loggedIn: true, me: 'bargainbed', url: 'https://www.blackhatworld.com/whats-new/posts/555/' } }]; }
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
const ndb = await import('../src/newdb.js');
globalThis.__searchCalls = 0;
const L = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/n.${id}/`, title, author: o.author || `u${id}`, forum: o.forum || 'Black Hat SEO',
  startedAt: new Date(now - (o.h ?? 1) * H).toISOString(), lastActivityAt: new Date(now - (o.la ?? o.h ?? 1) * H).toISOString(), replyCount: o.rep ?? 1 });
const tz = 'Asia/Bangkok';
const P = (t) => ndb.parseNew(t, { tz, parseWhen: kws.parseWhen });

// ---- pure
ok('parse: new / new 12 hours / new today / new yesterday', P('new').label === 'last 24 h' && P('new 12 hours').label === 'last 12 h' && /^today/.test(P('new today').label) && /^yesterday/.test(P('new yesterday').label));
ok('parse: topic + day ("new casino today", "new gambling 12h" = casino)', P('new casino today').topic === 'casino' && /^today/.test(P('new casino today').label) && P('new gambling 12h').topic === 'casino');
ok('parse: "new threads off" keeps its old meaning; "newbie" is not a command', P('new threads off') === null && P('newbie here') === null);
ok('parse: words / add / drop / on / off', P('new words').cmd === 'words' && P('new add cloaking').cmd === 'add cloaking' && P('new off').cmd === 'off');
ok('word hit: casino catches casinos, not "occasion"', ndb.wordHit('Best casinos for SEO', ['casino']) === 'casino' && ndb.wordHit('On occasion', ['casino']) === '');
{ const r = ndb.mergeDb({}, [L(1, 'Need casino SEO'), L(2, 'WTS cheap backlinks ⭐'), L(3, 'Old thread', { h: 24 * 9 }), L(4, 'Cloaking for FB ads'), L(5, 'Hello everyone, new here')], { now, skipTitle: [/\b(wts|cheap)\b|⭐/i] });
  ok('merge: keeps new buyer threads; sellers, 9-day-old, cloaking, hellos left out', Object.keys(r.db).join() === '1' && r.fresh.join() === '1' && r.db[1].topic === 'casino' && r.db[1].kind === 'buyers', r.db);
  const r2 = ndb.mergeDb(r.db, [{ ...L(1, 'Need casino SEO'), replyCount: 9 }], { now });
  ok('merge again: same thread not fresh, reply count updated', !r2.fresh.length && r2.db[1].replyCount === 9); }

// ---- the 3-hour read
const cfgDb = { ...cfg, newDbWords: ['casino', 'peptide'] };
bags.local.config = { ...cfgDb, configVersion: 39 };
globalThis.__newCalls = 0;
globalThis.__newPages = [
  { rows: [L(10, 'Looking for SEO expert', { h: 0.5 }), L(11, 'Is PBN dead?', { h: 1 })], next: true },
  { rows: [L(12, 'Peptide store ranking', { h: 2 }), L(13, 'old activity', { h: 30, la: 30 })], next: true },
  { rows: [L(99, 'page 3 never read')], next: true }
];
sent = [];
let r = await bg.__newDbTickForTest({ force: true });
ok('first read: stops when a page reaches activity older than 24 h (2 pages), keeps all 4 started in 7 days', globalThis.__newCalls === 2 && r.fresh === 4, { calls: globalThis.__newCalls, r });
ok('first fill sends no alerts (would flood you)', !sent.some((m) => /🔔/.test(m.text)), sent);
r = await bg.__newDbTickForTest();
ok('next read waits 3 hours', r.skipped === 'not due', r);
// 3 hours later: only what came in since
const meta = bags.local.newDbMeta; bags.local.newDbMeta = { ...meta, cursor: now - 0.25 * H, nextAt: 0 };
globalThis.__newCalls = 0;
globalThis.__newPages = [
  { rows: [L(20, 'New online casino needs links', { h: 0.1 }), L(21, 'Peptide brand looking for ads', { h: 0.2 }), L(10, 'Looking for SEO expert', { h: 0.5, rep: 6 })], next: true },
  { rows: [L(98, 'never read')], next: true }
];
sent = [];
r = await bg.__newDbTickForTest();
ok('later read: 1 page (reached what was saved), 2 new', globalThis.__newCalls === 1 && r.fresh === 2, { calls: globalThis.__newCalls, r });
ok('watch words ping at once: casino and peptide, one message grouped by category (1.36.0)', sent.filter((m) => /^🔔 <b>🎰 Casino \(1\) · 🧪 Peptides \(1\)<\/b>/.test(m.text)).length === 1 && sent.every((m) => /<a href=/.test(m.text)), sent.map((m) => m.text));
ok('reply counts move for known threads', bags.local.newDb['10'].replyCount === 6);

// ---- "new" in Telegram: no fresh read within 10 min, answered from the database
globalThis.__newCalls = 0; sent = []; bags.local.kwShown = {};
await bg.__newAskForTest('new', cfgDb);
let sm = sent[sent.length - 1];
ok('"new" right after a read: no BHW page, counts from the database', globalThis.__newCalls === 0 && /<b>5<\/b> threads · 🆕 <b>5<\/b> new to you/.test(sm.text), sm.text);
ok('Buyers / Generic counts and topics line', /🛒 Buyers[^:]*: <b>3<\/b>/.test(sm.text) && /💬 Generic[^:]*: <b>2<\/b>/.test(sm.text) && /Casino \/ gambling 1/.test(sm.text) && /Peptides 2/.test(sm.text), sm.text);
const row1 = sm.kb.inline_keyboard[0].map((b) => b.text).join(' | ');
ok('buttons: Buyers / Generic / All, then topics', row1 === '🛒 Buyers (3 new) | 💬 Generic (2 new) | All (5 new)' && JSON.stringify(sm.kb).includes('db:t-peptide'), sm.kb);
sent = []; await bg.__dbTapForTest({ action: 'db', threadId: 'buyers' }, cfgDb);
ok('tap Buyers: 3 links, NEW', (sent[0].text.match(/🆕 NEW <a href=/g) || []).length === 3 && !/Is PBN dead/.test(sent[0].text), sent[0].text);
sent = []; await bg.__newAskForTest('new peptide', cfgDb);
sm = sent[sent.length - 1];
ok('"new peptide": only the peptide topic, no topic buttons', /<b>2<\/b> threads/.test(sm.text) && !JSON.stringify(sm.kb).includes('db:t-'), sm.text);
// 12 hours later: "new" tops up first
bags.local.newDbMeta = { ...bags.local.newDbMeta, lastRead: now - 12 * H, cursor: now - 12 * H };
globalThis.__newCalls = 0;
globalThis.__newPages = [{ rows: [L(30, 'Need gambling affiliate SEO', { h: 0.1 })], next: true }, { rows: [L(31, 'x', { h: 13, la: 13 })], next: true }];
sent = []; await bg.__newAskForTest('new 12 hours', cfgDb);
sm = sent[sent.length - 1];
ok('after 12 h, "new 12 hours" reads only what came in since (2 pages) then answers', globalThis.__newCalls === 2 && /Updating the database first/.test(sent[0].text) && /last 12 h/.test(sm.text), { calls: globalThis.__newCalls, t: sent.map((m) => m.text.slice(0, 80)) });
// a check while topping up: answered from the database with a note, cursor not moved
bags.local.newDbMeta = { ...bags.local.newDbMeta, lastRead: now - 5 * H };
const cur0 = bags.local.newDbMeta.cursor;
globalThis.__newPages = null; globalThis.__mode = 'check'; sent = [];
await bg.__newAskForTest('new', cfgDb);
globalThis.__mode = 'ok';
sm = sent[sent.length - 1];
ok('BHW check during the update: still answers from the database, says so, cursor kept', /BHW showed its check/.test(sm.text) && /threads/.test(sm.text) && bags.local.newDbMeta.cursor === cur0, sm.text);
for (const k of Object.keys(bags.local)) if (/wall|backoff|Until|bhwCheck/i.test(k)) delete bags.local[k];
sent = []; await bg.__newAskForTest('new add cloaking', cfgDb);
ok('"new add cloaking" adds an alert word', (bags.local.config.newDbWords || []).includes('cloaking') && /cloaking/.test(sent[0].text), sent);

// ---- a check in the middle: the next read does the new part, then jumps to the page it stopped on
for (const k of Object.keys(bags.local)) if (/wall|backoff|Until|bhwCheck/i.test(k)) delete bags.local[k];
bags.local.newDbMeta = { ...bags.local.newDbMeta, cursor: now - 10 * H, nextAt: 0, resume: null };
globalThis.__newCalls = 0;
globalThis.__newPages = [
  { rows: [L(40, 'Fresh one', { h: 0.2 })], next: true },
  { rows: [L(41, 'Page two', { h: 2 })], next: true },
  { rows: [L(42, 'Page three', { h: 3 })], next: true },
  { block: true }
];
r = await bg.__newDbTickForTest({ force: true });
const m1 = bags.local.newDbMeta;
ok('a check at page 4: stops, keeps pages 1-3, remembers page 3 and the old point', r.stopped && m1.resume && m1.resume.page === 3 && m1.resume.stopAt === now - 10 * H && m1.cursor === now - 10 * H && bags.local.newDb['42'], m1);
for (const k of Object.keys(bags.local)) if (/wall|backoff|Until|bhwCheck/i.test(k)) delete bags.local[k];
globalThis.__newCalls = 0; globalThis.__newUrls = [];
globalThis.__newPages = [
  { rows: [L(50, 'Came in after the check', { h: 0.01 }), L(40, 'Fresh one', { h: 0.2, la: 0.2 })], next: true },
  { rows: [L(43, 'Page four (left before)', { h: 4 })], next: true },
  { rows: [L(44, 'Page five', { h: 6 }), L(45, 'reaches the old point', { h: 11, la: 11 })], next: true },
  { rows: [L(97, 'never read')], next: true }
];
r = await bg.__newDbTickForTest({ force: true });
const m2 = bags.local.newDbMeta;
ok('next read: page 1, then straight to page 3 and on until the old point (3 pages), gap covered', globalThis.__newCalls === 3 && r.reached && !m2.resume && m2.cursor > now - H && bags.local.newDb['43'] && bags.local.newDb['44'] && bags.local.newDb['50'], { calls: globalThis.__newCalls, r: { reached: r.reached, lastPage: r.lastPage }, m2 });
// ---- 1.35.1: "new" / "New today" typed in Telegram reach the database (an older handler sent them to the 2-page reader)
for (const k of Object.keys(bags.local)) if (/wall|backoff|Until|bhwCheck/i.test(k)) delete bags.local[k];
bags.local.newDbMeta = { ...bags.local.newDbMeta, lastRead: Date.now(), resume: null };
for (const body of ['New today', 'new']) {
  sent = [];
  const took = await bg.__radarCommandForTest(body, cfgDb);
  const last = sent[sent.length - 1];
  ok(`"${body}" is answered from the database (not the old 2-page reader)`, took === true && /Database: \d+ threads/.test(last?.text || '') && !sent.some((m) => /Reading BHW's newest threads/.test(m.text)), sent.map((m) => m.text.slice(0, 100)));
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(0);
