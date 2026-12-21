// 1.31.3 update notice (harness from wall.test). // 1.29.3: BHW's check - fixed 10-min re-checks, the check tab kept for a human tick and watched, nothing reads during a pause,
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
  runtime: { onInstalled: { addListener: () => {} }, onStartup: { addListener: () => {} }, onMessage: { addListener: () => {}, removeListener: () => {} }, getManifest: () => ({ version: globalThis.__ver }), getURL: (p) => 'chrome-extension://x/' + p, lastError: null, sendMessage: async () => ({}) },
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
    if (func.name === 'extractListing' || func.name === 'extractRadarListing') return [{ result: { rows: [], me: 'bargainbed', loggedIn: true } }];
    return [{ result: true }];   // the inline "is this BHW's layout" probe
  } },
  offscreen: { hasDocument: async () => true, createDocument: async () => {} },
  storage: { local: mk('local'), sync: mk('sync') }
};

globalThis.__ver = '1.31.3';
let sent = [];
globalThis.fetch = async (url, opts) => {
  const u = String(url); const b = JSON.parse(opts?.body || '{}');
  if (/api\.telegram\.org/.test(u)) { if (/getUpdates/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: true, result: [] }) }; if (b.text) sent.push(b.text); return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 7 } }) }; }
  return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }), text: async () => '<html></html>' };
};
const { DEFAULT_CONFIG } = await import('../src/config.js');
const ch = await import('../src/changes.js');
const bg = await import('../src/background.js');
let fails = 0;
const ok = (n, c, e) => { if (!c) fails++; console.log(`${c ? '  ok' : 'FAIL'}  ${n}${c || e === undefined ? '' : `  -> ${JSON.stringify(e).slice(0, 400)}`}`); };
bags.local.config = { ...DEFAULT_CONFIG, enabled: true, telegramChatId: '1', configVersion: 39 };
ok('version order', ch.newer('1.31.3', '1.31.2') && ch.newer('1.31.0', '1.30.9') && !ch.newer('1.29.3', '1.31.0') && !ch.newer('1.31.2', '1.31.2'));
ok('every release has its line', ['1.31.3', '1.31.2', '1.31.1', '1.31.0', '1.30.0'].every((v) => ch.CHANGES[v]));
let r = await bg.announceUpdate();
ok('Telegram not ready yet -> waits, retried by the minute tick', r.skipped === 'telegram not ready' && !sent.length, r);
await (await import('../src/telegram.js')).setToken('1234567890:AAtoken');
bags.local.announcedVersion = '1.31.1';
r = await bg.announceUpdate();
ok('an update 1.31.1 -> 1.31.3 is announced with what changed in 1.31.2 and 1.31.3', r.sent === '1.31.3' && /✅ HAF Watcher updated 1\.31\.1 → 1\.31\.3/.test(sent[0]) && /1\.31\.3: Telegram tells you/.test(sent[0]) && /1\.31\.2: Lists keep every link/.test(sent[0]) && !/1\.31\.1:/.test(sent[0]), sent[0]);
sent = []; r = await bg.announceUpdate();
ok('only once: a Reload of the same version says nothing', r.skipped === 'same' && !sent.length);
delete bags.local.announcedVersion; sent = []; r = await bg.announceUpdate();
ok('first time ever: "updated to 1.31.3" with the latest changes (max 5)', /updated to 1\.31\.3/.test(sent[0]) && (sent[0].match(/^• /gm) || []).length === 5, sent[0]);
bags.local.announcedVersion = '1.32.0'; sent = []; r = await bg.announceUpdate();
ok('going back to an older version is not announced as an update', r.skipped === 'older' && !sent.length);

// 1.32.1: the code words only when their text changed
sent = []; delete bags.local.guideTextHash;
let g1 = await bg.guideOnce();
ok('first time: the code words are sent and pinned once', g1.sent === true && sent.filter((t) => /HAF Watcher - shortcuts/.test(t)).length === 1, sent);
sent = []; for (let i = 0; i < 5; i++) await bg.guideOnce();
ok('every later minute / restart / update with the same text: nothing sent', !sent.some((t) => /HAF Watcher - shortcuts/.test(t)), sent);
bags.local.guideTextHash = 'old-text'; sent = [];
g1 = await bg.guideOnce();
ok('when the text changes: sent once again', g1.sent === true && sent.filter((t) => /HAF Watcher - shortcuts/.test(t)).length === 1);
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(0);
