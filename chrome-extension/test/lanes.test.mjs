// 1.32.6: your searches and PM sends are never refused by the hourly limit; background reads still are.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const browse = readFileSync(new URL('../src/browse.js', import.meta.url), 'utf8');
const bg = readFileSync(new URL('../src/background.js', import.meta.url), 'utf8');
assert.match(browse, /if \(lane === 'pm'\) \{ lastLoadAt = Date\.now\(\); return; \}/, 'pm lane never waits');
assert.match(browse, /lane !== 'user' && await readsLastHour\(\) >= hourCap/, 'user lane skips the hour limit');
assert.match(bg, /readInTab\(url, pageHtml, \{ lane: 'pm' \}\)/, 'inbox proof uses the pm lane');
assert.equal((bg.match(/lane: 'user'/g) || []).length >= 4, true, 'searches use the user lane');
assert.match(bg, /async function askPagesLeft\(\) \{[\s\S]{0,300}return \{ left: 1000, waitMin: 0 \}/, 'no search cap');
assert.match(bg, /if \(autoQueueBusy\) return \{ skipped: 'busy' \}/, 'one auto run at a time');
assert.match(bg, /\^already sending\/\.test\(r\?\.error[\s\S]{0,120}continue; \}/, 'already sending is not an alert');
console.log('lanes ok');
