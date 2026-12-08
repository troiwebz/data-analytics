// 1.29.2 pace test (harness from hafhold): HAF sent nothing for days with nothing said on Telegram. Two causes
// fixed here and held down: (1) Cloudflare's "Performing security verification"
// page, which a real browser clears in seconds, was read too early and treated
// as a wall; (2) holds that stop every PM (standby, wrong login, unreadable
// inbox) were only written to the dashboard log.
const bags = { local: {}, sync: {} };
const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const mk = (area) => ({
  get: async (k) => { const bag = bags[area]; if (k == null) return clone(bag); const ks = Array.isArray(k) ? k : [k]; return Object.fromEntries(ks.filter((x) => x in bag).map((x) => [x, clone(bag[x])])); },
  set: async (o) => Object.assign(bags[area], clone(o)), remove: async (k) => { for (const x of (Array.isArray(k) ? k : [k])) delete bags[area][x]; }
});
const upd = []; let tabN = 0; const tabUrl = {}; let probes = 0; let challengeFor = 0; const opened = [];
globalThis.chrome = {
  runtime: { onInstalled: { addListener: () => {} }, onStartup: { addListener: () => {} }, onMessage: { addListener: () => {}, removeListener: () => {} }, getManifest: () => ({ version: '1.19.4' }), getURL: (p) => 'chrome-extension://x/' + p, lastError: null, sendMessage: async () => ({}) },
  action: { onClicked: { addListener: () => {} } },
  tabs: { onRemoved: { addListener: () => {} }, onUpdated: { addListener: (f) => upd.push(f), removeListener: (f) => { const i = upd.indexOf(f); if (i >= 0) upd.splice(i, 1); } },
    create: async ({ url }) => { const id = ++tabN; tabUrl[id] = url; opened.push(url); setTimeout(() => upd.slice().forEach((f) => f(id, { status: 'complete' })), 1); return { id }; }, remove: async () => {} },
  alarms: { onAlarm: { addListener: () => {} }, clear: async () => {}, create: () => {} },
  notifications: { create: (id, o, cb) => cb && cb(id), clear: () => {}, onClicked: { addListener: () => {} }, onButtonClicked: { addListener: () => {} } },
  scripting: { executeScript: async ({ target, func }) => {
    if (!func) return [{ result: null }];                          // content-script files: not exercised here
    if (func.name === 'stillBlocked') return [{ result: { blocked: 'BHW blocked the page: Just a moment...' } }];
    if (func.name === 'isChallengePage') { probes++; const still = probes <= challengeFor; if (!still) {} else setTimeout(() => upd.slice().forEach((f) => f(target.tabId, { status: 'complete' })), 1); return [{ result: still }]; }
    if (func.name === 'pageHtml') return [{ result: { html: globalThis.__tabStillChallenge ? '<html><head><title>Just a moment...</title></head><body>Performing security verification</body></html>' : '<html><div class="structItemContainer"></div></html>', title: 'x' } }];
    const u = tabUrl[target.tabId] || ''; if (/want-to-buy/.test(u)) return [{ result: { rows: globalThis.__wtbRows || [], me: 'bargainbed', loggedIn: true } }];
    return [{ result: { rows: [{ threadId: '1', title: 'x' }], me: 'bargainbed', loggedIn: true } }];
  } },
  offscreen: { hasDocument: async () => true, createDocument: async () => {} },
  storage: { local: mk('local'), sync: mk('sync') }
};
let sent = [];
globalThis.fetch = async (url, opts) => {
  const u = String(url); const b = JSON.parse(opts?.body || '{}');
  if (/api\.telegram\.org/.test(u)) {
    if (/getUpdates/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: true, result: [] }) };
    if (/getMyShortDescription/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: true, result: { short_description: globalThis.__lock || '' } }) };
    if (b.text) sent.push(b.text);
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 7 } }) };
  }
  if (/direct-messages/.test(u)) return globalThis.__inbox ? globalThis.__inbox() : { ok: false, status: 403, text: async () => '<title>Just a moment...</title>' };
  return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }), text: async () => '<html></html>' };
};

const { DEFAULT_CONFIG, CONFIG_VERSION, migrateConfig } = await import('../src/config.js');
const cfgMod = await import('../src/config.js');
const bg = await import('../src/background.js');
let fails = 0;
const ok = (n, c, e) => { if (!c) fails++; console.log(`${c ? '  ok' : 'FAIL'}  ${n}${c || e === undefined ? '' : `  -> ${JSON.stringify(e).slice(0, 300)}`}`); };
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...a) => realSetTimeout(f, Math.min(ms, 5), ...a);

