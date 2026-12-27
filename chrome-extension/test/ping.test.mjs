// 1.36.0 niche pings (harness from buyers.test)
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
const ping = await import('../src/ping.js');
const R = (id, title, o = {}) => ({ threadId: String(id), url: `https://www.blackhatworld.com/seo/t.${id}/`, title, author: o.author || `u${id}`, lastPoster: o.last || o.author || `u${id}`,
  forum: o.forum || 'Black Hat SEO', forumNode: o.node || '28', replyCount: o.rep ?? 0, sticky: !!o.sticky,
  startedAt: new Date(now - (o.startH ?? 0.2) * H).toISOString(), lastActivityAt: new Date(now - (o.lastH ?? 0.1) * H).toISOString() });

// ---- pure
const rows = [
  R(1, 'Need traffic for my casino site'),                                                         // new
  R(2, 'Best way to rank igaming affiliate pages', { rep: 4, startH: 72, last: 'someoneElse' }),     // bumped by another user
  R(3, 'My peptide store gets no sales', { rep: 2, startH: 30, author: 'pepguy', last: 'pepguy' }),  // starter bumped own thread
  R(4, 'Need casino SEO', { node: '76', forum: 'Hire a Freelancer' }),                              // HAF: own system
  R(5, 'Selling casino links cheap'),                                                              // seller title (skipTitle)
  R(6, 'How to fix my WordPress site'),                                                            // no niche word
  R(7, 'Need traffic for my casino site', { author: 'u1' }),                                        // same person, same title, other board
  R(8, 'Sportsbook ads keep getting rejected', { rep: 3, startH: 200, lastH: 20, last: 'x' }),      // bumped 20 h ago: too old
  R(9, 'SARMS shop backlinks?', { sticky: true }),                                                 // sticky
  R(10, 'Casino rules - read first', { forum: 'Marketplace rules' })                                // seller board (skipForum)
];
const SELL = /^(selling|wts)\b/i;
const picked = ping.pickPings(rows, { words: ping.DEFAULT_WORDS, store: {}, skipForum: /marketplace/i, skipTitle: [SELL] });
const ids = picked.map((p) => p.threadId);
ok('new casino thread is pinged', ids.includes('1'));
ok('bumped igaming thread (reply by someone else) is pinged, marked bumped', ids.includes('2') && picked.find((p) => p.threadId === '2').bump);
ok('starter bumping their own peptide thread: no ping', !ids.includes('3'));
ok('HAF thread: no ping (has its own card)', !ids.includes('4'));
ok('seller title, seller board, sticky, no niche word: no ping', !['5', '6', '9', '10'].some((x) => ids.includes(x)), ids);
ok('same title by the same person on another board: one line', !ids.includes('7'));
ok('activity older than 6 h: no ping', !ids.includes('8'));
ok('categories: igaming goes under Casino', picked.every((p) => p.cat.key === 'casino'));
const again = ping.pickPings(rows, { words: ping.DEFAULT_WORDS, store: ping.remember({}, ping.idsOf(picked)), skipForum: /marketplace/i, skipTitle: [SELL] });
ok('already pinged: never again', again.length === 0, again);
const muted = ping.pickPings([R(11, 'Peptide SEO help')], { store: ping.mute({}, '11') });
ok('✗ hidden: never pinged', muted.length === 0);
const leadSkip = ping.pickPings([R(12, 'Casino backlinks wanted', { node: '28' })], { leadIds: new Set(['12']) });
ok('thread that already has a lead card: no ping', leadSkip.length === 0);
const txt = ping.formatPings([...picked, ...ping.pickPings([R(13, 'Peptide store SEO')])], { tz: 'Asia/Bangkok' });
ok('message: categories with counts at the top', /🎰 Casino \(2\) · 🧪 Peptides \(1\)/.test(txt), txt);
ok('message: new / bumped label, links, says nothing was sent', /🆕 new/.test(txt) && /🔄 bumped/.test(txt) && (txt.match(/<a href=/g) || []).length === 3 && /nothing was sent to anyone/.test(txt));
ok('no 1x / 2x counts in the message', !/\d×/.test(txt));
const kb = ping.pingKeyboard(picked);
ok('✗ buttons, one per thread, px:<id>', kb.inline_keyboard.flat().length === picked.length && kb.inline_keyboard.flat().every((b) => /^px:\d+$/.test(b.callback_data)));

