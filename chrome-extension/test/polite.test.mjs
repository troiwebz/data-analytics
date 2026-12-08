// 1.32.5: one hourly limit + a minimum gap for every BHW page, and the growing wait after a check.
const store = {};
const listeners = new Set();
globalThis.chrome = {
  storage: { local: { get: async (k) => { const ks = typeof k === 'string' ? [k] : Array.isArray(k) ? k : Object.keys(k || {}); return Object.fromEntries(ks.filter((x) => x in store).map((x) => [x, store[x]])); }, set: async (o) => Object.assign(store, o), remove: async () => {} } },
  tabs: { create: async () => { setTimeout(() => listeners.forEach((f) => f(1, { status: 'complete' })), 5); return { id: 1, windowId: 1 }; }, remove: async () => {}, get: async () => ({ status: 'complete' }), onUpdated: { addListener(f) { listeners.add(f); }, removeListener(f) { listeners.delete(f); } }, query: async () => [] },
  scripting: { executeScript: async () => [{ result: { ok: true } }] }
};
const b = await import('../src/browse.js');
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };

ok(b.PAGES_PER_HOUR === 24, 'limit is 24 pages an hour');
ok(b.MIN_GAP_MS >= 40000, 'at least 40 s between pages');

// hour limit: 3 pages allowed, the 4th refused without saying "blocked"
b.__politeForTest({ gap: 0, jitter: 0, cap: 3 });
const now = Date.now();
store.bhwReads = [now - 1000, now - 2000, now - 3000];
let err = '';
try { await b.readInTab('https://www.blackhatworld.com/x', () => ({ ok: true }), { settleMs: 0 }); } catch (e) { err = e.message; }
ok(/hour limit/.test(err), 'over the limit the read is refused: ' + err);
ok(!/blocked/i.test(err), 'the refusal is not a wall (nothing gets paused)');
ok(await b.pagesLeftThisHour() === 0, 'pages left = 0');
store.bhwReads = [now - 3700000];
ok(await b.pagesLeftThisHour() === 3, 'reads older than an hour do not count');

// gap: second read waits
b.__politeForTest({ gap: 600, jitter: 0, cap: 100 });
store.bhwReads = [];
await b.readInTab('https://www.blackhatworld.com/a', () => ({ ok: true }), { settleMs: 0 });
const t0 = Date.now();
await b.readInTab('https://www.blackhatworld.com/b', () => ({ ok: true }), { settleMs: 0 });
ok(Date.now() - t0 >= 550, `second page waited ${Date.now() - t0} ms for the gap`);

process.exit(fails ? 1 : 0);