// 1.29.2: much lighter background reading - HAF and WTB only.
ok('1.32.5: HAF quick check every 6 min by default, 10 slow', DEFAULT_CONFIG.hafQuickSeconds === 360 && DEFAULT_CONFIG.hafSlowSeconds === 600);
ok('full check every 15 min, message list hourly', DEFAULT_CONFIG.pollMinutes === 15 && DEFAULT_CONFIG.pmCheckMinutes === 60);
ok('settings version 39', CONFIG_VERSION === 39);
bags.local.config = { ...DEFAULT_CONFIG, enabled: true, hafQuickSeconds: 90, hafSlowSeconds: 300, pollMinutes: 6, pmCheckMinutes: 15, configVersion: 38, sleepEnabled: false, quietStart: '', quietEnd: '' };
await migrateConfig();
let cfg = await cfgMod.getConfig();
ok('old 90 s / 6 min settings move to 3 min / 15 min / hourly once', cfg.hafQuickSeconds >= 180 && cfg.hafSlowSeconds >= 480 && cfg.pollMinutes >= 15 && cfg.pmCheckMinutes >= 60, { q: cfg.hafQuickSeconds, s: cfg.hafSlowSeconds, p: cfg.pollMinutes, m: cfg.pmCheckMinutes });

// HAF not read again within 6 min
bags.local.lastPollAt = Date.now() - 120000;
let r = await bg.hafQuickTick({ wait: false });
ok('HAF read 2 min ago -> not read again yet', r && r.skipped === 'not due', r);

// new today collector no longer reads in the background
opened.length = 0;
r = await bg.radarNewTick();
ok('the What\'s-new collector does not read in the background', r && r.skipped === 'on request only' && opened.length === 0, r);

// runCheck does not open the HAF page again (quick check does)
opened.length = 0; bags.local.pmCheckedAt = Date.now();
r = await bg.runCheck();
ok('the full check does not read HAF a second time', !opened.some((u) => /hire-a-freelancer/.test(u)), opened);

// WTB: own light read
const iso = new Date().toISOString();
globalThis.__wtbRows = [
  { threadId: '9001', url: 'https://www.blackhatworld.com/seo/need-seo-backlinks.9001/', title: 'Need SEO backlinks for my local site', author: 'buyer1', startedAt: iso, lastActivityAt: iso, replyCount: 0 },
  { threadId: '9002', url: 'https://www.blackhatworld.com/seo/wtb-gmail-accounts.9002/', title: 'WTB aged gmail accounts', author: 'buyer2', startedAt: iso, lastActivityAt: iso, replyCount: 0 }
];
opened.length = 0; bags.local.lastPollAt = 0; delete bags.local.wtbNextAt;
r = await bg.wtbTick();
ok('WTB board page 1 is read on its own', opened.some((u) => /want-to-buy\.92/.test(u)) && r && r.ok && r.fresh === 2, { r, opened });
const pool = Object.values(bags.local).find((v) => v && typeof v === 'object' && v['9001']) || {};
ok('WTB rows are marked as Want to Buy buyers', pool['9001'] && /want to buy/i.test(pool['9001'].forum) && pool['9001'].lane === 'buyer', pool['9001']);
ok('1.32.5: next WTB read is 30-40 min away', bags.local.wtbNextAt - Date.now() > 29 * 60000 && bags.local.wtbNextAt - Date.now() < 41 * 60000);
opened.length = 0;
r = await bg.wtbTick();
ok('WTB not read again before it is due', r.skipped === 'not due' && !opened.length, r);
delete bags.local.wtbNextAt; bags.local.lastPollAt = Date.now() - 10000;
r = await bg.wtbTick();
ok('WTB never reads right after a HAF read', r.skipped === 'HAF just read', r);
bags.local.lastPollAt = 0; bags.local.sourcesBackoffUntil = Date.now() + 3600000;
r = await bg.wtbTick();
ok('WTB stays out while BHW\'s check is up', r.skipped === 'wall', r);
delete bags.local.sourcesBackoffUntil;

// 1.32.5: one hourly limit for every BHW page - background readers stand back near it
{
  const browse = await import('../src/browse.js');
  browse.__politeForTest({ cap: 24 });
  bags.local.bhwReads = Array.from({ length: 23 }, (_, i) => Date.now() - (i + 1) * 60000);
  delete bags.local.wtbNextAt; bags.local.lastPollAt = 0; opened.length = 0;
  r = await bg.wtbTick();
  ok('WTB stands back when fewer than 6 pages are left this hour', r.skipped === 'hour limit' && !opened.length, r);
  r = await bg.hafQuickTick({ wait: false });
  ok('HAF stands back when fewer than 2 pages are left this hour', r && r.skipped === 'hour limit' && !opened.length, r);
  bags.local.bhwReads = [];
  browse.__politeForTest();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(0);