// ---- through the background: one message, remembered, ✗ tap
sent = [];
const db = {};
let n = await bg.__nichePingForTest(rows, db, ping.DEFAULT_WORDS, { ...cfg });
ok('one Telegram message for the read, with buttons', n === 2 && sent.length === 1 && sent[0].kb && sent[0].html, { n, sent });
sent = [];
n = await bg.__nichePingForTest(rows, db, ping.DEFAULT_WORDS, { ...cfg });
ok('the next read (A and B share one memory): no second message', n === 0 && sent.length === 0);
const msg = await bg.__pingTapForTest({ threadId: '99' });
ok('✗ tap hides the thread', /Hidden/.test(msg) && bags.local.nichePings.muted['99']);
sent = [];
n = await bg.__nichePingForTest([R(99, 'Casino affiliate needs links')], db, ping.DEFAULT_WORDS, { ...cfg });
ok('a hidden thread does not come back', n === 0 && sent.length === 0);
const db2 = { 55: { threadId: '55', alerted: now - H, at: new Date(now).toISOString() } };
n = await bg.__nichePingForTest([R(55, 'Casino site traffic help')], db2, ping.DEFAULT_WORDS, { ...cfg });
ok('a thread the old ping already sent is not pinged again', n === 0);
ok('nothing in this run opened a PM or reply page', !opened.some((u) => /conversations|reply/.test(u)), opened);

// ---- settings move once: 15 min, more words
const { migrate } = await import('../src/config.js').catch(() => ({}));
const c = (await chrome.storage.local.get('config')).config;
ok('defaults: read every 15 min, betting/sportsbook/sarms added', DEFAULT_CONFIG.newDbEveryMin === 15 && ['betting', 'sportsbook', 'sarms'].every((w) => DEFAULT_CONFIG.newDbWords.includes(w)));


// ---- 1.36.6: 💳 high-risk payment threads (owner 28 Dec: this exact thread was missed - no niche word in the title)
{ const T = 'How does running ads for payment processing company that specializes in prohibited products work?';
  const w = ping.wordHit(T, ping.DEFAULT_WORDS);
  ok('1.36.6: the missed payment-processing thread now hits, as 💳 Payments', !!w && ping.catOf(w).key === 'pay' && /Payments/.test(ping.catOf(w).label), { w, cat: ping.catOf(w) });
  ok('1.36.6: gateway / high risk / merchant account / card processor titles -> 💳', ['Looking for Payment Gateway For 2027', 'High-risk merchant account needed', 'Need a credit card processor for CBD', 'Best high risk processor'].every((t) => ping.catOf(ping.wordHit(t, ping.DEFAULT_WORDS)).key === 'pay'));
  ok('1.36.6: ordinary titles are not 💳', !ping.wordHit('How to get paid on Upwork', ping.PAY_WORDS) && !ping.wordHit('Risky SEO tricks', ping.PAY_WORDS));
  ok('1.36.6: ping payment / ping pay / ping gateway -> the payments group', ['payment', 'pay', 'gateway', 'payments'].every((x) => ping.catKeyOf(x) === 'pay') && ping.catKeyOf('casino') === 'casino' && ping.catKeyOf('seo') === 'seo');
  const { DEFAULT_CONFIG: DC } = await import('../src/config.js');
  ok('1.36.6: settings carry the same words as ping.js', ping.DEFAULT_WORDS.every((x) => DC.newDbWords.includes(x)) && DC.newDbWords.length === ping.DEFAULT_WORDS.length); }

// ---- 1.36.1: SEO buyers + 👀 watch, the "ping" command
ok('SEO buyer phrase -> 🔎 SEO buyers; plain "seo" talk is not', ping.catOf(ping.wordHit('Need SEO services for my clinic', ping.DEFAULT_WORDS)).key === 'seo' && !ping.wordHit('Is SEO dead in 2027?', ping.DEFAULT_WORDS));
ok('cloaker / cloaking / replica -> 👀 Watch (learning)', ['Best cloaker for FB', 'Cloaking for Google ads?', 'Replica watches traffic'].every((t) => ping.catOf(ping.wordHit(t, ping.DEFAULT_WORDS)).key === 'watch'));
const P = (t) => ping.parsePing(t, { dayStart: (d) => now - (d === 0 ? 2 : 26) * H });
ok('parse: ping = fresh, last 1 h', P('ping').fresh && Math.round((now - P('ping').fromMs) / H) === 1);
ok('parse: ping casino = fresh, casino only, last 24 h', P('ping casino').fresh && P('ping casino').cat === 'casino' && Math.round((now - P('ping casino').fromMs) / H) === 24);
ok('parse: ping gambling / igaming -> casino; ping seo; ping cloaking -> watch', P('ping gambling').cat === 'casino' && P('ping seo').cat === 'seo' && P('ping cloaking').cat === 'watch');
ok('parse: ping today / ping yesterday / ping 6h / ping casino today = saved list, no fresh read', !P('ping today').fresh && !P('ping yesterday').fresh && !P('ping 6h').fresh && P('ping casino today').cat === 'casino' && !P('ping casino today').fresh);
ok('parse: "pinging" / "ping-pong" are not commands', P('pinging') === null && P('ping-pong') === null);

