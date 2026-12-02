import { getConfig, setConfig, DEFAULT_CONFIG } from '../config.js';
import { ping } from '../sync.js';
import { RATES, DEFAULT_WRITING, LOCKED_PROMPT, MAX_WRITING, ANGLES } from '../claude.js';
import { dmStyleList } from '../templates.js';

const PLAIN = ['boundAccount', 'bhwUsername', 'dmStyle', 'screenRules', 'readMode', 'sleepStart', 'sleepEnd', 'webhookUrl', 'sharedSecret', 'feedUrl', 'telegramChatId', 'sound', 'soundHot', 'brief', 'telegramSend', 'timezone',
              'nightStart', 'nightEnd'];
const NUM = ['pollMinutes', 'jitterSeconds', 'approvalPollMinutes', 'backfillHours', 'notifyScore', 'maxPostsPerDay',
            'minSecondsBetweenPosts', 'maxDmsPerDay', 'minSecondsBetweenDms', 'announceMaxAgeHours',
            'stageScore', 'maxStagedTabs', 'stageTtlMinutes', 'soundVolume',
            'maxThreadReads', 'secondsBetweenThreadReads', 'telegramPollSeconds',
            'nightVetoMinutes', 'nightMinScore', 'nightMaxPosts', 'autoModeMinScore',
            'servicesPeakStartHour', 'servicesPeakEndHour', 'threadMaxAgeHours', 'indexDays', 'sourcesPerPoll', 'secondsBetweenSourceFetches', 'threadReadGapSeconds', 'pmCheckMinutes', 'autoMinBudget', 'autoBackfillHours'];
const BOOL = ['enabled', 'autoPost', 'aiSpecifics', 'telegramEnabled', 'soundEnabled', 'readThreads',
             'telegramApprovals', 'nightMode', 'nightSummary', 'autoMode', 'siteWideEnabled', 'sleepEnabled', 'pushBacklog', 'autoRequireMatch', 'telegramOtherSources', 'dmAlerts'];
const JSONF = ['categories', 'boosts', 'excludes', 'excludeThreadIds', 'excludeAuthors',
              'templates', 'offers', 'dmTemplates', 'compliance', 'specifics',
              'serviceThreads', 'bumpTemplates'];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// The two source lists are plain lines, not JSON: "url | label | bump" and
// "word | bump". Easier to type on the phone-sized box than brackets.
const forumsToText = (list) => (list || []).map((f) =>
  [f.url, f.label || '', f.bumpAlerts ? 'bump' : ''].filter((x, i) => i === 0 || x).join(' | ')
  + (f.enabled === false ? ' | off' : '')).join('\n');
const wordsToText = (list) => (list || []).map((w) =>
  [w.word, w.bumpAlerts ? 'bump' : ''].filter(Boolean).join(' | ') + (w.enabled === false ? ' | off' : '')).join('\n');
function parseLines(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => l.split('|').map((p) => p.trim()));
}
const forumsFromText = (text) => parseLines(text).map((parts) => {
  const flags = parts.slice(1).map((p) => p.toLowerCase());
  const label = parts.slice(1).find((p) => !/^(bump|off|on)$/i.test(p)) || '';
  return { url: parts[0], label, enabled: !flags.includes('off'), bumpAlerts: flags.includes('bump') };
}).filter((f) => /blackhatworld\.com\/forums\/[a-z0-9-]+\.\d+/i.test(f.url));
const wordsFromText = (text) => parseLines(text).map((parts) => {
  const flags = parts.slice(1).map((p) => p.toLowerCase());
  return { word: parts[0], enabled: !flags.includes('off'), bumpAlerts: flags.includes('bump') };
}).filter((w) => w.word);

function fill(cfg) {
  $('autoSkipPhrasesText').value = (cfg.autoSkipPhrases || []).join('\n');
  $('watchForumsText').value = forumsToText(cfg.watchForums);
  $('watchWordsText').value = wordsToText(cfg.watchWords);
  PLAIN.forEach((k) => ($(k).value = cfg[k] ?? ''));
  $('claudeWriting').value = cfg.claudeWriting || '';
  writingState();
  accountState();
  styleHelp();
  NUM.forEach((k) => ($(k).value = cfg[k] ?? 0));
  BOOL.forEach((k) => ($(k).checked = !!cfg[k]));
  JSONF.forEach((k) => ($(k).value = JSON.stringify(cfg[k], null, 2)));
}

function status(msg, bad = false) {
  $('status').textContent = msg;
  $('status').style.color = bad ? '#dc2626' : '#16a34a';
}

