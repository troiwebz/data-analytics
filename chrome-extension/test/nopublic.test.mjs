// 1.34.0 (owner 22 Dec): the guard that must never go red.
//  A. Public replies are GONE from the code - not switched off. Nothing can type into a BHW thread.
//  B. A PM only goes to a Hire a Freelancer / Want to Buy thread, to the person who started it,
//     checked on the thread page at the moment of sending. Page not readable = hold + Telegram warning + auto off.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (n, c, g) => { console.log(`${c ? '  ok' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(g)}`); if (!c) fails++; };

// ------------------------------------------------------------------ A. static: the code itself
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(join(ROOT, 'src')).filter((p) => /\.(js|mjs|html)$/.test(p) && !/changes\.js$/.test(p));
files.push(join(ROOT, 'manifest.json'));
const src = Object.fromEntries(files.map((p) => [p.slice(ROOT.length + 1), readFileSync(p, 'utf8')]));
const hits = (re, allow = []) => Object.entries(src).filter(([f, t]) => !allow.includes(f) && re.test(t.replace(/^\s*(\/\/|\*).*$/gm, ''))).map(([f]) => f);

ok('the thread reply script (content-post.js) is deleted', !existsSync(join(ROOT, 'src/content-post.js')));
ok('nothing injects or mentions content-post.js', hits(/content-post/).length === 0, hits(/content-post/));
ok('no "reply result" channel from a thread page is listened for', hits(/haf-post-result|__HAF_DRAFT__/).length === 0, hits(/haf-post-result|__HAF_DRAFT__/));
// The only scripts ever injected into a BHW page that can TYPE are the PM page ones.
const injected = [...src['src/background.js'].matchAll(/files:\s*\[([^\]]*)\]/g)].map((m) => m[1]);
ok('every injected typing script is the PM script (content-dm.js)', injected.every((list) => !/content-lib/.test(list) || /content-dm\.js/.test(list)), injected);
// The editor filler is only used by the PM page script.
ok('the text filler (HAF_FILL) is used only on the PM page', hits(/HAF_FILL\(/, ['src/content-dm.js', 'src/content-lib.js']).length === 0, hits(/HAF_FILL\(/, ['src/content-dm.js', 'src/content-lib.js']));
ok('no Post Public / Edit Post button anywhere', hits(/Post Public|Edit Post|callback_data: `[pe]:/).length === 0, hits(/Post Public|Edit Post|callback_data: `[pe]:/));
ok('no setting can switch public replies back on (publicOff is gone)', hits(/publicOff/).length === 0, hits(/publicOff/));
ok('no setting can switch the HAF/WTB board check off (hafOnly is gone)', hits(/hafOnly/).length === 0, hits(/hafOnly/));
ok('the dashboard has no Post now / Open filled buttons', !/data-act="post"|data-act="fill"/.test(src['src/dashboard/dashboard.js']));
const manifest = JSON.parse(src['manifest.json']);
ok('the manifest injects no content script into thread pages', !(manifest.content_scripts || []).some((c) => (c.js || []).some((j) => !/content-dm|selectors|content-lib/.test(j)) && (c.matches || []).some((m) => /threads/.test(m))), manifest.content_scripts);

// ------------------------------------------------------------------ B. the PM checks (pure)
const { boardVerdict, pmGateVerdict, recipientIsExactly } = await import('../src/intent.js');
ok('HAF board (node 76) passes', boardVerdict({ forumNode: '76' }) === '');
ok('Want to Buy (by name) passes', boardVerdict({ forum: 'Want To Buy' }) === '');
ok('SEO board is refused', /only Hire a Freelancer/.test(boardVerdict({ forum: 'SEO - Packages', forumNode: '43' })));
ok('board unknown is refused (page not opened)', /unknown/.test(boardVerdict({ url: 'https://www.blackhatworld.com/seo/x.1/' })));
ok('a What\'s new / forum thread is refused', !!boardVerdict({ kind: 'thread', forum: 'Hire a Freelancer' }));

const lead = { author: 'BuyerBob', title: 't', url: 'u' };
ok('right board + right person = PM may go', pmGateVerdict(lead, { forumNode: '76', forum: 'Hire a Freelancer', starter: 'BuyerBob' }).ok === true);
ok('same person, different case / @ = still the same person', pmGateVerdict(lead, { forum: 'Want to Buy', starter: '@buyerbob' }).ok === true);
ok('page not opened = HOLD', pmGateVerdict(lead, null).hold === true);
ok('page error / wall = HOLD', pmGateVerdict(lead, { error: 'BHW blocked the page' }).hold === true);
ok('page opened but board not visible = HOLD', pmGateVerdict(lead, { body: 'x', starter: 'BuyerBob' }).hold === true);
ok('page opened but starter not visible = HOLD', pmGateVerdict(lead, { forumNode: '76' }).hold === true);
ok('wrong board = BLOCK', pmGateVerdict(lead, { forum: 'Making Money', forumNode: '12', starter: 'BuyerBob' }).block === true);
ok('wrong person = BLOCK', pmGateVerdict(lead, { forumNode: '76', starter: 'SellerSam' }).block === true);
ok('a name that only CONTAINS the recipient = BLOCK', pmGateVerdict(lead, { forumNode: '76', starter: 'BuyerBob2' }).block === true);
ok('no recipient on the lead = BLOCK', pmGateVerdict({ title: 't' }, { forumNode: '76', starter: 'x' }).block === true);
ok('To box with exactly the buyer passes', recipientIsExactly('BuyerBob, ', 'buyerbob'));
ok('To box with two people fails', !recipientIsExactly('BuyerBob, Other', 'BuyerBob'));
ok('To box with a longer name fails', !recipientIsExactly('BuyerBob2', 'BuyerBob'));
const dmScript = src['src/content-dm.js'];
ok('the PM page script refuses unless the To box is exactly the one buyer', /names\.length !== 1 \|\| names\[0\] !== nameOf\(author\)/.test(dmScript));

// ------------------------------------------------------------------ C. behaviour, in the service worker
const bags = { local: {}, sync: {} };
const said = []; let tabsOpened = 0, scripts = 0;
const store = (b) => ({ get: async (k) => { if (k == null) return { ...b }; const ks = Array.isArray(k) ? k : typeof k === 'string' ? [k] : Object.keys(k); return Object.fromEntries(ks.filter((x) => x in b).map((x) => [x, structuredClone(b[x])])); }, set: async (o) => Object.assign(b, structuredClone(o)), remove: async (k) => { for (const x of [].concat(k)) delete b[x]; } });
globalThis.chrome = { runtime: { onInstalled: { addListener() {} }, onStartup: { addListener() {} }, onMessage: { addListener() {}, removeListener() {} }, getManifest: () => ({ version: '1.34.0' }), getURL: (p) => p, id: 'x', lastError: null, sendMessage: async () => ({}) },
  storage: { local: store(bags.local), sync: store(bags.sync), session: store({}), onChanged: { addListener() {} } },
  alarms: { create() {}, clear: async () => true, get: async () => null, getAll: async () => [], onAlarm: { addListener() {} } },
  tabs: { create: async () => { tabsOpened++; throw new Error('a tab was opened'); }, onRemoved: { addListener() {} }, onUpdated: { addListener() {}, removeListener() {} }, query: async () => [], remove: async () => {}, get: async () => ({}), update: async () => ({}) },
  scripting: { executeScript: async () => { scripts++; throw new Error('a script was injected'); } }, notifications: { create() {}, onClicked: { addListener() {} }, onButtonClicked: { addListener() {} } },
  action: { setBadgeText() {}, setBadgeBackgroundColor() {}, onClicked: { addListener() {} } }, identity: { getProfileUserInfo: (o, cb) => (cb || o)({ email: '' }) }, offscreen: { createDocument: async () => {}, hasDocument: async () => false } };
const page = (node, forum, starter) => `<ul class="p-breadcrumbs"><li><span itemprop="name">Home</span></li><li><span itemprop="name">Forums</span></li><li><span itemprop="name">${forum}</span></li></ul>
  <div data-container-key="node-${node}"></div><div class="p-description"><a href="/members/1" class="username u-concealed">${starter}</a></div>
  <article class="message message--post" data-author="${starter}"><div class="bbWrapper">I need 20 SEO articles, budget $200</div></div></article>`;
let threadHtml = null;
globalThis.fetch = async (url, o) => {
  if (/api\.telegram\.org/.test(url)) { said.push(JSON.parse(o.body).text || ''); return { ok: true, json: async () => ({ ok: true, result: { message_id: 1 } }) }; }
  if (/blackhatworld\.com\/seo\//.test(url)) { if (threadHtml == null) throw new Error('could not open'); return { ok: true, text: async () => threadHtml }; }
  throw new Error('fetch ' + url);
};
bags.local.config = { telegramChatId: '1', autoMode: true, readMode: 'feeds', publicOff: false };   // an old stored "publicOff:false" must change nothing
const bg = await import('../src/background.js');
const vault = await import('../src/vault.js');
await vault.setSecret('telegram', '123:testtoken');
const cfg = { telegramChatId: '1', autoMode: true, readMode: 'feeds', publicOff: false };

const pubTry = await bg.runInThread({ threadId: '1', title: 't', url: 'https://www.blackhatworld.com/seo/t.1/' }, 'full');
ok('runInThread refuses even with an old publicOff:false', pubTry.ok === false && /removed/.test(pubTry.error), pubTry);
const postTry = await bg.postLead({ threadId: '1', title: 't', draft: 'hello' }, cfg, { by: 'tap' });
ok('postLead refuses even from a tap', postTry.ok === false && /removed/.test(postTry.error), postTry);
ok('…and no tab was opened, no script injected', tabsOpened === 0 && scripts === 0, { tabsOpened, scripts });

const L = { threadId: '77', title: 'Need SEO articles', author: 'BuyerBob', url: 'https://www.blackhatworld.com/seo/need-seo.77/', dm: 'hello' };
bags.local.leads = [L];
threadHtml = null;                                    // the page cannot be opened
const held = await bg.sendDm(L, cfg);
ok('page cannot be opened -> PM HELD, not sent', held.ok === false && held.held === true, held);
ok('-> no PM tab opened', tabsOpened === 0, tabsOpened);
ok('-> Telegram warned: not sent, stopped', said.some((t) => /PM NOT sent - stopped here/.test(t) && /BuyerBob/.test(t)), said.slice(-2));
ok('-> auto mode switched off until "auto on"', bags.local.config.autoMode === false, bags.local.config.autoMode);

threadHtml = page('43', 'SEO - Packages', 'BuyerBob');   // opened, but not HAF/WTB
const wrongBoard = await bg.sendDm(L, cfg);
ok('wrong board -> BLOCKED, not sent', wrongBoard.ok === false && /blocked/.test(wrongBoard.error) && !wrongBoard.held, wrongBoard);

threadHtml = page('76', 'Hire a Freelancer', 'SomeoneElse');   // HAF, but the PM is not to the starter
const wrongPerson = await bg.sendDm(L, cfg);
ok('wrong person -> BLOCKED, not sent', wrongPerson.ok === false && /started by SomeoneElse/.test(wrongPerson.error), wrongPerson);
ok('-> Telegram told it was blocked', said.some((t) => /PM blocked/.test(t) && /SomeoneElse/.test(t)));
ok('still no PM tab opened in any of these', tabsOpened === 0, tabsOpened);

threadHtml = page('76', 'Hire a Freelancer', 'BuyerBob');      // right board, right person
const pass = await bg.checkBeforePm(L, cfg);
ok('HAF + the starter = the check passes', pass.ok === true, pass);

// ------------------------------------------------------------------ C. fresh start: old list cleared once
{
  const store = await import('../src/store.js');
  const now = new Date().toISOString();
  delete bags.local.fresh1340;
  bags.local.recentLeads = [
    { threadId: 'w1', title: 'old waiting', status: 'NEW', author: 'BuyerBob', url: L.url, dm: 'hi', autoSendAt: Date.now() + 60000, foundAt: now },
    { threadId: 's1', title: 'already sent', status: 'SENT', pmSent: true, author: 'b', foundAt: now },
    { threadId: 'k1', title: 'skipped', status: 'SKIPPED', author: 'c', foundAt: now }
  ];
  const r = await store.freshStartOnce();
  const after = await store.getLeads();
  const w = after.find((l) => l.threadId === 'w1');
  ok('fresh start clears the one waiting lead', r.cleared === 1, r);
  ok('-> it is EXPIRED, countdown stopped, marked cleared', w.status === 'EXPIRED' && !w.autoSendAt && !!w.clearedAt, w);
  ok('-> sent and skipped leads untouched', after.find((l) => l.threadId === 's1').status === 'SENT' && after.find((l) => l.threadId === 'k1').status === 'SKIPPED');
  const again = await store.freshStartOnce();
  ok('fresh start runs only once', again.already === true && again.cleared === 0, again);
  threadHtml = page('76', 'Hire a Freelancer', 'BuyerBob');     // even a perfect thread page
  const t0 = tabsOpened;
  const s = await bg.sendDm({ ...w, clearedAt: undefined }, cfg);   // an old card's stale copy, without the mark
  ok('a cleared lead is never sent (stored mark wins)', s.ok === false && /cleared/.test(s.error || ''), s);
  ok('-> no PM tab opened', tabsOpened === t0, tabsOpened);
  ok('an old card tap on a cleared lead is refused', /lead\.clearedAt\) return '🧹/.test(src['src/background.js']));
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

