// 1.34.0 (owner 22 Dec): "Open filled" / "Post now" from the dashboard no longer exist - public replies are
// removed. Old dashboards that still send these commands get a refusal, and no tab is opened, nothing typed.
// (History: "Open filled" fills the thread, and the tab STAYS OPEN.)
//
// The bug: the dashboard marked the row POSTED the moment it filled, and the
// `mark` handler's cleanup closes any staged tab for that thread - which was
// the tab it had just opened. So the reply appeared and the tab shut about a
// second later. A second closer sat behind it: expireStaged() reaps staged tabs
// after 20 minutes, a tab you opened yourself included.
//
// Now the row goes FILLED, not POSTED, and turns POSTED off the real event -
// the reply appearing on the thread. Neither closer touches a tab you opened.
const bags = { local: { config: { publicOff: false } } };   // an old stored publicOff:false must change nothing
const clone = (v) => (v === undefined ? undefined : structuredClone(v));

let closed = [], created = [], nextTabId = 500;
let onRemoved = () => {}, onUpdated = [];
const msgListeners = [];
globalThis.__msg = (m, sender, respond) => { for (const f of [...msgListeners]) f(m, sender, respond); };

globalThis.chrome = {
  runtime: {
    onInstalled: { addListener: () => {} }, onStartup: { addListener: () => {} },
    // Several listeners at once: the service worker's own, plus the short-lived
    // one runInThread adds to wait for the content script's result.
    onMessage: {
      addListener: (f) => msgListeners.push(f),
      removeListener: (f) => { const i = msgListeners.indexOf(f); if (i >= 0) msgListeners.splice(i, 1); }
    },
    getManifest: () => ({ version: '0.48.0' }), getURL: (p) => 'x/' + p, reload: () => {},
    sendMessage: async () => ({ ok: true }), lastError: null
  },
  action: { onClicked: { addListener: () => {} } },
  tabs: {
    onRemoved: { addListener: (f) => { onRemoved = f; } },
    onUpdated: {
      addListener: (f) => onUpdated.push(f),
      removeListener: (f) => { const i = onUpdated.indexOf(f); if (i >= 0) onUpdated.splice(i, 1); }
    },
    create: async (o) => {
      const t = { id: nextTabId++, url: o.url, active: !!o.active };
      created.push(t);
      setTimeout(() => { for (const f of [...onUpdated]) f(t.id, { status: 'complete' }); }, 2);
      return t;
    },
    get: async (id) => ({ id }),
    remove: async (id) => { closed.push(id); },
    update: async () => {}
  },
  windows: { update: () => {} },
  alarms: { onAlarm: { addListener: () => {} }, clear: async () => {}, create: () => {} },
  notifications: { create: (id, o, cb) => cb && cb(id), clear: () => {},
                   onClicked: { addListener: () => {} }, onButtonClicked: { addListener: () => {} } },
  offscreen: { hasDocument: async () => true, createDocument: async () => {} },
  // The content script "runs": report a staged fill straight back, the way
  // content-post.js does over chrome.runtime.sendMessage.
  scripting: {
    executeScript: async ({ files }) => {
      if (files) setTimeout(() => globalThis.__msg(
        { type: 'haf-post-result', threadId: globalThis.__fillingId, mode: 'stage', result: { ok: true, staged: true } },
        {}, () => {}), 5);
      return [{ result: {} }];
    }
  },
  storage: {
    local: {
      get: async (k) => { if (k == null) return clone(bags.local);
        const ks = Array.isArray(k) ? k : [k];
        return Object.fromEntries(ks.filter((x) => x in bags.local).map((x) => [x, clone(bags.local[x])])); },
      set: async (o) => Object.assign(bags.local, o),
      remove: async (k) => { for (const x of (Array.isArray(k) ? k : [k])) delete bags.local[x]; }
    },
    sync: { get: async () => ({}), set: async () => {}, remove: async () => {} },
    onChanged: { addListener: () => {} }
  }
};
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '' });

const bg = await import('../src/background.js');
const { getLeads, getStaged, getRateState } = await import('../src/store.js');

let fails = 0;
const ok = (n, c, e = '') => { if (c) console.log('  ok  ' + n); else { fails++; console.log('  FAIL ' + n + ' ' + e); } };
const send = (msg) => new Promise((r) => {
  let done = false;
  globalThis.__msg(msg, {}, (v) => { if (!done) { done = true; r(v); } });
});
const leadOf = async (id) => (await getLeads()).find((l) => String(l.threadId) === String(id));

const lead = (id) => ({ threadId: id, title: 'thread ' + id, author: 'buyer' + id,
                        url: `https://www.blackhatworld.com/threads/x.${id}/`, draft: 'Hi there,\n\nA reply.', status: 'SENT' });
bags.local.recentLeads = [lead('a'), lead('b'), lead('c')];

// ---- the dashboard's old public buttons are refused ------------------------------
globalThis.__fillingId = 'a';
const r = await send({ cmd: 'fill-thread', lead: lead('a') });
ok('Open filled is refused', r?.ok === false && /removed/.test(r?.error || ''), JSON.stringify(r));
const p = await send({ cmd: 'post-direct', lead: lead('b'), edited: false });
ok('Post now is refused', p?.ok === false && /removed/.test(p?.error || ''), JSON.stringify(p));
ok('no tab was opened', created.length === 0, JSON.stringify(created));
ok('the rows are untouched', (await leadOf('a')).status === 'SENT' && (await leadOf('b')).status === 'SENT');

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