async function save() {
  const patch = {};
  PLAIN.forEach((k) => (patch[k] = $(k).value.trim()));
  // The built-in text saved unchanged is the same as empty: keep following the built-in.
  const w = $('claudeWriting').value.trim();
  if (w.length > MAX_WRITING) return status(`Claude prompt is ${w.length} characters; keep it under ${MAX_WRITING}`, true);
  patch.claudeWriting = w === DEFAULT_WRITING.trim() ? '' : w;
  patch.boundAccount = patch.boundAccount.replace(/^@+/, '').trim().slice(0, 40);
  NUM.forEach((k) => (patch[k] = Number($(k).value)));
  BOOL.forEach((k) => (patch[k] = $(k).checked));
  patch.autoSkipPhrases = $('autoSkipPhrasesText').value.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const p of patch.autoSkipPhrases) { try { new RegExp(p, 'i'); } catch (e) { return status(`deal-breaker "${p}": ${e.message}`, true); } }
  patch.watchForums = forumsFromText($('watchForumsText').value);
  patch.watchWords = wordsFromText($('watchWordsText').value);
  for (const k of JSONF) {
    try { patch[k] = JSON.parse($(k).value); }
    catch (e) { return status(`${k}: invalid JSON — ${e.message}`, true); }
  }
  // Fail fast on a bad regex rather than at 3am during a poll.
  try {
    patch.categories.forEach((c) => c.patterns.forEach((p) => new RegExp(p, 'i')));
    patch.boosts.forEach((b) => new RegExp(b.pattern, 'i'));
    patch.excludes.forEach((e) => new RegExp(e, 'i'));
    for (const k of ['mustInclude', 'mustAppearEarly']) (patch.compliance[k] || []).forEach((r) => new RegExp(r.pattern, 'i'));
    for (const k of ['banned', 'warn']) (patch.compliance[k] || []).forEach((p) => new RegExp(p, 'i'));
    (patch.specifics.rules || []).forEach((r) => new RegExp(r.p, 'i'));
    (patch.specifics.geoPatterns || []).forEach((g) => new RegExp(g.p, 'i'));
  } catch (e) { return status(`bad regex: ${e.message}`, true); }


  await setConfig(patch);
  await chrome.runtime.sendMessage({ cmd: 'reschedule' });
  status('Saved.');
}

$('save').addEventListener('click', save);

// ---- account + Claude prompt ----------------------------------------------
$('lockedPrompt').textContent = LOCKED_PROMPT;
let writingState = function () {
  const v = $('claudeWriting').value.trim();
  $('writingState').textContent = !v ? 'Using the built-in prompt.'
    : v === DEFAULT_WRITING.trim() ? 'Same as the built-in (saved as empty).'
    : `Your own prompt, ${v.length} characters${/\{\{\s*account\s*\}\}/i.test(v) ? ', uses {{account}}' : ''}.`;
}
$('claudeWriting').addEventListener('input', writingState);
$('loadSkeleton').addEventListener('click', () => {
  const cur = $('claudeWriting').value.trim();
  if (cur && cur !== DEFAULT_WRITING.trim() && !confirm('Replace what is in the box with the built-in skeleton?')) return;
  $('claudeWriting').value = DEFAULT_WRITING;
  writingState();
});
$('resetWriting').addEventListener('click', () => {
  if ($('claudeWriting').value.trim() && !confirm('Empty the box and go back to the built-in prompt? (takes effect when you Save)')) return;
  $('claudeWriting').value = '';
  writingState();
});
async function accountState() {
  const el = $('acctState');
  const bound = $('boundAccount').value.trim();
  const own = await chrome.runtime.sendMessage({ cmd: 'owner-status' }).catch(() => null);
  const me = own?.bhwMe || '';
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const parts = [];
  parts.push(me ? `Chrome is signed in to BHW as <b>${esc(me)}</b>.` : 'Not known yet who Chrome is signed in to BHW as (it is read on the next check).');
  if (!bound) parts.push('Not tied: this copy works for whoever Chrome is signed in as. Tie it before running a second account on another PC.');
  else if (me && !same(me, bound)) parts.push(`<span style="color:#dc2626"><b>Does not match "${esc(bound)}"</b> - nothing is sent or posted until it does.</span>`);
  else if (me) parts.push('<span style="color:#16a34a">✓ matches.</span>');
  if (own?.wrongAccount) parts.push(`<span style="color:#dc2626">This Telegram bot belongs to account <b>${esc(own.owner?.acct || '')}</b>. Give this account its own bot.</span>`);
  if (own?.accountElsewhere) parts.push(`<span style="color:#b45309">This account already runs on another machine; this copy stands by.</span>`);
  el.innerHTML = parts.join(' ');
}
$('boundAccount').addEventListener('input', accountState);

