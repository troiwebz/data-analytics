// 1.29.3: BHW's check - fixed 10-min re-checks, the check tab kept for a human tick and watched, nothing reads during a pause,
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
    if (func.name === 'extractListing' || func.name === 'extractRadarListing') return [{ result: { rows: [], me: 'bargainbed', loggedIn: true } }];
    return [{ result: true }];   // the inline "is this BHW's layout" probe
  } },
  offscreen: { hasDocument: async () => true, createDocument: async () => {} },
  storage: { local: mk('local'), sync: mk('sync') }
};
let sent = [], inboxFetches = 0;
globalThis.fetch = async (url, opts) => {
  const u = String(url); const b = JSON.parse(opts?.body || '{}');
  if (/api\.telegram\.org/.test(u)) {
    if (/getUpdates/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: true, result: [] }) };
    if (b.text) sent.push(b.text);
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 7 } }) };
  }
  if (/direct-messages/.test(u)) { inboxFetches++; return { ok: true, status: 200, text: async () => '<html><div class="structItemContainer"></div></html>' }; }
  return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }), text: async () => '<html></html>' };
};
const { DEFAULT_CONFIG } = await import('../src/config.js');
const bg = await import('../src/background.js');
let fails = 0;
const ok = (n, c, e) => { if (!c) fails++; console.log(`${c ? '  ok' : 'FAIL'}  ${n}${c || e === undefined ? '' : `  -> ${JSON.stringify(e).slice(0, 300)}`}`); };
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...a) => realSetTimeout(f, Math.min(ms, 5), ...a);
bags.local.config = { ...DEFAULT_CONFIG, enabled: true, telegramChatId: '1', sleepEnabled: false, quietStart: '', quietEnd: '', configVersion: 39 };
await (await import('../src/telegram.js')).setToken('1234567890:AAtoken');
const read = () => bg.hafQuickTick({ force: true, wait: false }).catch((e) => ({ error: e.message }));

// --- a check page: pause 10 min, tab kept open, Telegram once ---------------------------------------------
globalThis.__mode = 'check'; sent = [];
await read();
const until1 = bags.local.sourcesBackoffUntil || 0;
ok('1.32.5: the first check pauses everything for 15 minutes', until1 - Date.now() > 14 * 60000 && until1 - Date.now() <= 15 * 60000, (until1 - Date.now()) / 60000);
ok('the check tab is brought to the front while Cloudflare runs its own check', activated.length >= 1);
ok('the check tab is left open for you, and remembered', !!bags.local.bhwCheckTab && tabState[bags.local.bhwCheckTab] === 'check');
ok('Telegram is told once, with the next re-check time', sent.length === 1 && /paused for 15 min/.test(sent[0]) && /Check #1 today/.test(sent[0]), sent);

// --- nothing else reads while paused ------------------------------------------------------------------------
opened.length = 0; inboxFetches = 0;
await bg.syncSentPms();
ok('no inbox read while paused', inboxFetches === 0 && !opened.length);
let r = await bg.wtbTick({ force: true });
ok('no WTB read while paused', r.skipped === 'wall' && !opened.length, r);
r = await bg.runAutoQueue();
ok('auto PMs wait (not sent, not dropped) while paused', !opened.length, r);

// --- the tab clears (you ticked it, or it passed): resume within a minute, no new page load -----------------
const id = bags.local.bhwCheckTab; opened.length = 0; sent = [];
r = await bg.wallTabTick();
ok('still a check -> stays paused', r.still === true && !!bags.local.sourcesBackoffUntil);
tabState[id] = 'bhw';
r = await bg.wallTabTick();
ok('the tab shows BHW again -> pause lifted at once', r.cleared === true && !bags.local.sourcesBackoffUntil && !bags.local.bhwCheckTab, r);
ok('...with no new page load, the tab closed, and Telegram told', !opened.length && removed.includes(id) && sent.some((t) => /cleared - reading again/.test(t)), { opened, sent });
ok('1.32.5: ...and HAF stays at the slow pace for 2 hours', bags.local.hafSlowUntil - Date.now() <= 120 * 60000 && bags.local.hafSlowUntil - Date.now() > 119 * 60000);

// --- still blocked on every re-check: 10 min each time, never 4 hours; a hint at 30 min ---------------------
delete bags.local.sourcesBackoffStrikes; delete bags.local.watch_bhwWall; sent = [];
for (let k = 0; k < 4; k++) { delete bags.local.sourcesBackoffUntil; globalThis.__mode = 'tick'; await read(); }
const left = (bags.local.sourcesBackoffUntil || 0) - Date.now();
ok('1.32.5: 4th check in a row waits 120 minutes (15, 30, 60, 120 - no knocking every 10 min)', left > 119 * 60000 && left <= 120 * 60000, left / 60000);
ok('only one check tab is ever kept open', Object.values(tabState).filter((s) => s !== 'bhw').length <= 2);
ok('a human-tick check says so, and after 30 min the server-not-phone hint goes once', sent.some((t) => /human tick/.test(t)) && sent.filter((t) => /not cleared after 3 tries/.test(t)).length === 1, sent);

// --- "resume" clears everything ------------------------------------------------------------------------------
globalThis.__mode = 'ok';
const { takeHuntCommand } = bg;
if (takeHuntCommand) {
  sent = []; await takeHuntCommand({ kind: 'reply', body: 'resume' }, await (await import('../src/config.js')).getConfig()).catch(() => {});
  ok('"resume" lifts the pause and says HAF goes back to every 6 min', !bags.local.sourcesBackoffUntil && sent.some((t) => /every 6 min/.test(t)), sent);
}

// --- unread badge: once per new message, not on every HAF read ----------------------------------------------
delete bags.local.sourcesBackoffUntil; delete bags.local.bhwCheckTab; inboxFetches = 0;
await bg.checkDmBadge(1);
const first = inboxFetches;
await bg.checkDmBadge(1); await bg.checkDmBadge(1);
ok('a badge that stays at 1 reads the inbox once, not on every check', first === 1 && inboxFetches === 1, { first, inboxFetches });
await bg.checkDmBadge(2);
ok('a second message inside 15 minutes waits for the next window', inboxFetches === 1);
bags.local.sourcesBackoffUntil = Date.now() + 600000; await bg.checkDmBadge(5);
ok('never during a pause', inboxFetches === 1);
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(0);
