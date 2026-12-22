// 1.35.0 hidden buyers (harness from newdb.test)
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
const hb = await import('../src/buyers.js');
const L = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/n.${id}/`, title, author: `u${id}`, forum: o.forum || 'Black Hat SEO',
  startedAt: new Date(now - (o.h ?? 0.5) * H).toISOString(), lastActivityAt: new Date(now - (o.h ?? 0.5) * H).toISOString(), replyCount: o.rep ?? 1 });

// ---- pure: who is a hidden buyer
const J = (t, f) => hb.judge({ title: t, forum: f || 'Black Hat SEO', replyCount: 2 });
ok('"Who can rank my casino site?" = buyer, Casino, asking who can do it', J('Who can rank my casino site?')?.niche === 'casino' && /who can/.test(J('Who can rank my casino site?').why));
ok('"Any reliable PBN provider?" = asking for a recommendation, PBN', J('Any reliable PBN provider?')?.niche === 'pbn' && /recommendation/.test(J('Any reliable PBN provider?').why));
ok('"How much does link building cost for a peptide store?" = price, Peptides', J('How much does link building cost for a peptide store?')?.niche === 'peptide' && /price/.test(J('How much does link building cost for a peptide store?').why));
ok('"Looking for someone to manage Google Ads, budget $500" = budget, Ads', /budget/.test(J('Looking for someone to manage Google Ads, budget $500')?.why || '') && J('Looking for someone to manage Google Ads, budget $500').niche === 'ads');
ok('plain discussion is not a buyer ("Is PBN dead in 2027?")', J('Is PBN dead in 2027?') === null);
ok('sellers are never buyers ("Selling casino links, cheap")', J('Selling casino links, cheap') === null && J('I will build PBN links for you') === null);
ok('HAF and Want to Buy are left to their own cards', J('Need casino SEO', 'Hire a Freelancer') === null && J('Need casino SEO', 'Want to Buy') === null);
ok('seller boards and cloaking never', J('Need casino SEO', 'SEO - Packages') === null && J('Who can do cloaking for casino?') === null);
ok('a niche buyer scores above a general one', J('Who can rank my casino site?').score > J('Who can fix my WordPress site?').score);
ok('parse: buyers / buyers today / buyers yesterday / hidden buyers / buyers off', hb.parseAsk('buyers').day === 'today' && hb.parseAsk('buyers yesterday').day === 'yesterday' && hb.parseAsk('hidden buyers today').day === 'today' && hb.parseAsk('buyers off').cmd === 'off' && hb.parseAsk('buyers casino') === null);
ok('3 searches a day x 4 queries: all 8 queries come round in 2 runs', [...hb.queriesFor(0), ...hb.queriesFor(1)].length === 8 && new Set([...hb.queriesFor(0), ...hb.queriesFor(1)]).size === 8);

// ---- the hourly database read feeds hidden buyers
bags.local.config = { ...cfg, configVersion: 39, hiddenBuyers: true };
globalThis.__newCalls = 0;
globalThis.__newPages = [{ rows: [L(1, 'Old fill thread', { h: 2 })], next: true }, { rows: [L(2, 'x', { h: 30 })], next: true }];
await bg.__newDbTickForTest({ force: true });
globalThis.__newPages = [{ rows: [L(10, 'Who can rank my casino site?'), L(11, 'Any reliable PBN provider?', { forum: 'White Hat SEO' }), L(12, 'Is PBN dead in 2027?'), L(13, 'Need casino SEO', { forum: 'Hire a Freelancer' }), L(14, 'Selling casino links, cheap')], next: true },
  { rows: [L(15, 'x', { h: 30 })], next: true }];
bags.local.newDbMeta = { ...bags.local.newDbMeta, cursor: now - 2 * H, nextAt: 0 };
let r = await bg.__newDbTickForTest();
ok('database read: 2 hidden buyers saved (the discussion, the HAF post and the seller are not)', r.hidden === 2 && Object.keys(bags.local.hiddenBuyers || {}).sort().join() === '10,11', { r, hb: Object.keys(bags.local.hiddenBuyers || {}) });
r = await bg.__newDbTickForTest();
ok('1.36.0: next database read waits 15 min', r.skipped === 'not due' && bags.local.newDbMeta.nextAt - Date.now() <= 15 * 60000 + 5000 && bags.local.newDbMeta.nextAt - Date.now() > 14 * 60000, bags.local.newDbMeta.nextAt - Date.now());

// ---- the hourly message
sent = [];
const t1 = Date.UTC(2026, 11, 23, 4, 30);   // 11:30 Bangkok - not a search hour slot start? (9 AM slot window is 9-10:59)
bags.local.hiddenBuyersMeta = { searchSlot: 'done' };
r = await bg.__buyersTickForTest({ now: t1 });
const hm = sent.find((m) => /Hidden buyers/.test(m.text));
ok('hourly message: both buyers, with niche, why and link, says nothing was sent to them', r.hourly === 2 && /Casino/.test(hm.text) && /PBN/.test(hm.text) && (hm.text.match(/<a href=/g) || []).length === 2 && /nothing was sent to them/.test(hm.text), sent.map((m) => m.text));
sent = [];
r = await bg.__buyersTickForTest({ now: t1 + 10 * 60000 });
ok('nothing new = no message (and never twice for the same thread)', !r.hourly && !sent.length, { r, sent });

// ---- 1.36.0: the keyword search is off unless switched on
{
  const { config } = await chrome.storage.local.get('config');
  ok('1.36.0: keyword search is off by default after the update', config.hiddenBuyersSearch === false, config.hiddenBuyersSearch);
  const t9x = Date.UTC(2026, 11, 22, 2, 15);
  globalThis.__searchCalls = 0;
  const rr = await bg.__buyersTickForTest({ now: t9x });
  ok('1.36.0: 9 AM with the search off reads no search page', !rr.search && globalThis.__searchCalls === 0, rr);
  bags.local.config = { ...config, hiddenBuyersSearch: true };
  bags.local.hiddenBuyersMeta = { searchSlot: 'done' };
}
// ---- the search, three times a day
globalThis.__searchCalls = 0;
globalThis.__searchPages = [
  { rows: [{ threadId: '40', url: 'https://www.blackhatworld.com/seo/a.40/', title: 'Who can build casino backlinks?', forum: 'Link Building', at: new Date().toISOString(), replyCount: 0 }], next: true },
  { rows: [{ threadId: '41', url: 'https://www.blackhatworld.com/seo/a.41/', title: 'How much for a peptide store SEO?', forum: 'Black Hat SEO', at: new Date().toISOString(), replyCount: 3 }], next: false },
  { rows: [], next: false }, { rows: [], next: false }
];
const t9 = Date.UTC(2026, 11, 23, 2, 5);   // 9:05 AM Bangkok
bags.local.hiddenBuyersMeta = {};
sent = [];
r = await bg.__buyersTickForTest({ now: t9 });
ok('9 AM: one search run, 4 pages (one per query), 2 new found', r.search && r.search.pages === 4 && r.search.found === 2 && globalThis.__searchCalls === 4, { r, calls: globalThis.__searchCalls });
r = await bg.__buyersTickForTest({ now: t9 + 20 * 60000 });
ok('same slot: no second search', !r.search && globalThis.__searchCalls === 4, r);
ok('search finds go out in the hourly message', sent.some((m) => /Hidden buyers/.test(m.text) && /casino backlinks/.test(m.text)), sent.map((m) => m.text.slice(0, 120)));
ok('no search page was a PM or a post: no thread page opened to type into', !opened.some((u) => /\/(conversations|threads\/.+\/reply|add-reply)/.test(u)), opened);

// ---- 9 PM top 10, and "buyers today"
sent = [];
const t21 = Date.UTC(2026, 11, 23, 14, 2);  // 9:02 PM Bangkok
for (let i = 0; i < 12; i++) bags.local.hiddenBuyers[`9${i}`] = { threadId: `9${i}`, url: `https://www.blackhatworld.com/seo/b.9${i}/`, title: `Who can do casino SEO ${i}?`, forum: 'Black Hat SEO', score: 8, why: 'asking who can do it', niche: 'casino', nicheLabel: 'Casino / gambling', foundAt: t21 - 3600000, sentAt: t21 - 3000000 };
r = await bg.__buyersTickForTest({ now: t21 });
const daily = sent.find((m) => /Hidden buyers today/.test(m.text));
ok('9 PM: top 10 of the day, once', daily && (daily.text.match(/<a href=/g) || []).length === 10 && /top 10/.test(daily.text), sent.map((m) => m.text.slice(0, 200)));
sent = []; await bg.__buyersTickForTest({ now: t21 + 30 * 60000 });
ok('…not again the same evening', !sent.some((m) => /Hidden buyers today/.test(m.text)));
sent = []; await bg.__buyersAskForTest('buyers today', cfg);
ok('"buyers today" answers from the store, no BHW page', /Hidden buyers today/.test(sent[0]?.text || ''), sent);
sent = []; await bg.__buyersAskForTest('buyers off', cfg);
ok('"buyers off" switches it off; pings keep running', bags.local.config.hiddenBuyers === false && /OFF/.test(sent[0].text));
r = await bg.__buyersTickForTest({ now: t21 + 3 * 3600000 });
ok('off = nothing runs', r.skipped === 'off', r);

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