// ---- angles + "Check the output" -------------------------------------------
const angleOf = (text) => ANGLES.find((a) => a.text.trim() === String(text || '').trim());
const STYLES = dmStyleList();
const styleLabel = (id) => (STYLES.find((x) => x.id === (id || '')) || STYLES[0]).label;
$('dmStyle').innerHTML = STYLES.map((x) => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('');
const styleHelp = () => { $('dmStyleHelp').textContent = (STYLES.find((x) => x.id === $('dmStyle').value) || STYLES[0]).summary; };
$('dmStyle').addEventListener('change', styleHelp);
function useText(text, label, format) {
  const cur = $('claudeWriting').value.trim();
  if (cur && cur !== text.trim() && cur !== DEFAULT_WRITING.trim() && !angleOf(cur)
      && !confirm(`Replace your own prompt in the box with "${label}"?`)) return;
  $('claudeWriting').value = text;
  if (format != null) { $('dmStyle').value = format; styleHelp(); }
  writingState();
  status(`"${label}"${format != null ? ` with the ${styleLabel(format)} format` : ''} is set - press Save to use it for this account.`);
}
$('angleBtns').innerHTML = ANGLES.map((a) =>
  `<button class="sec" data-angle="${a.id}" style="flex:0 0 auto" title="${esc(a.summary)}">${esc(a.label)}</button>`).join('');
$('angleHelp').innerHTML = ANGLES.map((a) => `<b>${esc(a.label)}</b> (${esc(styleLabel(a.format))} format): ${esc(a.summary)}`).join('<br>');
$('angleBtns').addEventListener('click', (e) => {
  const a = ANGLES.find((x) => x.id === e.target?.dataset?.angle);
  if (a) useText(a.text, a.label, a.format);
});
const writingStateBase = writingState;
writingState = function () {
  writingStateBase();
  const a = angleOf($('claudeWriting').value);
  if (a) $('writingState').textContent = `Angle: ${a.label} (built-in rules + this angle).`;
};

(async () => {
  const r = await chrome.runtime.sendMessage({ cmd: 'prompt-threads' }).catch(() => null);
  const list = r?.list || [];
  $('previewThread').innerHTML = list.length
    ? list.map((t) => `<option value="${esc(t.threadId)}">${esc(String(t.title || '').slice(0, 90))} - ${esc(t.author || '')}</option>`).join('')
    : '<option value="">No Hire a Freelancer threads yet - wait for the first check</option>';
})();

function card(r, useLabel) {
  if (r.error) return `<div style="border:1px solid #fecaca;background:#fff;border-radius:8px;padding:10px"><b>${esc(r.label)}</b><div style="color:#dc2626;margin-top:6px">${esc(r.error)}</div></div>`;
  const clean = !r.problems.length;
  const verdict = r.pm === 'yes' ? `<span style="color:#16a34a">PM: yes</span>` : `<span style="color:#dc2626">PM: ${esc(r.pm || 'no verdict')}</span>`;
  return `<div style="border:1px solid ${clean ? '#bbf7d0' : '#fde68a'};background:#fff;border-radius:8px;padding:10px;min-width:0">
    <div style="display:flex;gap:6px;align-items:baseline;flex-wrap:wrap"><b>${esc(r.label)}</b> <span class="hint">· ${esc(styleLabel(r.dmStyle))} format</span>
      <span class="hint">${verdict} · ${esc(r.why || '')}</span></div>
    <div style="margin:6px 0;font-size:12px;color:${clean ? '#16a34a' : '#b45309'}">${clean ? '✓ every rule kept' : '⚠ ' + r.problems.map(esc).join('; ')}</div>
    <ol style="margin:0 0 6px 18px;padding:0;font-size:13px">${(r.tips || []).map((t) => `<li>${esc(t)} <span class="hint">(${t.length})</span></li>`).join('')}</ol>
    <details><summary class="hint" style="cursor:pointer">The full PM it would send</summary>
      <pre style="white-space:pre-wrap;font-size:12px;background:#f8fafc;border-radius:6px;padding:8px;margin:6px 0 0">${esc(r.dm || '')}</pre></details>
    ${r.question ? `<div class="hint" style="margin-top:6px">Ask after they reply: ${esc(r.question)}</div>` : ''}
    ${useLabel ? `<button class="sec" data-use="${esc(r.id)}" style="margin-top:8px">Use this one</button>` : ''}
  </div>`;
}
async function comparePrompts(variants, withUse) {
  const threadId = $('previewThread').value;
  if (!threadId) return;
  $('previewOut').innerHTML = '';
  $('previewState').textContent = `Asking Claude ${variants.length} time(s) - reading the thread first if needed, 20-60 seconds…`;
  for (const b of ['previewAngles', 'previewBox']) $(b).disabled = true;
  try {
    const r = await chrome.runtime.sendMessage({ cmd: 'prompt-preview', threadId, variants });
    if (!r || r.error) { $('previewState').textContent = `Could not preview: ${r?.error || 'no answer'}`; return; }
    $('previewState').innerHTML = `On <a href="${esc(r.thread.url)}" target="_blank">${esc(r.thread.title)}</a>`
      + (r.thread.read ? '' : ' <b>(post could not be read - title only)</b>');
    $('previewOut').innerHTML = r.results.map((x) => card(x, withUse)).join('');
  } finally { for (const b of ['previewAngles', 'previewBox']) $(b).disabled = false; }
}
$('previewAngles').addEventListener('click', () =>
  comparePrompts(ANGLES.map((a) => ({ id: a.id, label: a.label, text: a.text, dmStyle: a.format })), true));
$('previewBox').addEventListener('click', () => {
  const t = $('claudeWriting').value.trim();
  comparePrompts([{ id: 'box', label: t ? (angleOf(t)?.label || 'Your prompt') : 'Built-in prompt', text: t, dmStyle: $('dmStyle').value }], false);
});
$('previewOut').addEventListener('click', (e) => {
  const a = ANGLES.find((x) => x.id === e.target?.dataset?.use);
  if (a) useText(a.text, a.label, a.format);
});

$('test').addEventListener('click', async () => {
  status('testing…');
  try {
    const cfg = await getConfig();
    const url = $('webhookUrl').value.trim();
    if (!url) return status('No Apps Script URL set, so there is nothing to test. That is fine: leads stay on this Mac and Claude is called from here.');
    const r = await ping({ ...cfg, webhookUrl: url, sharedSecret: $('sharedSecret').value.trim() });
    status(`Connected. Sheet: ${r.sheet || 'ok'}`);
  } catch (e) { status(e.message, true); }
});

$('poll').addEventListener('click', async () => {
  status('polling…');
  const r = await chrome.runtime.sendMessage({ cmd: 'poll-now' });
  if (r?.error) status(r.error, true);
  else if (r?.skipped) status('Watcher is disabled — tick "Watcher enabled" at the top and Save first.', true);
  else if (r?.seeded != null) status(`First run: ${r.seeded} threads seen, ${r.backfilled} from the last 48h recorded. Watching starts now.`);
  else status(`${r?.new ?? 0} new thread(s), ${r?.matched ?? 0} drafted. Open the dashboard to see them.`);
});

$('reset').addEventListener('click', async () => {
  if (!confirm('Reset all settings to defaults?\n\nYour Claude key is kept.')) return;
  const cfg = await getConfig();
  fill({ ...DEFAULT_CONFIG, webhookUrl: cfg.webhookUrl, sharedSecret: cfg.sharedSecret });
  status('Defaults loaded — press Save to apply. Your Claude key was not touched.');
});

$('bulkTrackBtn').addEventListener('click', async () => {
  const text = $('bulkTrack').value.trim();
  const bs = $('bulkTrackStatus');
  if (!text) { bs.style.color = '#dc2626'; bs.textContent = 'Paste at least one BHW thread link first.'; return; }
  bs.style.color = ''; bs.textContent = 'Reading each thread…';
  $('bulkTrackBtn').disabled = true;
  try {
    const r = await chrome.runtime.sendMessage({ cmd: 'batch-track-services', text });
    if (r?.error) { bs.style.color = '#dc2626'; bs.textContent = r.error; return; }
    const parts = [];
    if (r.added.length) parts.push(`${r.added.length} added`);
    if (r.already.length) parts.push(`${r.already.length} already tracked`);
    if (r.noTitle.length) parts.push(`${r.noTitle.length} could not be titled, added anyway`);
    bs.style.color = '';
    bs.textContent = parts.length ? parts.join(', ') + '.' : 'No BHW thread links found in that text.';
    if (r.added.length) {
      $('bulkTrack').value = '';
      $('serviceThreads').value = JSON.stringify((await getConfig()).serviceThreads, null, 2);
    }
  } finally {
    $('bulkTrackBtn').disabled = false;
  }
});

// ---- Anthropic key: entered here, kept on this machine, used by the worker
function showAi(r, err) {
  const el = $('aiStatus');
  if (err) { el.innerHTML = esc(err); el.style.color = '#dc2626'; return; }
  el.style.color = '#334155';
  if (!r?.configured) {
    el.style.color = '#b45309';
    el.innerHTML = '<b>No key stored.</b> Replies are being written from the built-in rules, not by Claude. ' +
                   'Paste a key above and press Save key.';
    return;
  }
  if (r.budget != null) $('aiBudget').value = r.budget;
  const money = (n) => '$' + Number(n || 0).toFixed(4);
  el.innerHTML =
    `<span style="color:#16a34a">✓ Key stored</span> (<b>${esc(r.hint)}</b>)` +
    (r.savedAt ? ` <span class="hint">saved ${new Date(r.savedAt).toLocaleDateString()}</span>` : '') + '<br>' +
    '<span class="hint">Held on its own, away from the settings. A reset, a reload, an update or reinstalling ' +
    'the folder will not remove it' + (r.mirrored ? ', and it is backed up to your Chrome profile' : '') +
    '. Only the Remove button deletes it.</span>' +
    (r.restored ? '<br><span style="color:#16a34a">Restored from your Chrome profile just now.</span>' : '') + '<br>' +
    `Model <b>${esc(r.model)}</b> · ` +
    (r.enabled ? '<span style="color:#16a34a">active</span>' : '<span style="color:#dc2626">switched off</span>') + '<br>' +
    `Today: <b>${r.leadsToday || 0}</b> leads in ${r.callsToday || 0} call(s) · spent <b>${money(r.spentToday)}</b>` +
    (r.perLead ? ` (${money(r.perLead)} per lead)` : '') + '<br>' +
    (r.budget > 0
      ? `Limit <b>$${Number(r.budget).toFixed(2)}/day</b> · <b>${money(r.remaining)}</b> left` +
        (r.overBudget ? ' · <span style="color:#dc2626">limit reached, using built-in rules until tomorrow</span>' : '')
      : 'No daily limit set.') + '<br>' +
    `All time: <b>$${Number(r.spentTotal || 0).toFixed(2)}</b> over ${r.leadsTotal || 0} lead(s)` +
    (r.since ? ` since ${new Date(r.since).toLocaleDateString()}` : '') +
    (r.credits > 0
      ? `<br>Topped up <b>$${Number(r.credits).toFixed(2)}</b>, so roughly <b>$${Number(r.balance).toFixed(2)}</b> left. ` +
        '<span class="hint">Our own count, not Anthropic\'s: there is no API that reports your real balance. ' +
        'Check console.anthropic.com for the true figure.</span>'
      : '<br><span class="hint">Enter what you topped up below and this becomes a balance countdown.</span>');
}


/** The worker owns the key; the page only ever asks it for status. */
const ai = (cmd, extra = {}) => chrome.runtime.sendMessage({ cmd, ...extra });

for (const [id, r] of Object.entries(RATES)) {
  $('aiModel').insertAdjacentHTML('beforeend', `<option value="${id}">${r.label} · $${r.in}/$${r.out} per Mtok</option>`);
}

async function refreshAi() {
  const r = await ai('ai-status');
  if (r?.model) $('aiModel').value = r.model;
  showAi(r, r?.error);
}

$('saveKey').addEventListener('click', async () => {
  const key = $('aiKey').value.trim();
  if (!key) return showAi(null, 'Paste the key first.');
  $('saveKey').textContent = 'Checking…';
  const r = await ai('ai-save-key', { key });
  if (r?.error) showAi(null, r.error);
  else { $('aiKey').value = ''; showAi(r); }   // cleared from the box once stored
  $('saveKey').textContent = 'Save key';
});

$('aiModel').addEventListener('change', async () => {
  const r = await ai('ai-model', { model: $('aiModel').value });
  showAi(r, r?.error);
});

$('saveBudget').addEventListener('click', async () => {
  const r = await ai('ai-budget', { budget: Number($('aiBudget').value) });
  showAi(r, r?.error);
});

$('copyKey').addEventListener('click', async () => {
  const { key } = await ai('ai-reveal');
  if (!key) return showAi(null, 'Nothing stored to copy.');
  await navigator.clipboard.writeText(key);
  status('Key copied. Paste it somewhere safe, such as your password manager.');
});

$('addCredits').addEventListener('click', async () => {
  const r = await ai('ai-credits', { amount: Number($('aiCredits').value) });
  if (r?.error) return showAi(null, r.error);
  $('aiCredits').value = '';
  showAi(r);
  status(`Recorded. Counting down from $${Number(r.credits).toFixed(2)}.`);
});

$('resetSpend').addEventListener('click', async () => {
  if (!confirm('Start the spend count again from zero?\n\nThis only resets what this extension counts. It does not change anything at Anthropic, and your key is untouched.')) return;
  showAi(await ai('ai-reset-spend'));
});

$('clearKey').addEventListener('click', async () => {
  if (!confirm('Remove the stored Anthropic key?\n\nThis is the only thing that deletes it. Replies fall back to the built-in rules, and you would need the key again from console.anthropic.com or your password manager.')) return;
  showAi(await ai('ai-clear-key'));
});

$('testAi').addEventListener('click', async () => {
  const out = $('aiTest');
  $('testAi').disabled = true; $('testAi').textContent = 'Asking Claude…';
  const r = await ai('ai-test');
  if (r?.ok) {
    out.innerHTML = '<div style="border:1px solid #bbf7d0;background:#f0fdf4;border-radius:8px;padding:10px 12px">' +
      `<b style="color:#16a34a">Claude answered in ${(r.ms / 1000).toFixed(1)}s</b> ` +
      `<span class="hint">${esc(r.model)} · this call cost $${Number(r.cost).toFixed(5)}</span>` +
      '<div class="hint" style="margin:8px 0 4px">Sample thread: <i>"Need local citation building for a Dubai clinic, also ranking in the UK"</i></div>' +
      '<ul style="margin:4px 0 0 18px;padding:0;line-height:1.6">' +
        (Array.isArray(r.bullets) ? r.bullets : Array.isArray(r.bullets?.tips) ? r.bullets.tips : []).map((b) => `<li>${esc(b)}</li>`).join('') + '</ul>' +   // 1.29.1: bullets can be { tips, pm, why }
      '<div class="hint" style="margin-top:8px">These are the lines Claude puts in the middle of your reply and PM. ' +
      'If they name Dubai, the UK, NAP or GMB, they were written for this thread, not picked from a template.</div></div>';
  } else {
    out.innerHTML = '<div style="border:1px solid #fecaca;background:#fef2f2;border-radius:8px;padding:10px 12px;color:#b91c1c">' +
      esc(r?.error || r?.note || 'Claude did not answer.') + '</div>';
  }
  $('testAi').disabled = false; $('testAi').textContent = 'Test Claude now';
  refreshAi();
});

// ---- Telegram: token in the vault, chat id in settings, both used from here
function showTg(r, err) {
  const el = $('tgStatus');
  if (err) { el.innerHTML = esc(err); el.style.color = '#dc2626'; return; }
  el.style.color = '#334155';
  if (!r?.stored) {
    el.style.color = '#b45309';
    // Two different situations, and telling everyone to send /newbot puts the
    // person who already HAS a bot into a second one - so their "hi" goes to
    // one bot while the token belongs to another, and nothing ever connects.
    el.innerHTML = '<b>No bot token saved.</b> New threads will not reach your phone.<br>'
      + '<b>Already made a bot?</b> Message <b>@BotFather</b>, send <b>/mybots</b>, pick it, '
      + 'tap <b>API Token</b>, and paste that above. Do not send /newbot — that makes a second bot, '
      + 'and your messages would go to the wrong one.<br>'
      + '<b>No bot yet?</b> Message <b>@BotFather</b>, send <b>/newbot</b>, and paste the token it gives you.';
    return;
  }
  // A missing chat id is exactly as fatal as a missing token - nothing can be
  // sent without it - so it is said just as loudly. Buried in grey as "no chat
  // id yet" it read like a detail, and every send failed with nothing on
  // screen to explain it.
  // Name the bot. The extension is called HAF Watcher; the bot is whatever you
  // called it in @BotFather, and you cannot search Telegram for a name you do
  // not know.
  const who = r.bot
    ? `<span style="color:#16a34a">✓ Token stored</span> for <b>@${esc(r.bot)}</b> — that is the bot to `
      + `search for in Telegram. <a href="https://t.me/${esc(r.bot)}" target="_blank" rel="noopener">Open it</a>.`
    : `<span style="color:#16a34a">✓ Token stored</span> (<b>${esc(r.hint)}</b>)`;
  if (!r.chatId) {
    el.style.color = '#b45309';
    el.innerHTML = who + '<br><b>No chat id saved, so nothing can be sent.</b> '
      + `Open ${r.bot ? `<b>@${esc(r.bot)}</b>` : 'your bot'} in Telegram, send it any message, `
      + 'then press <b>Find it for me</b> above.';
    return;
  }
  el.innerHTML = who + ` · chat id <b>${esc(r.chatId)}</b><br>` +
    (r.enabled ? 'New threads are sent here automatically as they are found.'
               : '<span style="color:#b45309">Sending is switched off - tick the box above and Save.</span>');
}

async function refreshTg() { const r = await ai('tg-status'); showTg(r, r?.error); }

$('saveTg').addEventListener('click', async () => {
  const token = $('tgToken').value.trim();
  if (!token) return showTg(null, 'Paste the token first.');
  const r = await ai('tg-save-token', { token });
  if (r?.error) return showTg(null, r.error);
  $('tgToken').value = '';                 // cleared from the box once stored
  showTg(r);
});

$('clearTg').addEventListener('click', async () => {
  if (!confirm('Remove the stored Telegram bot token? Your Claude key is not affected.')) return;
  showTg(await ai('tg-clear-token'));
});

$('sampleTg').addEventListener('click', async () => {
  const b = $('sampleTg');
  b.disabled = true; b.textContent = 'Building and sending…';
  const r = await ai('tg-sample');
  if (r?.error) {
    showTg(null, `Sent the ${(r.sent || []).join(' and ') || 'nothing'}. Telegram refused the rest: ${r.error}`);
  } else {
    status(`Sent the ${(r.sent || []).join(' and ')} to Telegram` +
      (r.usedClaude ? ', with lines written by Claude for that thread.' : '. Claude did not run, so the built-in rules wrote it.'));
    refreshTg();
  }
  b.disabled = false; b.textContent = 'Send a sample lead';
});

$('findChat').addEventListener('click', async () => {
  const b = $('findChat');
  b.disabled = true; b.textContent = 'Looking…';
  const r = await ai('tg-findchat');
  if (r?.error) showTg(null, r.error);
  else {
    $('telegramChatId').value = r.chatId;
    // Save it here rather than filling the box and waiting for a second click.
    // A found value is not a typed one, and leaving it unsaved put the page in
    // a state where the box showed an id and the line under it still read "no
    // chat id saved" - both true, and impossible to make sense of.
    await setConfig({ telegramChatId: r.chatId });
    await chrome.runtime.sendMessage({ cmd: 'reschedule' });
    const who = (r.chats || []).find((c) => c.id === r.chatId);
    status(`Found and saved chat ${r.chatId}${who?.name ? ` (${who.name})` : ''}. `
         + 'Now press "Send a test message" — your phone should buzz.');
    await refreshTg();
    await showBackup();
  }
  b.disabled = false; b.textContent = 'Find it for me';
});

// ---- moving to another machine -------------------------------------------
async function showBackup() {
  const r = await ai('backup-status');
  const el = $('backupState');
  if (!el) return;
  el.innerHTML = r?.at
    ? `<span style="color:#16a34a">✓ ${r.keys} setting(s) mirrored to Chrome sync</span>, last on `
      + `<b>${new Date(r.at).toLocaleString()}</b>.`
    : '<span style="color:#b45309">Nothing mirrored yet.</span> Press Save anywhere on this page, or '
      + '"Back up now", and a new machine signed into this Chrome will come up already set up.';
}

$('backupNow').addEventListener('click', async () => {
  const b = $('backupNow');
  b.disabled = true; b.textContent = 'Backing up…';
  const r = await ai('backup-now');
  if (r?.error) status(`Could not mirror to sync: ${r.error}`, true);
  else status(`Mirrored ${r.saved} setting(s) to Chrome sync.`
    + (r.tooBig?.length ? ` ${r.tooBig.join(', ')} were too large for sync — use the file for those.` : ''));
  await showBackup();
  b.disabled = false; b.textContent = 'Back up now';
});

$('exportCfg').addEventListener('click', async () => {
  const withSecrets = $('exportSecrets').checked;
  if (withSecrets && !confirm('The file will contain your live Claude key and bot token.\n\n'
      + 'Anyone who opens it can spend your Claude credit and post as your bot. Continue?')) return;
  const data = await ai('backup-export', { secrets: withSecrets });
  if (data?.error) return status(data.error, true);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `haf-watcher-settings-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  status(`Saved a settings file${withSecrets ? ' including your keys — keep it somewhere private.' : '.'}`);
});

$('importCfg').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  e.target.value = '';                                  // so the same file can be picked twice
  let data;
  try { data = JSON.parse(await file.text()); }
  catch { return status('That file is not readable JSON.', true); }
  if (!confirm('Restore settings from this file?\n\nEverything on this page is replaced by what is in it.')) return;
  const r = await ai('backup-import', { data });
  if (r?.error) return status(r.error, true);
  status(`Restored ${r.settings} setting(s)${r.secrets?.length ? ` and the ${r.secrets.join(' and ')} key(s)` : ''}.`);
  fill(await getConfig());
  refreshTg(); showBackup();
});

// --- automatic setup via Chrome Sync ----------------------------------------

async function showSync() {
  const el = $('syncState');
  if (!el) return;
  const r = await ai('sync-status');
  if (!r || r.error) { el.innerHTML = `<b style="color:#dc2626">✗ ${esc(r?.error || 'could not check')}</b>`; return; }
  const idLine = `Extension id: <code>${esc(r.extensionId || '?')}</code> — the same on every machine `
    + 'this version is unpacked on. If a machine ever shows a different id here, that install did not get '
    + 'this version\'s fixed identity and Sync cannot match it up.';
  if (!r.available) {
    el.innerHTML = `<b style="color:#b45309">⚠ Chrome Sync is off in this profile.</b> `
      + `Turn it on (chrome://settings/syncSetup) and sign in, or use the file below instead.<br>${idLine}`;
    return;
  }
  el.innerHTML = (r.hasSecrets
    ? `<b style="color:#16a34a">✓ Your keys are in Chrome Sync</b> — saved `
      + `${r.savedAt ? new Date(r.savedAt).toLocaleString() : 'previously'}. Any machine signed in to this `
      + 'same Google account, with this version installed, already has them.'
    : `<b>No keys in Chrome Sync yet.</b> Save your Claude key and bot token below, on this machine, and `
      + 'they will appear here — and on every other machine signed in to this account.')
    + `<br>${idLine}`;
}

$('syncCheck')?.addEventListener('click', () => busy('syncCheck', 'Checking…', showSync));

// --- the seed file ----------------------------------------------------------

async function showSeed() {
  const el = $('seedState');
  if (!el) return;
  const r = await ai('seed-status');
  if (!r || r.error) { el.innerHTML = `<b style="color:#dc2626">✗ ${esc(r?.error || 'could not check')}</b>`; return; }
  if (!r.present) {
    el.innerHTML = '<b>No <code>haf-secrets.json</code> in the extension folder.</b> '
      + 'Press the button below and drop the file in beside <code>manifest.json</code>.';
    return;
  }
  const has = [r.has?.anthropic && 'the Claude key', r.has?.telegram && 'the bot token',
               r.has?.chatId && 'your chat id'].filter(Boolean).join(', ');
  el.innerHTML = `<b style="color:#16a34a">✓ <code>haf-secrets.json</code> is in the folder</b>`
    + ` — it carries ${esc(has || 'no keys')}${r.settings ? ` and ${r.settings} setting(s)` : ''}.`
    + (r.applied ? ' Already read in.' : ' <b>Not read in yet</b> — press "Read the file now", or just reload the extension.');
}

$('seedMake').addEventListener('click', async () => {
  if (!confirm('This file will contain your live Claude key and bot token.\n\n'
    + 'It is meant to sit inside the extension folder so a new machine sets itself up. '
    + 'Anyone who gets the folder gets both keys. Continue?')) return;
  const data = await ai('backup-export', { secrets: true });
  if (data?.error) return status(data.error, true);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'haf-secrets.json';                        // already the name it needs
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  status('Saved haf-secrets.json. Move it into the extension folder next to manifest.json, '
    + 'then delete it from Downloads.');
});

$('seedApply').addEventListener('click', async () => {
  const r = await ai('seed-apply', { force: true });
  if (r?.error) return status(r.error, true);
  if (r?.none) return status(`No ${r.file || 'haf-secrets.json'} in the extension folder yet.`, true);
  status(`Read it in: ${r.secrets?.length ? `the ${r.secrets.join(' and ')} key(s)` : 'no keys'}`
    + `${r.settings ? ` and ${r.settings} setting(s)` : ''}.`);
  fill(await getConfig());
  refreshTg(); showSeed();
});

$('unhook').addEventListener('click', async () => {
  const b = $('unhook');
  b.disabled = true; b.textContent = 'Removing…';
  const r = await ai('tg-unhook');
  if (r?.error) showTg(null, `Could not remove it: ${r.error}`);
  else if (!r.had) status('There is no webhook on this bot — nothing to remove.');
  else if (r.gone) status(`Webhook removed (it was ${r.was}). The bot is yours now — press "Find it for me", then Save.`);
  else status(`It came straight back (${r.back}). Something is still setting it — turn off the Apps Script `
            + `triggers first: Apps Script → Triggers → delete, then Deploy → Manage deployments → Archive.`, true);
  b.disabled = false; b.textContent = 'Remove the webhook';
});

$('selfTest').addEventListener('click', async () => {
  const b = $('selfTest');
  b.disabled = true; b.textContent = 'Testing…';
  const before = Date.now();
  const r = await ai('tg-selftest');
  const lines = (r?.checks || []).map(([m, t]) => `${m} ${t}`);
  $('tgStatus').innerHTML = lines.join('<br>') || 'No answer from the service worker.';
  $('tgStatus').style.color = r?.ok ? '#334155' : '#b45309';

  // The tap is the only half this side cannot prove, so wait for it rather
  // than declaring success on a message having gone out.
  if (r?.awaitingTap) {
    b.textContent = 'Waiting for your tap…';
    for (let i = 0; i < 40; i++) {                 // ~2 minutes
      await new Promise((s) => setTimeout(s, 3000));
      const t = await ai('tg-taps');
      const seen = await ai('tg-selftest-seen');
      if (seen?.at > before) {
        $('tgStatus').innerHTML = lines.concat('✓ <b>Your tap reached Chrome. Everything works.</b>').join('<br>');
        $('tgStatus').style.color = '#15803d';
        break;
      }
      if (i === 39) {
        $('tgStatus').innerHTML = lines.concat(
          '✗ <b>No tap came back in two minutes.</b> The message went out, so sending works and receiving '
          + 'does not — usually a webhook on the bot. Press "Why is nothing arriving?".').join('<br>');
      }
    }
  }
  b.disabled = false; b.textContent = '🧪 Test everything';
});

$('tgCheck').addEventListener('click', async () => {
  const b = $('tgCheck');
  b.disabled = true; b.textContent = 'Checking…';
  const r = await ai('tg-check');
  const lines = (r?.checks || []).map(([mark, text]) => `${mark} ${text}`).join('<br>');
  $('tgStatus').innerHTML = lines || 'No answer from the service worker.';
  $('tgStatus').style.color = r?.ok ? '' : '#b45309';
  b.disabled = false; b.textContent = 'Why is nothing arriving?';
});

$('tapsNow').addEventListener('click', async () => {
  const b = $('tapsNow');
  b.disabled = true; b.textContent = 'Checking…';
  const r = await ai('tg-taps');
  if (r?.error) showTg(null, `Could not read your taps: ${r.error}`);
  else if (r?.skipped === 'off') status('Approval buttons are switched off — tick the box above and press Save first.', true);
  else if (!r?.taps) status('Nothing waiting. Tap a button in Telegram, then press this again.');
  else status(`Found ${r.taps} tap(s) and acted on ${r.done}. Check Telegram — the message should say what happened.`);
  b.disabled = false; b.textContent = 'Check for taps now';
});

$('testTg').addEventListener('click', async () => {
  $('testTg').disabled = true; $('testTg').textContent = 'Sending…';
  const r = await ai('tg-test');
  if (r?.error) showTg(null, r.error);
  else { status(`Sent. Check Telegram - the message is from @${r.bot}.`); refreshTg(); }
  $('testTg').disabled = false; $('testTg').textContent = 'Send a test message';
});

// ---- Sound -------------------------------------------------------------
const SOUNDS = {
  chime: 'Chime - two rising notes',
  ping:  'Ping - one short note',
  knock: 'Knock - two low taps',
  alert: 'Alert - three rising notes',
  none:  'Silent'
};
for (const id of ['sound', 'soundHot']) {
  for (const [v, label] of Object.entries(SOUNDS)) {
    $(id).insertAdjacentHTML('beforeend', `<option value="${v}">${label}</option>`);
  }
}

const showVol = () => { $('volLabel').textContent = Math.round($('soundVolume').value * 100) + '%'; };
$('soundVolume').addEventListener('input', showVol);

async function preview(which) {
  $('soundMsg').textContent = '';
  const sound = $(which).value;
  if (sound === 'none') { $('soundMsg').textContent = 'That one is set to silent.'; return; }
  // Preview what is on screen, not what was last saved.
  const r = await chrome.runtime.sendMessage({ cmd: 'play-sound', sound });
  if (r?.error) { $('soundMsg').style.color = '#dc2626'; $('soundMsg').textContent = r.error; }
  else { $('soundMsg').style.color = '#64748b'; $('soundMsg').textContent = 'Played. Press Save at the bottom to keep these settings.'; }
}
$('testAlert').addEventListener('click', async () => {
  const b = $('testAlert');
  b.disabled = true; b.textContent = 'Sending…';
  const r = await chrome.runtime.sendMessage({ cmd: 'test-alert' });
  const el = $('soundMsg');
  const bannerOk = r?.banner?.ok, soundOk = r?.sound?.ok !== false && !r?.sound?.error;
  if (bannerOk && soundOk) {
    el.style.color = '#16a34a';
    el.innerHTML = 'Sent. You should have heard the hot-lead sound and seen a banner in the top right. '
                 + 'Click the banner to check it opens the dashboard.';
  } else {
    el.style.color = '#b45309';
    el.innerHTML = (soundOk ? 'Sound played. ' : `Sound failed: ${esc(r?.sound?.error || 'unknown')}. `)
      + (bannerOk
          ? 'Banner sent - if nothing appeared, macOS is blocking it. See the note below.'
          : `Banner failed: ${esc(r?.banner?.error || 'Chrome would not show it')}. See the note below.`);
  }
  b.disabled = false; b.textContent = 'Test the banner and sound';
});

$('playSound').addEventListener('click', () => preview('sound'));
$('playHot').addEventListener('click', () => preview('soundHot'));

getConfig().then(fill).then(showVol).then(refreshAi).then(refreshTg).then(showBackup).then(showSeed).then(showSync);


// ---- 1.25: the phone dashboard link ------------------------------------------
async function paintMobile(st) {
  st = st || await chrome.runtime.sendMessage({ cmd: 'mobile-status' }).catch(() => null);
  if (!st || !document.getElementById('mobileLink')) return;
  document.getElementById('mobileLink').value = st.link || '';
  document.getElementById('mobileOn').checked = !!st.on;
  const when = st.lastAt ? new Date(st.lastAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'not yet';
  document.getElementById('mobileState').textContent = !st.on ? 'Off: the phone page keeps showing the last update it got.'
    : st.error ? `⚠️ Last send failed (${st.error}). It tries again in 2 minutes.` : `✓ Last sent ${when}.`;
}
if (document.getElementById('mobileLink')) {
  paintMobile();
  document.getElementById('mobileCopy').addEventListener('click', async () => {
    const v = document.getElementById('mobileLink').value;
    try { await navigator.clipboard.writeText(v); document.getElementById('mobileCopy').textContent = 'Copied'; }
    catch { document.getElementById('mobileLink').select(); document.execCommand('copy'); document.getElementById('mobileCopy').textContent = 'Copied'; }
    setTimeout(() => { document.getElementById('mobileCopy').textContent = 'Copy'; }, 2000);
  });
  document.getElementById('mobileOpen').addEventListener('click', () => { const v = document.getElementById('mobileLink').value; if (v) window.open(v, '_blank'); });
  document.getElementById('mobileOn').addEventListener('change', async (e) => paintMobile(await chrome.runtime.sendMessage({ cmd: 'mobile-save', on: e.target.checked })));
  document.getElementById('mobileNew').addEventListener('click', async () => {
    if (!confirm('Make a new phone link? The old link stops working at once.')) return;
    paintMobile(await chrome.runtime.sendMessage({ cmd: 'mobile-save', newKey: true, on: true }));
  });
}