// background: log, "ping today" from the log, "ping" with a fresh read
bags.local.nicheLog = {}; bags.local.nichePings = { pinged: {}, muted: {} };
sent = [];
const logRows = [R(201, 'Casino affiliate needs traffic', { lastH: 1.5 }), R(202, 'Looking for SEO agency for dental clinic', { lastH: 0.3 }), R(203, 'Replica sneakers store growth', { lastH: 0.2 }), R(204, 'Peptide brand ads', { lastH: 0.4 })];
await bg.__nichePingForTest(logRows, {}, ping.DEFAULT_WORDS, { ...cfg });
ok('every hit goes into the niche log', ['201', '202', '203', '204'].every((id) => bags.local.nicheLog[id]), Object.keys(bags.local.nicheLog));
const autoMsg = sent[0] ? sent[0].text : '';
ok('auto ping shows 🔎 SEO buyers and 👀 Watch as their own groups', /🔎 SEO buyers \(1\)/.test(autoMsg) && /👀 Watch \(learning\) \(1\)/.test(autoMsg), autoMsg);
sent = []; globalThis.__newCalls = 0;
await bg.__pingCommandForTest('ping casino today', { ...cfg });
ok('"ping casino today": casino only, from the log, no BHW page', sent.length === 1 && /Casino/.test(sent[0].text) && /t\.201/.test(sent[0].text) && !/t\.202/.test(sent[0].text) && globalThis.__newCalls === 0, sent.map((m) => m.text));
ok('…already pinged ones carry ✓', /✓ pinged/.test(sent[0].text));
// fresh read
globalThis.__newPages = [{ rows: [R(301, 'Need casino SEO links fast', { lastH: 0.05 }), R(302, 'Sportsbook site traffic', { rep: 2, startH: 50, lastH: 0.05, last: 'other' })], next: false }];
globalThis.__newCalls = 0;
bags.local.newDbMeta = { ...(bags.local.newDbMeta || {}), lastRead: now - 30 * 60000, cursor: now - 30 * 60000, resume: null };
bags.local.newDb = bags.local.newDb && Object.keys(bags.local.newDb).length ? bags.local.newDb : { 1: { threadId: '1', title: 'x', at: new Date(now).toISOString() } };
sent = [];
await bg.__pingCommandForTest('ping', { ...cfg });
ok('"ping": last read 30 min ago -> fresh read (1 page)', globalThis.__newCalls === 1, globalThis.__newCalls);
ok('"ping": the new casino thread and the bumped sportsbook thread are in the answer', sent.some((m) => /📡 <b>Ping<\/b>/.test(m.text) && /t\.301/.test(m.text) && /t\.302/.test(m.text) && /🔄 bumped/.test(m.text)), sent.map((m) => m.text.slice(0, 300)));
ok('"ping": no separate 🔔 auto message for the same threads', !sent.some((m) => /^🔔/.test(m.text)), sent.map((m) => m.text.slice(0, 60)));
sent = []; globalThis.__newCalls = 0;
await bg.__pingCommandForTest('ping', { ...cfg });
ok('"ping" again within 10 min: no new read, says so', globalThis.__newCalls === 0 && sent.some((m) => /no new read needed/.test(m.text)), sent.map((m) => m.text.slice(-200)));
sent = [];
await bg.__nichePingForTest([R(301, 'Need casino SEO links fast', { lastH: 0.05 })], {}, ping.DEFAULT_WORDS, { ...cfg });
ok('the 15-min auto ping does not resend what "ping" already showed', sent.length === 0);
ok('nothing opened a PM or reply page', !opened.some((u) => /conversations|reply/.test(u)), opened);
const { GUIDE } = bg;
ok('pinned shortcuts list ping, ping casino, ping today', /<b>ping<\/b>/.test(GUIDE) && /ping casino/.test(GUIDE) && /ping today/.test(GUIDE));


// ---- 1.36.3: HAF / Want to Buy never in the new / topic lists
{
  const T = new Date(now - H).toISOString();
  const dbx = { a: { threadId: 'a', title: 'Seo for betting site', forum: 'Hire a Freelancer', at: T, topic: 'casino' },
    b: { threadId: 'b', title: 'Need casino links', forum: 'Want to Buy', at: T, topic: 'casino' },
    c: { threadId: 'c', title: 'What strategies does casino PBN use?', forum: 'Black Hat SEO', at: T, topic: 'casino' } };
  const got = ndb.pick(dbx, { fromMs: now - 24 * H, topic: 'casino' }).map((v) => v.threadId);
  ok('1.36.3: new casino list leaves out Hire a Freelancer and Want to Buy', got.length === 1 && got[0] === 'c', got);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
