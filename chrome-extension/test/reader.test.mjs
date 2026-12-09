// 1.32.7: one BHW reader tab. The first page opens the tab; every next page is opened from inside the page already
// there (like a link), never as a fresh tab; readers take turns; a check page becomes the check tab and the next read
// starts a new reader; a reader that is not on BHW is loaded directly.
const local = {}, session = {};
const bag = (o) => ({
  get: async (k) => { const ks = typeof k === 'string' ? [k] : Array.isArray(k) ? k : Object.keys(k || {}); return Object.fromEntries(ks.filter((x) => x in o).map((x) => [x, o[x]])); },
  set: async (v) => Object.assign(o, v),
  remove: async (k) => { for (const x of [].concat(k)) delete o[x]; }
});
const listeners = new Set();
const tabs = new Map();          // id -> { url }
let nextId = 10, created = 0, removed = [], updated = 0, inPage = 0, challengeOn = new Set();
const complete = (id) => setTimeout(() => listeners.forEach((f) => f(id, { status: 'complete' })), 5);
const nav = (id, url) => { tabs.get(id).url = url; complete(id); };
let busy = 0, maxBusy = 0;
globalThis.chrome = {
  storage: { local: bag(local), session: bag(session) },
  tabs: {
    create: async ({ url }) => { const id = nextId++; created++; tabs.set(id, { url }); complete(id); return { id, windowId: 1, url }; },
    get: async (id) => { if (!tabs.has(id)) throw new Error('No tab'); return { id, windowId: 1, url: tabs.get(id).url, status: 'complete' }; },
    update: async (id, p) => { if (p.url) { updated++; nav(id, p.url); } return { id }; },
    remove: async (id) => { removed.push(id); tabs.delete(id); },
    query: async () => [],
    onUpdated: { addListener(f) { listeners.add(f); }, removeListener(f) { listeners.delete(f); } }
  },
  scripting: {
    executeScript: async ({ target, func, args }) => {
      const t = tabs.get(target.tabId); if (!t) throw new Error('No tab');
      if (func.name === 'goFromHere') { inPage++; setTimeout(() => nav(target.tabId, args[0]), 1); return [{ result: new URL(t.url).hostname }]; }
      if (func.name === 'isChallengePage') return [{ result: challengeOn.has(t.url) }];
      if (func.name === 'needsHumanTick') return [{ result: false }];
      busy++; maxBusy = Math.max(maxBusy, busy); await new Promise((r) => setTimeout(r, 20)); busy--;
      return [{ result: challengeOn.has(t.url) ? { blocked: 'BHW blocked the page: Just a moment...' } : { ok: true, url: t.url } }];
    }
  }
};
const b = await import('../src/browse.js');
b.__politeForTest({ gap: 0, jitter: 0, cap: 10000 });
b.__readerForTest(true);
let fails = 0; const ok = (c, m, x) => { console.log(`${c ? 'ok  ' : 'FAIL'}  ${m}${c ? '' : `  -> ${JSON.stringify(x)}`}`); if (!c) fails++; };
const U = (p) => `https://www.blackhatworld.com/${p}`;
const read = (p) => b.readInTab(U(p), function extract() { return {}; }, { settleMs: 0 });

let r = await read('forums/hire-a-freelancer.76/');
ok(created === 1 && r.url === U('forums/hire-a-freelancer.76/'), 'first page opens the one reader tab', { created, r });
r = await read('threads/abc.1/');
ok(created === 1 && inPage === 1 && r.url === U('threads/abc.1/'), 'second page: same tab, opened from inside the page', { created, inPage, r });
r = await read('direct-messages/');
ok(created === 1 && inPage === 2 && !removed.length, 'third page: still one tab, nothing closed', { created, inPage, removed });

// readers asking at the same time take turns in the tab
await Promise.all([read('a.1/'), read('b.2/'), read('c.3/')]);
ok(maxBusy === 1 && created === 1, 'three readers at once take turns, one page at a time', { maxBusy, created });

// the user left the reader tab on a non-BHW page: loaded directly, still the same tab
const rid = session.bhwReaderTab; tabs.get(rid).url = 'chrome://newtab/';
r = await read('whats-new/');
ok(updated === 1 && created === 1 && r.url === U('whats-new/'), 'reader not on BHW -> loaded directly in the same tab', { updated, created });

// a check page: kept as the check tab, never closed, and the next read starts a new reader
challengeOn.add(U('search/x'));
let err = '';
try { await read('search/x'); } catch (e) { err = e.message; }
ok(/Just a moment/.test(err) && local.bhwCheckTab === rid && !removed.includes(rid), 'check page -> that tab kept as the check tab', { err, local, removed });
ok(!session.bhwReaderTab, 'and it is no longer the reader', session);
delete local.bhwCheckTab;
r = await read('forums/x.1/');
ok(created === 2 && r.url === U('forums/x.1/'), 'next read opens a new reader tab', { created });

// the reader tab was closed by hand: a new one, no error
tabs.delete(session.bhwReaderTab);
r = await read('forums/y.2/');
ok(created === 3 && r.url === U('forums/y.2/'), 'reader closed by hand -> a new one', { created });

// old behaviour still there when switched off (tests and fallbacks)
b.__readerForTest(false);
const before = created;
await read('z.9/');
ok(created === before + 1, 'switched off: one tab per page, as before', { created, before });

process.exit(fails ? 1 : 0);
