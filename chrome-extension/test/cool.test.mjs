// 1.33.2: hold everything until "auto on".
const bags = { local: {}, sync: {} };
const said = [], taps = [];
const store = (b) => ({ get: async (k) => { if (k == null) return { ...b }; const ks = Array.isArray(k) ? k : typeof k === 'string' ? [k] : Object.keys(k); return Object.fromEntries(ks.filter((x) => x in b).map((x) => [x, structuredClone(b[x])])); }, set: async (o) => Object.assign(b, structuredClone(o)), remove: async (k) => { for (const x of [].concat(k)) delete b[x]; } });
globalThis.chrome = { runtime: { onInstalled: { addListener() {} }, onStartup: { addListener() {} }, onMessage: { addListener() {}, removeListener() {} }, getManifest: () => ({ version: '1.33.2' }), getURL: (p) => p, id: 'x', lastError: null, sendMessage: async () => ({}) },
  storage: { local: store(bags.local), sync: store(bags.sync), session: store({}), onChanged: { addListener() {} } },
  alarms: { create() {}, clear: async () => true, get: async () => null, getAll: async () => [], onAlarm: { addListener() {} } },
  tabs: { create: async () => { throw new Error('a tab was opened'); }, onRemoved: { addListener() {} }, onUpdated: { addListener() {}, removeListener() {} }, query: async () => [], remove: async () => {}, get: async () => ({}) },
  scripting: { executeScript: async () => { throw new Error('a page was read'); } }, notifications: { create() {}, onClicked: { addListener() {} }, onButtonClicked: { addListener() {} } },
  action: { setBadgeText() {}, setBadgeBackgroundColor() {}, onClicked: { addListener() {} } }, identity: { getProfileUserInfo: (o, cb) => (cb || o)({ email: '' }) }, offscreen: { createDocument: async () => {}, hasDocument: async () => false } };
globalThis.fetch = async (url, o) => { if (/api\.telegram\.org/.test(url)) { said.push(JSON.parse(o.body).text || ''); return { ok: true, json: async () => ({ ok: true, result: { message_id: 1 } }) }; } throw new Error('fetch ' + url); };
bags.local.config = { telegramChatId: '1', autoMode: true };
bags.local.telegramToken = '1:x';
let fails = 0;
const ok = (n, c, g) => { console.log(`${c ? '  ok' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(g)}`); if (!c) fails++; };
const bg = await import('../src/background.js');
const { readInTab } = await import('../src/browse.js');
const vault = await import('../src/vault.js');
await vault.setSecret('telegram', '123:testtoken');
const C = bg.__coolForTest;
const cfg = { telegramChatId: '1' };
await C.coolStartOnce(cfg);
ok('the hold starts by itself, with no end time', (await C.cooling()) > Date.now() + 300 * 86400000);
ok('auto mode is switched off', bags.local.config.autoMode === false);
ok('Telegram is told: send auto on', said.some((t) => /on hold/i.test(t) && /auto on/.test(t)), said);
await C.coolStartOnce(cfg);
ok('it starts only once (not again on every tick)', said.filter((t) => /Everything is on hold/.test(t)).length === 1);
let threw = ''; try { await readInTab('https://www.blackhatworld.com/', () => ({})); } catch (e) { threw = e.message; }
ok('no BHW page is read', /cool-down/.test(threw), threw);
const dm = await bg.sendDm({ threadId: '1', author: 'a', dm: 'hi' }, cfg);
ok('no PM is sent', dm && dm.ok === false && /cool-down/.test(dm.error), dm);
const pub = await bg.runInThread({ threadId: '1', title: 't', url: 'u' }, 'stage');
ok('no thread is touched', pub && pub.ok === false, pub);
await C.takeCool('cool off', cfg);
ok('"cool off" ends it', !(await C.cooling()));
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(0);
