// MV3 service worker: the watcher, the matcher, and the hand that posts.
//
// Two alarms drive everything (setTimeout does not survive worker sleep):
//   poll-feed      — every cfg.pollMinutes (+ jitter): new threads → score →
//                    draft → Apps Script → Telegram. Strong leads get STAGED:
//                    thread opened in a background tab, reply typed in, NOT sent.
//   poll-approvals — every minute: anything you tapped 🚀 on gets posted —
//                    a staged tab just clicks Submit; otherwise full open+type+post.
//
// Nothing is ever posted without a 🚀 tap from Telegram.

import { getConfig, setConfig, migrateConfig, adoptNewTemplates, DEFAULT_CONFIG } from './config.js';
import { pushConfig, restoreIfEmpty, exportAll, importAll, readSynced, fillEssentials } from './backup.js';
import * as night from './night.js';
import * as hunt from './hunt.js';
import * as auto from './auto.js';
import { fetchFeed, threadIdFromUrl } from './feed.js';
import { fetchListing, fetchListingPages, forumUrlFromFeed, withListing } from './listing.js';
import { fetchThread, fetchThreads, fetchThreadTitle } from './thread.js';
import { rivalBrief, upgradeReason, sourceOf } from './rivals.js';
import { matchLead, isExcludedThread } from './matcher.js';
import { sampleThread, unscored } from './sample.js';
import { renderReply, renderDm, renderDmTitle, plain, spin } from './templates.js';
import * as services from './services.js';
import * as traffic from './traffic.js';
import { lintDraft, botTextIn, stripBotText } from './compliance.js';
import { buildCard, buildThreadCard, setCardZone } from './telegram-card.js';
import { sourcesOf, watchWordsOf, wordHits, isSalesThread, isMarketForum, intentOf, normalizeForumUrl, labelFromUrl, forumNodeOf, HAF_NODE, SITE_KEY } from './sources.js';
import { getIndex, upsertIndex, patchIndex, searchIndex, indexStats } from './threadindex.js';
import { addToBank, bankMatches, bankStats } from './bank.js';
import { materialMessages } from './material.js';
import { runLab, runReviewLab, FILL_SYSTEM, parseFill, IDEAS_SYSTEM, ideasPrompt, parseIdeas } from './lab.js';
import { readListingTab, readListingPages, readThreadTab, readThreadsInTabs, readSearchTab, WHATS_NEW, onPageRead, readInTab, extractThread, pageHtml, readsLastHour, isChallengePage, pagesLeftThisHour, PAGES_PER_HOUR } from './browse.js';
import * as niche from './niche.js';
import * as kws from './kwsearch.js';
import * as kwl from './keywords.js';
import * as ndb from './newdb.js';
import * as hb from './buyers.js';
import * as ping from './ping.js';
import * as boards from './boards.js';
import { notAJob, pmGateVerdict, boardVerdict } from './intent.js';
import { updateText, newer as versionNewer } from './changes.js';
// The inbox is fetched; when Cloudflare answers the fetch with its check page, it is read in a real tab instead.
setPageReader(async (url) => { try { const r = await readInTab(url, pageHtml, { lane: 'pm' }); return r && r.html; } catch { return ''; } });   // 1.32.6: your inbox (PM proof) never waits
import { pushLeads, fetchApproved, reportResult, fetchRecent } from './sync.js';
import * as telegram from './telegram.js';
import { alive, held } from './alive.js';
import { ownership, takeOver, describe as describeOwner, loginProblem } from './owner.js';
import { STUDIO_SECTIONS, nicheRegex, pickThreads, STUDIO_SYSTEM, studioPrompt, parseStudio, addPlan } from './studio.js';
import { RADAR_SECTIONS, NEVER as RADAR_NEVER, DEFAULT_RADAR_CFG, DEFAULT_WORDS as RADAR_WORDS, compileWords, extractRadarListing, foldSweep, pickBatch, markShown, markReplied, markHidden,
  countToday, setCount, emptyState as radarEmpty, NEW_MAX_PER_MESSAGE, BRIEF_SYSTEM, briefPrompt, parseBriefs, formatCard, radarKeyboard, settledCard,
  familyFor, FAMILY_SYSTEM, familyPrompt, parseFamily, searchUrl, extractRadarSearch, filterSearch, CLUSTER_SYSTEM, clusterPrompt, parseClusters, formatClusterCard, markSent, RADAR_HELP, formatBatchMessage, batchKeyboard, formatClusterMessage, NEW_THREADS_URLS, NEW_EVERY_MS, pickNewThreads, formatNewThreads, formatSearchList, SELLER_TITLE, HOT_TITLE, WELCOME_TITLE, mergeDay, pickToday, formatToday, PARTICIPATED_URL, PARTICIPATED_EVERY_MS,
  DEFAULT_BLOCKS, extractForumList, resolveBoards, boardUrl, boardAllowed, pickBlock, formatBlock, blockOrder, formatAnswered,
  FAMILIES, FAMILY_EVERY_MIN, FAMILY_MIN, GATE_ABOVE, mergeFamilies, familyRegex, pickNextFamily, nextTerms, familyCandidates, GATE_SYSTEM, gatePrompt, parseGate, chooseFamilyItems, formatFamily } from './radar.js';
import { ASK_SYSTEM, ASK_DENY, ASK_HELP, askPrompt, parseAsk, ruleAsk, pickAsk, titleHasTerm, RANK_SYSTEM, rankPrompt, parseRank, formatAsk, applyWatch, matchWatches, formatWatch, formatWatchList } from './ask.js';
import { SALES_TITLE as RADAR_SALES, isMuted as radarIsMuted, iPosted as radarIPosted } from './radar.js';
import * as pulse from './pulse.js';
import { zoneOf, partsIn, todayKey } from './timefmt.js';
import { MOBILE_URL, MOBILE_EVERY_MS, newMobileKey, mobileLink, mobileRows } from './mobile.js';

/**
 * Settings → "This copy works for BHW account" against who Chrome is actually
 * signed in as (read off every BHW page). Different: nothing is sent or
 * posted, so a PC logged into the other account never messages as it.
 * Unknown yet (no page read): not a reason to stop.
 */
export async function loginMismatch(cfg) {
  if (!String(cfg?.boundAccount || '').trim()) return '';
  const { bhwMe = '' } = await chrome.storage.local.get('bhwMe');
  return loginProblem(cfg.boundAccount, bhwMe);
}
import { applySeed, seedStatus, SEED_FILE } from './seed.js';
import { loadKeysFile } from './keysfile.js';
import { syncStatus } from './vault.js';
import { SILENT_STATUSES, TOO_OLD, BASELINE, selectQueue, queueCounts } from './announce.js';
import { fetchConversations, matchLead as matchConversation, setPageReader } from './messages.js';
import { askClaude, writeSpecifics, aiStatus, saveKey, clearKey, setBudget, setModel, setEnabled, testCall,
         revealKey, factoryReset, addCredits, resetSpend, ANGLES, checkLines, REPLY_SYSTEM, replyPrompt, composeReply } from './claude.js';
import {
  getSeen, markSeen, clearSeen, isFirstRun, recordLeads, repairJumpLinks, getLeads, updateLead, mergeLeads, updateReplyCounts,
  checkRateLimit, recordPost, unrecordPost, checkDmLimit, recordDm, unrecordDm, getRateState, log, logOnce, clearLogOnce,
  getStaged, setStaged, removeStagedByTab, dedupeLeads, getTrafficSamples, addTrafficSample, getLog, freshStartOnce
} from './store.js';

const FEED_ALARM = 'poll-feed';
const APPROVAL_ALARM = 'poll-approvals';
const UPDATE_ALARM = 'check-update';
const PM_ALARM = 'sync-pms';
const TAP_ALARM = 'telegram-taps';
const BUMP_ALARM = 'bump-check';

// ---------------------------------------------------------------- sound

/**
 * A short sound when new threads land, so the machine can sit in the
 * background. The worker cannot play audio itself - no Audio, no DOM - so an
 * offscreen document does it. One is enough; it is created on the first alert
 * and reused, and creating a second throws, which is why the race is caught.
 */
let offscreenReady = null;
async function ensureOffscreen() {
  if (!chrome.offscreen) throw new Error('This Chrome is too old for extension audio.');
  if (await chrome.offscreen.hasDocument()) return;
  if (!offscreenReady) {
    offscreenReady = chrome.offscreen.createDocument({
      url: 'src/offscreen.html',
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Play a short sound when a new freelancer thread is found.'
    }).catch((e) => { if (!/single offscreen/i.test(e.message)) throw e; })
      .finally(() => { offscreenReady = null; });
  }
  await offscreenReady;
}

/** Never throws: a missing sound must not cost a lead. */
export async function playSound(cfg, which) {
  if (!cfg.soundEnabled) return { skipped: 'off' };
  const sound = which || cfg.sound || 'chime';
  if (sound === 'none') return { skipped: 'silent' };
  try {
    await ensureOffscreen();
    const r = await chrome.runtime.sendMessage({ target: 'offscreen-audio', sound, volume: cfg.soundVolume });
    if (r && r.ok === false) await log(`sound failed: ${r.error}`, 'error');
    return r || { ok: true };
  } catch (e) {
    await log(`sound failed: ${e.message}`, 'error');
    return { ok: false, error: e.message };
  }
}

/**
 * Reconcile against your actual BHW direct-message list.
 *
 * The local record only knows about PMs it watched you send. This reads the
 * real list and marks anything already sent, including from your phone, from
 * another machine, or before this extension existed. Read-only: it opens
 * nothing and sends nothing.
 */
/**
 * The marker for a flag this check set from the message list alone.
 *
 * Only these are ever taken back. A PM the extension watched itself send is
 * marked 'sent from here' and is never second-guessed - the list not matching
 * it means the subject drifted, not that the PM never happened.
 */
const FOUND_IN_LIST = 'your BHW message list';

// ---- new BHW messages -> Telegram (1.11.6) ---------------------------------
//
// Every BHW page the extension reads anyway shows the envelope's unread count.
// When it is above zero, your message list is read ONCE (at most every three
// minutes) and each unread conversation you have not been told about yet
// becomes one Telegram line: who wrote, the subject, the link. No extra page
// visits while nothing is unread. Settings → dmAlerts turns it off.
const DM_ALERTED = 'dmAlerted';
let dmCheckAt = 0;
export async function alertUnreadDms(rows, me, cfg) {
  if (cfg.dmAlerts === false || !cfg.telegramChatId) return { told: 0 };
  const mine = String(me || '').trim().toLowerCase();
  const unread = (rows || []).filter((r) => r.unread && (!r.lastBy || r.lastBy.toLowerCase() !== mine));
  if (!unread.length) return { told: 0 };
  const { [DM_ALERTED]: done = {} } = await chrome.storage.local.get(DM_ALERTED);
  const fresh = unread.filter((r) => done[r.id] !== r.at);
  if (!fresh.length) return { told: 0 };
  const lines = fresh.slice(0, 6).map((r) => `📩 ${r.lastBy || 'Someone'}: ${r.title}\n${r.url}`);
  if (fresh.length > 6) lines.push(`…and ${fresh.length - 6} more: https://www.blackhatworld.com/direct-messages/`);
  await telegram.say(cfg.telegramChatId, `New BHW message${fresh.length > 1 ? 's' : ''}:\n\n${lines.join('\n\n')}`);
  const next = { ...done };
  for (const r of fresh) next[r.id] = r.at;
  const keep = Object.entries(next).slice(-300);
  await chrome.storage.local.set({ [DM_ALERTED]: Object.fromEntries(keep) });
  await log(`told you on Telegram about ${fresh.length} new BHW message(s)`);
  return { told: fresh.length };
}
export async function checkDmBadge(badge) {
  // 1.29.3: an unread badge used to re-read your inbox on EVERY HAF read (every 3 min) until you opened BHW -
  // double the page loads, and BHW's check came 10 min after a new message. Now: only when the number goes UP,
  // at most every 15 min, never while BHW's check is up. The hourly inbox read stays the backstop.
  const { dmBadgeLast = 0 } = await chrome.storage.local.get('dmBadgeLast');
  if (!(badge > 0)) { if (dmBadgeLast) await chrome.storage.local.set({ dmBadgeLast: 0 }); return { skipped: true }; }
  if (badge <= dmBadgeLast || Date.now() - dmCheckAt < 15 * 60000) return { skipped: true };
  if (await walled()) return { skipped: 'wall' };
  dmCheckAt = Date.now();
  await chrome.storage.local.set({ dmBadgeLast: badge });
  const cfg = await getConfig();
  if (cfg.dmAlerts === false || !cfg.telegramChatId) return { skipped: 'off' };
  const own = await ownership().catch(() => ({ active: true }));
  if (own.known && !own.active) return { skipped: 'standby' };
  const { rows, me } = await fetchConversations(1, { told: cfg.bhwUsername || cfg.boundAccount || '' });
  return alertUnreadDms(rows, me || cfg.boundAccount, cfg);
}
onPageRead((page) => { checkDmBadge(page.dmBadge).catch((e) => log(`new-message check: ${e.message}`, 'error')); });

export async function syncSentPms({ pages = 1 } = {}) {
  if (await walled()) return { skipped: 'wall' };   // 1.29.3: no inbox reads while BHW's check is up
  const cfg = await getConfig();
  const told = cfg.bhwUsername || cfg.boundAccount || '';
  const { rows, me } = await fetchConversations(pages, { told });
  await alertUnreadDms(rows, me || cfg.boundAccount, cfg).catch(() => {});   // the hourly read doubles as a backstop
  const leads = await getLeads();
  let marked = 0, known = 0, cleared = 0, maybes = 0;

  for (const lead of leads) {
    const hit = matchConversation(lead, rows, me);

    // Clearing, which did not exist before. A flag set by the old loose rules
    // was permanent: nothing re-examined it, so a lead marked done by mistake
    // stayed done, kept refusing the Telegram tap as a duplicate, and kept its
    // slot charged to the daily cap. A flag this check put there has to be one
    // this check can take away.
    if (lead.pmSent && lead.pmFrom === FOUND_IN_LIST && !hit?.sent) {
      await updateLead(lead.threadId, {
        pmSent: false, pmSentAt: '', pmFrom: '',
        pmMaybe: hit?.maybe ? (hit.why || 'a conversation exists') : '',
        pmMaybeUrl: hit?.maybe ? hit.url || '' : ''
      });
      await unrecordDm();                              // give the slot back
      cleared++;
      continue;
    }
    if (!hit) continue;

    if (hit.sent) {
      if (lead.pmSent) continue;                       // already known, nothing to do
      await updateLead(lead.threadId, {
        pmSent: true, pmSentAt: hit.at || new Date().toISOString(),
        pmFrom: FOUND_IN_LIST, pmUrl: hit.url || '', pmMaybe: '', pmMaybeUrl: ''
      });
      // Only charge today's cap for something sent today. Discovering a PM
      // from last week is not a PM sent now, and counting it was spending
      // today's allowance on history.
      if (localDay(hit.at) === new Date().toLocaleDateString('en-CA')) await recordDm();
      // The card on your phone still offers to send it. Correct it in place so
      // the button is gone and the conversation is one tap away - a tap that
      // can only be refused is worse than no button at all.
      const card = lead.tgCards?.PM;
      if (card && cfg.telegramChatId) {
        await telegram.refreshCard(cfg.telegramChatId, card,
          { ...lead, pmSent: true, pmUrl: hit.url || '' }, 'PM', cfg).catch(() => {});
      }
      marked++;
    } else if (hit.maybe) {
      // Not proof. Remembered so the tap can show it to you and let you judge.
      await updateLead(lead.threadId, { pmMaybe: hit.why || 'a conversation exists', pmMaybeUrl: hit.url || '' });
      maybes++;
    } else if (!lead.priorContact) {
      await updateLead(lead.threadId, { priorContact: hit.at ? hit.at.slice(0, 10) : 'earlier' });
      known++;
    }
  }
  if (!me) {
    // Failing closed is right - marking leads done on a bad guess is worse -
    // but it must never be quiet about it. A silent "0 already sent" reads
    // exactly like "nothing to do", which is how this looked broken for days.
    await logOnce('whoami', 'Could not work out which BHW account you are, so nothing can be '
      + 'marked as already sent. Open Settings and type your BHW username in "Your BHW username".', 'error');
  } else {
    await clearLogOnce('whoami');
  }
  await log(`checked ${rows.length} conversation(s): ${marked} already sent, ${cleared} wrongly marked and cleared, `
    + `${maybes} worth a look, ${known} previously contacted`
    + (me ? ` (as ${me})` : ' — BUT your account could not be identified, so nothing was marked sent'),
    (cleared || !me) ? 'error' : 'info');
  return { conversations: rows.length, me, marked, known, cleared, maybes };
}

// ---------------------------------------------------------------- lifecycle

chrome.runtime.onInstalled.addListener(async (details) => {
  await coolStartOnce(await getConfig()).catch(() => {});   // 1.33.2: on hold from the very first moment
  await ownUpToInterruption().catch(() => {});
  // A fresh install on a new machine: take the settings back from sync before
  // anything reads them, or the extension comes up looking configured - the
  // vault has the secrets - with every setting silently back to its default.
  const back = await restoreIfEmpty().catch(() => ({}));
  const filled = await fillEssentials().catch(() => []);
  if (filled.length) await log(`from your Google account: ${filled.join(', ')}`);
  await settleOldLeads();
  // 1.34.0: start fresh - nothing from the old list is ever sent.
  const fresh = await freshStartOnce().catch(() => ({ cleared: 0 }));
  for (const t of fresh.stagedTabs || []) chrome.tabs.remove(t).catch(() => {});
  if (!fresh.already) {
    await log(`fresh start: ${fresh.cleared} old waiting lead(s) cleared - none of them will be sent`);
    const c0 = await getConfig();
    if (c0.telegramChatId) await telegram.say(c0.telegramChatId,
      `🧹 Fresh start (v${chrome.runtime.getManifest().version}): ${fresh.cleared} old waiting lead(s) cleared.\n`
      + `No PM will go to any of them, even if you tap an old card.\n`
      + `Still on hold - nothing is read or sent until you send "auto on".`).catch(() => {});
  }
  const links = await repairJumpLinks().catch(() => ({}));
  if (links.fixed) await log(`thread links: ${links.fixed} pointed at the first UNREAD post (a later page), now page 1; ${links.reread} unsent HAF thread(s) will be read again and re-screened - they may have been judged on a seller's reply`);
  // haf-secrets.json in the extension folder, if there is one: the keys travel
  // with the folder, so a copy onto a new machine configures itself instead of
  // needing the Anthropic key and the Telegram token retyped over RDP. Runs
  // before anything reads the config, and fills gaps only.
  const seeded = await applySeed().catch((e) => ({ error: e.message }));
  await takeKeysFile().catch(() => {});
  const migrated = await migrateConfig();
  // New wording shipped with the code is taken up before anything reads the
  // config, and before setConfig writes it back - otherwise that write would
  // freeze the old wording in again, which is the whole bug this fixes.
  const adopt = await adoptNewTemplates().catch(() => ({}));
  let cfg = await getConfig();
  await setConfig(cfg);
  await scheduleAlarms(cfg);
  await log(details.reason === 'install' ? 'installed' : `reloaded (v${chrome.runtime.getManifest().version}${migrated ? ', settings upgraded' : ''})`);
  if (back.restored) await log(`brought ${back.keys} setting(s) back from your other Chrome`);
  await logSeed(seeded);
  await pushConfig(cfg).catch(() => {});
  // Drafts are written once and stored, so a template change reaches nothing
  // already in the database. Re-render when the wording has moved, rather than
  // waiting for someone to notice and press a button. No network, no cost.
  if (adopt.adopted) await log('took up the new draft wording from this update');
  else if (adopt.yours) await log('kept your own template wording; this update shipped different defaults');
  await refreshIfTemplatesChanged(cfg);
  // Rows duplicated before leads were keyed by thread id.
  const d = await dedupeLeads().catch(() => null);
  if (d?.removed) await log(`removed ${d.removed} duplicate row(s)`);
  await announceUpdate().catch(() => {});
});

/**
 * 1.31.3: after an update lands, Telegram says so once - "✅ HAF Watcher updated 1.31.2 → 1.31.3" and what changed.
 * Keyed on the last version announced, so a plain Reload of the same version says nothing, and it is retried by
 * the minute tick if Telegram was not ready yet (keys loading right after the update).
 */
export async function announceUpdate() {
  const now = chrome.runtime.getManifest().version;
  const { announcedVersion } = await chrome.storage.local.get('announcedVersion');
  if (announcedVersion === now) return { skipped: 'same' };
  if (announcedVersion && !versionNewer(now, announcedVersion)) { await chrome.storage.local.set({ announcedVersion: now }); return { skipped: 'older' }; }
  const cfg = await getConfig();
  if (!cfg.telegramChatId || !(await telegram.hasToken().catch(() => false))) return { skipped: 'telegram not ready' };
  await telegram.say(cfg.telegramChatId, updateText(announcedVersion || '', now));
  await chrome.storage.local.set({ announcedVersion: now });
  await log(`told Telegram about the update to ${now}`);
  return { sent: now };
}

/** A cheap fingerprint of everything that decides how a draft reads. */
const templateStamp = (cfg) => {
  const src = JSON.stringify([cfg.templates, cfg.dmTemplates, cfg.offers, cfg.dmTitle, cfg.specifics]);
  let h = 2166136261 >>> 0;
  for (const ch of src) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36);
};

async function refreshIfTemplatesChanged(cfg) {
  try {
    const stamp = templateStamp(cfg);
    const { draftStamp } = await chrome.storage.local.get('draftStamp');
    if (draftStamp === stamp) return;
    const r = await rebuildDrafts({ withAi: false, syncApproved: false });
    await chrome.storage.local.set({ draftStamp: stamp });
    if (r.updated) await log(`templates changed: ${r.updated} stored draft(s) brought up to date`);
  } catch (e) {
    await log(`could not refresh drafts: ${e.message}`, 'error');
  }
}
chrome.runtime.onStartup.addListener(async () => {
  const filledS = await fillEssentials().catch(() => []);
  if (filledS.length) await log(`from your Google account: ${filledS.join(', ')}`);
  await ownUpToInterruption().catch(() => {});
  // Also on every browser start, not just install: on a server the folder may
  // be updated underneath a Chrome that is never reinstalled, and a restart is
  // the moment to notice.
  await logSeed(await applySeed().catch((e) => ({ error: e.message })));
  await scheduleAlarms(await getConfig());
});

/** Say what the seed file did, and nothing at all when there is not one. */
async function logSeed(r) {
  if (!r || r.none || r.already) return;
  if (r.error) return log(`${SEED_FILE}: ${r.error}`, 'error');
  const took = (r.secrets || []).join(' and ');
  await log(`${SEED_FILE}: filled in ${took || 'no keys'}`
    + `${r.settings ? `, ${r.settings} setting(s)` : ''}`
    + `${r.kept?.length ? ` (kept the ${r.kept.join(' and ')} key already in this browser)` : ''}`);
}

// Toolbar icon opens the dashboard as a full tab (focused if already open).
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('src/dashboard/dashboard.html');
  const [tab] = await chrome.tabs.query({ url });
  if (tab) { chrome.tabs.update(tab.id, { active: true }); chrome.windows.update(tab.windowId, { focused: true }); }
  else chrome.tabs.create({ url });
});

// A staged tab the user closes by hand is simply forgotten.
/**
 * A tab you filled and then closed without posting goes back on the to-do list.
 * Anything else would leave the row claiming a state you never reached.
 */
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const staged = await getStaged();
  const entry = Object.entries(staged).find(([, e]) => e.tabId === tabId);
  await removeStagedByTab(tabId);
  if (!entry) return;
  const [threadId] = entry;
  const lead = (await getLeads()).find((l) => String(l.threadId) === String(threadId));
  if (lead?.status === 'FILLED') {
    await updateLead(threadId, { status: 'SENT', staged: false });
    await log(`filled tab closed without posting → back on the to-do list: "${lead.title}"`);
  }
});

/**
 * The reply landing on the thread, for real.
 *
 * "Open filled" types the reply in and leaves the tab for you to read and
 * press Post reply. The row says FILLED until then, and turns POSTED here -
 * when the content script sees the post actually appear, or when the page
 * navigates to the new post (XenForo does one or the other depending on
 * whether the quick reply went through AJAX). Either way the real post link is
 * what gets saved, not a guess.
 */
async function replyLanded(threadId, postUrl, how) {
  const lead = (await getLeads()).find((l) => String(l.threadId) === String(threadId));
  // Only a thread we filled and are holding open can land this way. Anything
  // else - already counted, or a row we never filled - is not ours to mark.
  if (!lead || lead.status !== 'FILLED') return;
  await recordPost();                                     // counts against your daily cap now, not at fill time
  await updateLead(threadId, { status: 'POSTED', postUrl: postUrl || '', staged: false, error: '' });
  await setStaged(threadId, null);                        // the tab stays open; it is yours
  await log(`reply landed on "${lead.title}" (${how})`);
  const cfg = await getConfig();
  if (cfg.webhookUrl) await reportResult(cfg, threadId, 'POSTED', `posted in the tab (${how})`).catch(() => {});
}

// Fallback for a quick reply that reloads the page instead of posting over
// AJAX: XenForo lands you on /threads/<slug>.<id>/post-<n>, which the in-page
// watcher cannot report because it died with the old document.
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (!info.url || !/\/post-\d+/.test(info.url)) return;
  const staged = await getStaged();
  const entry = Object.entries(staged).find(([, e]) => e.tabId === tabId);
  if (!entry) return;
  // It has to be a post in the thread we filled. Otherwise reading someone
  // else's post permalink in that tab would mark your reply as sent.
  const lead = (await getLeads()).find((l) => String(l.threadId) === String(entry[0]));
  const sameThread = lead?.url && info.url.startsWith(String(lead.url).replace(/\/+$/, ''));
  if (sameThread) await replyLanded(entry[0], info.url, 'page reloaded onto the post');
});

export async function scheduleAlarms(cfg) {
  await chrome.alarms.clear(FEED_ALARM);
  await chrome.alarms.clear(APPROVAL_ALARM);
  if (!cfg.enabled) {
    // No alarms at all, which means pollTaps never runs and cannot report its
    // own reasons - so this is the one place the paused state can be said.
    await chrome.alarms.clear(TAP_ALARM);
    await logOnce('paused', 'HAF Watcher is paused in Settings: nothing is being checked and '
      + 'your Telegram buttons will do nothing. Switch it on to start.', 'error');
    return;
  }
  await clearLogOnce('paused');
  chrome.alarms.create(FEED_ALARM, { periodInMinutes: Math.max(1, cfg.pollMinutes), delayInMinutes: 0.1 });
  chrome.alarms.create(APPROVAL_ALARM, { periodInMinutes: Math.max(1, cfg.approvalPollMinutes) });
  chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 1 });
  // Hourly is plenty: it is a safety net for PMs sent elsewhere, and the
  // button on the dashboard covers wanting it now.
  chrome.alarms.create(PM_ALARM, { periodInMinutes: 60, delayInMinutes: 2 });
  // Your own service threads: a short, fixed list, so checking every 30
  // minutes is plenty to catch a bump becoming eligible without being noisy.
  chrome.alarms.create(BUMP_ALARM, { periodInMinutes: 30, delayInMinutes: 3 });

  // Your taps on the Telegram buttons. Chrome clamps alarms to 30 seconds, so
  // anything faster than that is the same as 30 seconds - the setting says so.
  await chrome.alarms.clear(TAP_ALARM);
  if (cfg.telegramApprovals) {
    const secs = Math.max(30, Number(cfg.telegramPollSeconds) || 30);
    chrome.alarms.create(TAP_ALARM, { periodInMinutes: secs / 60, delayInMinutes: 0.1 });
  }
}

/**
 * Unpacked extensions are served straight from the folder on disk, so after a
 * `git pull` the files are new but the running code is old. Compare the
 * manifest on disk with the one we started with and reload ourselves.
 * Settings and the local database live in chrome.storage and survive it.
 */
const JOB_KEY = 'jobInFlight';
/** A long job leaves a note while it runs, so an update can wait for it and a restart can own up to it. */
async function jobStart(what) { await chrome.storage.local.set({ [JOB_KEY]: { what, at: Date.now() } }); }
async function jobEnd() { await chrome.storage.local.remove(JOB_KEY); }
async function jobInFlight() {
  const { [JOB_KEY]: j } = await chrome.storage.local.get(JOB_KEY);
  return !!(j && Date.now() - j.at < 4 * 60000);
}
/** On start: if the last run was cut off mid-job, say so rather than leaving you waiting. */
async function ownUpToInterruption() {
  const { [JOB_KEY]: j } = await chrome.storage.local.get(JOB_KEY);
  if (!j) return;
  await chrome.storage.local.remove(JOB_KEY);
  if (Date.now() - j.at > 15 * 60000) return;
  await log(`the extension restarted in the middle of "${j.what}" - it was not finished`, 'error');
  const cfg = await getConfig();
  if (cfg.telegramChatId) {
    await telegram.say(cfg.telegramChatId, `⚠️ The extension restarted in the middle of "${j.what}", so it was not finished and nothing was sent. Send the command again.`).catch(() => {});
  }
}

/** Keys typed in Terminal (set-keys), picked up within a minute. */
async function takeKeysFile() {
  const r = await loadKeysFile({ setChatId: (id) => setConfig({ telegramChatId: id }) }).catch((e) => ({ error: e.message }));
  if (!r) return;
  if (r.error) { await logOnce('keysFile', `keys from Terminal not loaded: ${r.error}`, 'error', 30); return; }
  if (!r.took.length) return;
  await clearLogOnce('keysFile');
  await log(`loaded from Terminal (haf-keys.json): ${r.took.join(', ')}`);
  const cfg = await getConfig();
  if (cfg.telegramChatId) await telegram.say(cfg.telegramChatId, `🔑 Loaded from Terminal: ${r.took.join(', ')}. Send "test claude" to check the key.`).catch(() => {});
}

async function checkForUpdate() {
  const running = chrome.runtime.getManifest().version;
  try {
    const res = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' });
    const onDisk = (await res.json()).version;
    // Never reload in the middle of a job. A reload kills whatever is running -
    // a PM half sent, a test half way through Claude - with no error anywhere.
    // This check itself holds the worker once, so more than one means real work.
    const busy = held() > 1 || (await jobInFlight());
    if (onDisk && onDisk !== running && busy) {
      await logOnce('updateWaits', `new version on disk (${running} → ${onDisk}) - waiting for the job in progress to finish before reloading`, 'info', 5);
      return { reloading: false, version: running, waiting: onDisk };
    }
    if (onDisk && onDisk !== running) {
      await log(`new version on disk (${running} → ${onDisk}) — reloading`);
      chrome.runtime.reload();
      return { reloading: true, version: onDisk };
    }
    return { reloading: false, version: running };
  } catch (e) {
    return { reloading: false, version: running, error: `could not read the folder: ${e.message}` };
  }
}

// Every alarm runs inside `alive`: the work below waits on the network and on
// content scripts for far longer than MV3's 30-second idle budget, and a worker
// killed mid-job leaves no error anywhere because the handler dies with it.
chrome.alarms.onAlarm.addListener(async (alarm) => alive(async () => {
  try {
    // One copy acts. If another copy of this extension owns the bot, this one
    // reads nothing, polls nothing and sends nothing - it only keeps itself
    // up to date, so that the day it takes over it is running current rules.
    const own = await ownership().catch(() => ({ active: true, known: false }));
    if (own.known && !own.active) {
      await logOnce('passive', `${describeOwner(own)}. This copy is on standby. Open its dashboard and press "Keep THIS as the main system" to switch.`, 'info', 60);
      if (alarm.name === UPDATE_ALARM) await takeKeysFile();
      if (alarm.name === UPDATE_ALARM) await checkForUpdate();
      return;
    }
    await clearLogOnce('passive');
    await coolStartOnce(await getConfig()).catch(() => {});   // any alarm: the hold starts before the first read
    if (await cooling()) {                                   // 1.33.2: cool-down - Telegram and updates only
      if (alarm.name === TAP_ALARM) await pollTaps();
      if (alarm.name === UPDATE_ALARM) { await takeKeysFile(); await announceUpdate().catch(() => {}); await checkForUpdate(); }
      return;
    }
    if (alarm.name === FEED_ALARM) {
      const cfg = await getConfig();
      // Jitter so the fetch doesn't land on the same second every cycle.
      await new Promise((r) => setTimeout(r, Math.random() * (cfg.jitterSeconds || 0) * 1000));
      await runCheck();          // new threads, then your message list
    }
    if (alarm.name === APPROVAL_ALARM) { await expireStaged(); await pollApprovals(); }
    if (alarm.name === TAP_ALARM) await pollTaps();
    if (alarm.name === UPDATE_ALARM) {          // the minute tick doubles as the night/auto runner
      if (await walled()) await wallTabTick().catch((e) => log(`check tab: ${e.message}`, 'error'));
      await hafQuickTick().catch((e) => log(`quick HAF check: ${e.message}`, 'error'));
      await wtbTick().catch((e) => log(`Want to Buy check: ${e.message}`, 'error'));
      await newDbTick().catch((e) => log(`new-threads database: ${e.message}`, 'error'));   // 1.33.0: every 3 h (1.35.0: every hour)
      await buyersTick().catch((e) => log(`hidden buyers: ${e.message}`, 'error'));       // 1.35.0
      await runNightQueue().catch((e) => log(`night mode: ${e.message}`, 'error'));
      await runAutoQueue().catch((e) => log(`auto mode: ${e.message}`, 'error'));
      await nightSummary().catch(() => {});
      // 1.32.4: only HAF and Want to Buy read BHW in the background. The old Radar families / blocks / alerts / new-thread
      // watch and the 30-minute online-count page are no longer run here - each was BHW pages you never asked for.
      await huntTick().catch((e) => log(`Hunt: ${e.message}`, 'error'));
      await mobileTick().catch((e) => log(`phone dashboard: ${e.message}`, 'error'));
    }
    if (alarm.name === UPDATE_ALARM) await takeKeysFile();
    if (alarm.name === UPDATE_ALARM) await announceUpdate().catch(() => {});
    // One-off repairs also run here: when Chrome itself loads a new version
    // (a profile window opened, Chrome restarted) the install/update event
    // never fires, and the repair would wait for ever. Each runs once only.
    if (alarm.name === UPDATE_ALARM) {
      const links = await repairJumpLinks().catch(() => ({}));
      if (links.fixed) await log(`thread links: ${links.fixed} pointed at the first UNREAD post (a later page), now page 1; ${links.reread} unsent HAF thread(s) will be read again and re-screened - they may have been judged on a seller's reply`);
    }
    if (alarm.name === UPDATE_ALARM) await quietRadarOnce().catch((e) => log(`radar quiet switch: ${e.message}`, 'error'));
    if (alarm.name === UPDATE_ALARM) await quiet128Once().catch((e) => log(`1.28 quiet switch: ${e.message}`, 'error'));
    if (alarm.name === UPDATE_ALARM) await guideOnce().catch((e) => log(`guide pin: ${e.message}`, 'error'));
    if (alarm.name === UPDATE_ALARM) await checkForUpdate();
    // The hourly alarm stays as a backstop: polling can be switched off, or a
    // cycle can fail, and the list should still be reconciled eventually.
    if (alarm.name === PM_ALARM) {   // 1.29.2: not when the full check read the list in the last 50 min
      const { pmCheckedAt = 0 } = await chrome.storage.local.get('pmCheckedAt');
      if (Date.now() - pmCheckedAt > 50 * 60000) { await chrome.storage.local.set({ pmCheckedAt: Date.now() }); await syncSentPms().catch((e) => log(`PM check: ${e.message}`, 'error')); }
    }
    if (alarm.name === BUMP_ALARM) await checkServiceBumps().catch((e) => log(`bump check: ${e.message}`, 'error'));
  } catch (e) {
    await log(`${alarm.name}: ${e.message}`, 'error');
  }
}));

// ------------------------------------------------------------------- feed

/**
 * BHW's direct-message page with the recipient filled in.
 *
 * `?to=` and nothing else, because that is the exact URL a person gets from
 * clicking "Start conversation" on a member's profile. A `&title=` on the end
 * is not something a human ever produces, so it stands out in the address bar
 * and in whatever the forum logs. The subject is typed into the form by the
 * content script instead, which leaves no trace in the URL.
 *
 * Form-encoded, so spaces are '+', not %20:
 *   https://www.blackhatworld.com/direct-messages/add?to=digital+value
 */
export function dmUrl(author) {
  const form = (v) => encodeURIComponent(v || '').replace(/%20/g, '+');
  return 'https://www.blackhatworld.com/direct-messages/add?to=' + form(author);
}

/**
 * Claude-written bullets for a batch of leads, keyed by threadId.
 * Never throws and never blocks a poll: any failure returns {} and the reply
 * falls back to the built-in specifics rules.
 */
/**
 * Read the thread page for each lead and hang the buyer's post and the replies
 * already on it onto the lead.
 *
 * Without this Claude sees a title and, if the feed bothered to carry one, a
 * description - and a lead found on a listing page has neither. "Crypto
 * Runner" came back as multi-chain wallet operations because the title was the
 * entire brief. The replies come along too: they are the other freelancers
 * bidding for the same job, so they show what the job really is and what has
 * already been promised.
 *
 * Never throws and never blocks a poll: a thread that cannot be read just
 * leaves the lead as it was.
 */
export async function withThreads(leads, cfg) {
  if (cfg.readThreads === false || !leads.length) return leads;
  const max = Number(cfg.maxThreadReads) > 0 ? Number(cfg.maxThreadReads) : leads.length;
  const delayMs = Math.max(0, Number(cfg.secondsBetweenThreadReads ?? 2) * 1000);
  let got;
  if (cfg.readMode === 'feeds') got = await fetchThreads(leads, { max, delayMs }).catch(() => ({}));
  else {
    got = await readThreadsInTabs(leads, { max, gapMs: Math.max(2, Number(cfg.threadReadGapSeconds) || 8) * 1000 }).catch(() => ({}));
    if (got.__blocked) { await wall(got.__blocked); delete got.__blocked; }
  }
  const read = Object.keys(got).length;
  if (read) {
    const rivals = Object.values(got).reduce((n, t) => n + (t.replies?.length || 0), 0);
    await log(`read ${read} thread(s) for the full post${rivals ? ` and ${rivals} reply/replies already on them` : ''}`);
  }
  // 1.34.0: a page that showed no breadcrumb does not wipe the board the list page showed (the PM check re-reads anyway);
  // a page that shows a DIFFERENT board always wins.
  return leads.map((l) => { const g = got[l.threadId]; return g ? { ...l, ...g, forum: g.forum || l.forum || '', forumNode: g.forumNode || l.forumNode || '' } : l; });
}

/**
 * Claude not answering is invisible from the phone: the draft still arrives,
 * it is just the generic one, and auto mode quietly sends nothing. So it is
 * said, once an hour at most, with the reason Anthropic gave.
 */
async function claudeNotice(cfg, n, note) {
  if (!cfg.telegramChatId) return;
  const { claudeNoticeAt = 0, claudeNoticeWhy = '' } = await chrome.storage.local.get(['claudeNoticeAt', 'claudeNoticeWhy']);
  if (claudeNoticeWhy === note && Date.now() - claudeNoticeAt < 3600000) return;
  await chrome.storage.local.set({ claudeNoticeAt: Date.now(), claudeNoticeWhy: note });
  await telegram.say(cfg.telegramChatId,
    `🤖 Claude did not write the lines for ${n} thread(s).\nReason: ${note}\n\n`
    + 'Those drafts are the generic built-in ones, and auto mode will not send them. '
    + 'Send "test claude" to check the key, or "credits" for the money side.');
}

/** One thread as Claude is given it. */
function claudePayload(l) {
  return {
    threadId: String(l.threadId),
    title: l.title,
    snippet: String(l.snippet || '').slice(0, 800),
    body: String(l.body || '').slice(0, 1500),
    replies: (l.replies || []).slice(0, 4).map((r) => ({ text: String(r.text || '').slice(0, 300) })),
    // Worked out locally and free: what the thread already promises, and the
    // part of the buyer's ask nobody has answered.
    rivalBrief: rivalBrief(l.body || l.snippet || '', l.replies || []),
    category: l.category || ''
  };
}

/**
 * Settings → "Check the output": the same real thread through each prompt,
 * side by side, with the PM each would send and the rules checked. A preview
 * only - nothing is stored on the lead, nothing is sent. Costs one Claude call
 * per prompt, counted in the day's spend like any other.
 */
export async function previewPrompts(threadId, variants) {
  const cfg = await getConfig();
  let lead = (await getLeads()).find((l) => String(l.threadId) === String(threadId));
  if (!lead) return { error: 'that thread is no longer in the list' };
  if (!String(lead.body || '').trim()) {
    const [read] = await withThreads([lead], cfg).catch(() => []);
    if (read?.body) { lead = { ...lead, ...read }; await updateLead(lead.threadId, { body: read.body, replies: read.replies || [] }); }
  }
  const out = [];
  for (const v of (variants || []).slice(0, 4)) {
    const { specifics, note } = await writeSpecifics([claudePayload(lead)], { ...cfg, aiSpecifics: true, claudeWriting: v.text || '' });
    const spec = specifics[String(lead.threadId)];
    if (!spec) { out.push({ id: v.id, label: v.label, error: note || 'Claude gave no usable answer' }); continue; }
    const e = enrich(lead, { ...cfg, dmStyle: v.dmStyle ?? cfg.dmStyle }, lead.status, spec);
    out.push({ id: v.id, label: v.label, dmStyle: v.dmStyle ?? cfg.dmStyle, tips: spec.tips, pm: spec.pm, why: spec.why, offer: spec.offer, question: spec.question,
      dm: e.dm, publicReply: e.draft, problems: [...checkLines(spec.tips), ...((e.dmLint?.errors) || [])] });
  }
  return { thread: { title: lead.title, author: lead.author, url: lead.url, read: !!String(lead.body || '').trim() }, results: out };
}

/**
 * ✍️ Draft with Claude, for a thread on another forum: two technical lines and
 * one question, written from the post and the replies already there. Only on
 * request; kept on the lead (claudeReply) and reused while the thread has no
 * new replies, so a second press is free. Fills the answer box - posting is
 * still your tap.
 */
export async function draftThreadReply(threadId, { force = false } = {}) {
  const cfg = await getConfig();
  let lead = (await getLeads()).find((l) => String(l.threadId) === String(threadId));
  if (!lead) return { error: 'that thread is no longer in the list' };
  if (!String(lead.body || '').trim()) {
    const got = await readThreadTab(lead.url).catch(() => ({ body: '', replies: [] }));
    if (got.body || got.replies?.length) {
      lead = { ...lead, body: got.body || lead.body, replies: got.replies?.length ? got.replies : (lead.replies || []) };
      await updateLead(lead.threadId, { body: lead.body, replies: lead.replies });
    }
  }
  const nReplies = (lead.replies || []).length;
  const kept = lead.claudeReply;
  // v2: drafts from the first prompt (which lectured instead of answering the ask) are never reused.
  if (!force && kept?.text && kept.v === 2 && kept.replies === nReplies) return { text: kept.text, problems: kept.problems || [], asked: kept.asked || '', cached: true, cost: 0 };
  const a = await askClaude(REPLY_SYSTEM, replyPrompt(lead, cfg.brief), { maxTokens: 320, timeoutMs: 45000 });
  const r = composeReply(a.text);
  if (r.error) return { error: r.error, cost: a.cost };
  const lint = lintDraft(r.text, cfg.compliance);
  const problems = [...r.problems, ...lint.errors];
  await updateLead(lead.threadId, { claudeReply: { v: 2, text: r.text, asked: r.asked, problems, replies: nReplies, at: new Date().toISOString(), cost: a.cost } });
  await log(`Claude drafted a public reply for "${String(lead.title).slice(0, 60)}" ($${(a.cost || 0).toFixed(4)}) - waiting for your tap`);
  return { text: r.text, problems, asked: r.asked, cost: a.cost, read: !!String(lead.body || '').trim(), replies: nReplies };
}

export async function specificsFor(leads, cfg, { force = false } = {}) {
  if (!cfg.aiSpecifics || !leads.length) return { specifics: {}, note: '' };

  // Claude is only asked when there is an upgrade in it. A lead whose post and
  // whose competition have not changed since its lines were written would come
  // back with the same answer, so asking again is money for nothing.
  const wanted = force ? leads.map((l) => ({ l, why: 'asked for directly' }))
                       : leads.map((l) => ({ l, why: upgradeReason(l) })).filter((x) => x.why);
  const skipped = leads.length - wanted.length;
  if (!wanted.length) {
    if (skipped) await log(`Claude not needed: ${skipped} draft(s) already answer the thread as it stands`);
    return { specifics: {}, note: '' };
  }

  const payload = wanted.map(({ l }) => claudePayload(l));
  const { specifics, note } = await writeSpecifics(payload, cfg);
  const n = Object.keys(specifics).length;
  if (n) {
    const why = wanted.slice(0, 3).map((x) => x.why).join('; ');
    await log(`Claude wrote specifics for ${n}/${wanted.length} lead(s) (${why})`
      + (skipped ? `; ${skipped} skipped, nothing new to say` : ''));
  } else if (note) {
    await log(`Claude stood down (${note}); using built-in rules`);
    await claudeNotice(cfg, wanted.length, note).catch(() => {});
  }
  return { specifics, note };
}

/**
 * Re-render every stored draft from the current templates.
 *
 * A lead keeps the text it was written with, so changing a template changes
 * nothing already in the database until this runs. That is why an old sign-off
 * kept appearing long after it had been deleted from the code, and why this now
 * runs by itself whenever the templates change, not only on a button.
 *
 * withAi also fills in Claude lines for leads found before a key was added -
 * and redoes the ones written before the thread itself was being read. A draft
 * written from the title alone is the one that answers the wrong job, so it is
 * worth paying for again; a draft that already had the post to work from is
 * left alone.
 */
export async function rebuildDrafts({ withAi = false, syncApproved = true } = {}) {
  const cfg = await getConfig();
  const leads = await getLeads();
  // Thread leads from the watched forums are yours to write, never templated.
  const open = (l) => !['POSTED', 'SKIPPED'].includes(l.status) && l.kind !== 'thread';
  const candidates = leads.filter(open);

  let aiCount = 0, readCount = 0, missing = [];
  const answered = new Set();
  let lastStandDownNote = '';
  if (withAi && cfg.aiSpecifics && candidates.length) {
    // Read the threads FIRST, then decide whether Claude is worth calling.
    //
    // The order matters. Reading is a request to a forum you are already
    // signed in to and costs nothing; the Claude call is the expensive part,
    // and it is the only thing worth gating. Gating on the stored copy instead
    // would mean a new reply on a thread could never be noticed, because
    // noticing it is exactly what the read is for.
    for (let i = 0; i < candidates.length; i += 8) {
      const batch = await withThreads(candidates.slice(i, i + 8), cfg);
      for (const b of batch) {
        if (!b.body && !b.replies?.length) continue;
        readCount++;
        await updateLead(b.threadId, { body: b.body || '', replies: b.replies || [] });
        const lead = leads.find((l) => String(l.threadId) === String(b.threadId));
        if (lead) { lead.body = b.body; lead.replies = b.replies; }
      }
      // Now the gate, on what the thread actually says today.
      const worth = batch.filter((b) => upgradeReason(b));
      missing = missing.concat(worth);
      if (!worth.length) continue;

      const { specifics: fresh, note } = await specificsFor(worth, cfg);
      if (note) lastStandDownNote = note;
      for (const [id, parts] of Object.entries(fresh)) {
        const from = worth.find((b) => String(b.threadId) === String(id));
        const aiFrom = from ? sourceOf(from) : undefined;
        await updateLead(id, { aiSpecifics: parts, aiFrom, draftedBy: 'claude', draftedByNote: '' });
        const lead = leads.find((l) => String(l.threadId) === String(id));
        if (lead) { lead.aiSpecifics = parts; lead.aiFrom = aiFrom; lead.draftedBy = 'claude'; lead.draftedByNote = ''; }
        aiCount++;
        answered.add(String(id));
      }
      if (!Object.keys(fresh).length) break;        // stood down; stop asking
    }

    // Anything worth re-asking that did NOT get a fresh answer this round -
    // budget, a bad key, a network error - keeps running on the built-in
    // rules. A lead with no earlier real answer either is generic from here
    // on, and the card has to say so rather than reading like a real one.
    for (const b of missing) {
      const id = String(b.threadId);
      if (answered.has(id)) continue;
      const lead = leads.find((l) => String(l.threadId) === id);
      if (lead?.aiSpecifics?.tips?.length || lead?.aiSpecifics?.length) continue;   // an earlier real answer stands
      const patch = { draftedBy: 'rules', draftedByNote: lastStandDownNote || 'Claude did not write this one' };
      await updateLead(id, patch);
      if (lead) Object.assign(lead, patch);
    }
  }

  let n = 0;
  for (const l of leads) {
    const draft = renderReply(l, cfg);
    const dm = renderDm(l, cfg);
    if (draft === l.draft && dm === l.dm) continue;
    const dmTitle = renderDmTitle(l, cfg);
    const patch = {
      draft, dm, dmTitle, dmUrl: dmUrl(l.author),
      lint: lintDraft(draft, cfg.compliance), dmLint: lintDraft(dm, cfg.compliance)
    };
    patch.card = buildCard({ ...l, ...patch });

    // A lead already on your phone: only touch the frozen, approved text when
    // the caller explicitly asked for that (the "Rewrite drafts" button). This
    // is what went wrong before - refreshIfTemplatesChanged calls this
    // automatically on every reload, and every release this week changed the
    // template wording, so every reload silently re-approved every announced
    // lead's text to whatever the NEW wording was. The Telegram edit that was
    // supposed to keep the card in step could fail without anyone noticing -
    // Telegram will not edit a message older than 48 hours, and the failure
    // was swallowed - and even when it worked, an edited message is easy to
    // miss if you already read it. Either way the card kept showing what you
    // approved, dmApproved silently became something else, and days later you
    // sent text you had never seen. draft/dm (the CANDIDATE, shown on the
    // dashboard) still update on every path; only the FROZEN copy is gated.
    if (syncApproved && l.tgSentAt && l.tgCards && cfg.telegramChatId) {
      const fresh = { ...l, ...patch };
      let synced = true;
      for (const [kind, id] of [['PM', l.tgCards?.PM], ['reply', l.tgCards?.['public reply']]]) {
        if (!id) continue;
        const ok = await telegram.refreshCard(cfg.telegramChatId, id, fresh, kind, cfg).catch(() => false);
        if (!ok) synced = false;
      }
      if (synced) {
        patch.dmApproved = plain(dm);
        patch.draftApproved = plain(draft);
      } else {
        // The card on the phone could not be updated - most likely the 48-hour
        // edit window has passed. Leaving the approved text as it was keeps
        // "what is shown" and "what is sent" agreeing; it is stale, not wrong.
        await log(`could not update the Telegram card for "${l.title}" - it may be past `
          + 'the 48h edit window. Re-send it to get the new wording, or it will '
          + 'send with the text already approved.', 'error');
      }
    }
    await updateLead(l.threadId, patch);
    n++;
  }
  if (n || aiCount) await log(`rewrote ${n} draft(s)`
    + (readCount ? `, after reading ${readCount} thread(s)` : '')
    + (aiCount ? `, ${aiCount} with fresh Claude lines` : ''));
  return { ok: true, updated: n, ai: aiCount, read: readCount, pending: missing.length - aiCount };
}

/**
 * Everything derived from a matched thread: public reply, PM draft, lint,
 * Telegram card.
 *
 * draftedByNote - the reason Claude did not answer this round (e.g. "daily
 * limit reached"), when the caller knows one - has to arrive BEFORE the card
 * is built below, not be patched onto the lead afterward: the card is built
 * here, once, and a field added after this returns never reaches it.
 */
export function enrich(m, cfg, status, aiSpecifics, draftedByNote) {
  setCardZone(cfg);                    // the card's times use the same zone
  // Claude returns { tips, question, offer }; older rows hold a bare array.
  const hasAi = !!(aiSpecifics?.tips?.length || aiSpecifics?.length);
  if (hasAi) m = { ...m, aiSpecifics };
  const draft = renderReply(m, cfg);
  const dm = renderDm(m, cfg);
  const dmTitle = renderDmTitle(m, cfg);
  const lead = {
    ...m, draft, dm, dmTitle, dmUrl: dmUrl(m.author),
    lint: lintDraft(draft, cfg.compliance),
    dmLint: lintDraft(dm, cfg.compliance),
    // Whether the technical lines above are Claude's own reading of the
    // thread, or the built-in rules' generic fallback - shown on the card
    // (see telegram-card.js) so a generic draft is never mistaken for a real
    // answer.
    draftedBy: hasAi ? 'claude' : 'rules',
    draftedByNote: hasAi ? '' : (draftedByNote || ''),
    status, foundAt: new Date().toISOString()
  };
  lead.card = buildCard(lead);
  return lead;
}

/**
 * One check: new threads, then your message list.
 *
 * Both halves, in that order, wherever a check is triggered - the alarm and the
 * button alike. It is a wrapper rather than a few lines at the end of pollFeed
 * because pollFeed returns early in several places (disabled, first run, no new
 * threads) and the message list has to be read on all of them: "nothing new on
 * the forum" says nothing about what you sent from your phone since.
 *
 * The sweep never fails a check. An unreadable list leaves the leads as they
 * are and logs why.
 */
/**
 * Sweep every lead not yet posted or PM'd against the current exclude rules,
 * and clear out any that now match - marked SKIPPED, exactly like tapping
 * Skip yourself. Catches two cases pollFeed's own filter cannot: a thread
 * already recorded before you added it (or its author) to the exclude list,
 * and one recorded before sticky detection existed. Runs every check, so
 * adding an id with the "exclude" command clears it out on the next poll
 * rather than only for future threads.
 */
export async function settleExcludedLeads(cfg) {
  const leads = await getLeads();
  let n = 0;
  for (const l of leads) {
    if (['POSTED', 'SKIPPED', 'EXPIRED'].includes(l.status) || l.pmSent) continue;
    if (!isExcludedThread(l, cfg)) continue;
    await updateLead(l.threadId, { status: 'SKIPPED', decidedAt: new Date().toISOString() });
    n++;
  }
  if (n) await log(`${n} mod/rules thread(s) cleared from the queue (excluded by rule)`);
  return { settled: n };
}

const cfg0OtherOff = (cfg) => cfg.otherSourcesOn === false;   // 1.26.2: fewer page loads from one IP
export async function runCheck() {
  await fillEssentials().catch(() => []);
  // Asleep: a member is not reading the forum at 3am. Nothing is fetched or
  // opened; taps from Telegram are still honoured by their own alarm.
  const cfgS = await getConfig();
  if (cfgS.sleepEnabled && night.inWindow(cfgS, cfgS.sleepStart, cfgS.sleepEnd)) {
    await logOnce('asleep', `asleep until ${cfgS.sleepEnd} (${cfgS.timezone || 'local time'}) - no BHW reads; change it under Settings if you want`, 'info', 180);
    return { skipped: 'asleep', until: cfgS.sleepEnd };
  }
  await clearLogOnce('asleep');
  // The two halves are independent, so neither may take the other down with
  // it. A forum that will not load says nothing about your message list, and
  // the list is what keeps the table honest about what has already been sent.
  let r, failed;
  // 1.29.2: the quick check already reads HAF every 3 min - reading it again here was a second page load for nothing.
  const quickOn = cfgS.hafQuick !== false && cfgS.readMode !== 'feeds';
  try { r = quickOn ? { skipped: 'quick check reads HAF' } : await pollFeed(); }
  catch (e) { failed = e.message; await log(`feed check: ${e.message}`, 'error'); }

  // The watched forums and the site-wide feed, after HAF so HAF keeps its own.
  let sources;
  try { sources = cfg0OtherOff(cfgS) ? { skipped: 'other sources off' } : await pollSources(); }
  catch (e) { sources = { error: e.message }; await log(`sources check: ${e.message}`, 'error'); }

  const cfg0 = await getConfig();
  await settleExcludedLeads(cfg0).catch((e) => log(`exclude sweep: ${e.message}`, 'error'));

  // On every path, including the quiet ones. pollFeed returns early when
  // nothing is new, and that is exactly when a backlog from a busy poll needs
  // draining - waiting for the next new thread to carry it along could be
  // hours, or never.
  const told = await announceNew(cfg0).catch((e) => ({ error: e.message }));

  // Your message list, but not on every check: it is one more page load, and
  // nothing on it changes faster than you send PMs.
  const { pmCheckedAt = 0 } = await chrome.storage.local.get('pmCheckedAt');
  const pmEvery = Math.max(1, Number(cfg0.pmCheckMinutes) || 15) * 60000;
  let pms = { skipped: 'not due' };
  if (Date.now() - pmCheckedAt >= pmEvery) {
    await chrome.storage.local.set({ pmCheckedAt: Date.now() });
    pms = await syncSentPms().catch(async (e) => {
      await log(`PM check: ${e.message}`, 'error');
      return { error: e.message };
    });
  }
  mobileSoon();
  return { ...(r || {}), ...(failed ? { error: failed } : {}), sources, told, pms };
}

/**
 * Send whatever has not reached Telegram yet, newest first.
 *
 * Reads the table rather than taking a list, which is what makes it correct on
 * every path. Only a handful go per poll - a quiet burst rather than a flood -
 * and a thread is only "new" once, so the ones that did not fit used to wait
 * for a re-find that never comes. Worse, they were stamped as announced
 * anyway: a poll that found 33 threads sent six and silenced twenty-seven, with
 * nothing anywhere saying so. Now only what actually went is stamped, and the
 * rest are still here to be picked up next time.
 *
 * Decided leads are skipped: something you have already posted, skipped or let
 * expire does not need announcing days later.
 */
/**
 * Draw a line under everything already in the table, once.
 *
 * The "announced" stamp only started existing in v0.78, so every lead found
 * before it looks as though it has never been sent. The backlog then works
 * through the whole table six at a time - which is old threads arriving on
 * your phone for days, most of which were sent to you when they were new.
 *
 * Runs once, on the first start after this version. Anything already here is
 * treated as dealt with; only threads found from now on can be announced.
 */
const LINE_KEY = 'announcedBaseline';

export async function settleOldLeads() {
  const { [LINE_KEY]: done } = await chrome.storage.local.get(LINE_KEY);
  if (done) return { already: true };

  const leads = await getLeads();
  let n = 0;
  for (const l of leads) {
    if (l.tgSentAt) continue;
    await updateLead(l.threadId, { tgSentAt: BASELINE });
    n++;
  }
  await chrome.storage.local.set({ [LINE_KEY]: new Date().toISOString() });
  if (n) await log(`${n} lead(s) already in the table will not be re-sent to Telegram; `
    + 'only threads found from now on are announced');
  return { settled: n };
}

/**
 * Today, in one line: what went out, what failed, what is left.
 *
 * Appended to every outcome on your phone, because "Posted." on its own tells
 * you the tap worked and nothing about where you are. Reads the same counters
 * the dashboard meters use, so the two can never disagree.
 */
/** 1.31: the LOCAL date of a timestamp (an ISO string's first 10 characters are the UTC date). */
const localDay = (t) => { if (!t) return ''; const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-CA'); };
export async function todayLine(cfg) {
  const r = await getRateState();
  const leads = await getLeads();
  const day = new Date().toLocaleDateString('en-CA');
  const on = (t) => localDay(t) === day;   // 1.31: your local date, not UTC (00:00-07:00 Bangkok counted as yesterday)

  const failed = leads.filter((l) => on(l.pmSentAt || l.decidedAt) && (l.pmError || l.error)).length;
  const waiting = leads.filter((l) => !SILENT_STATUSES.includes(l.status) && !l.pmSent).length;
  const cap = (used, max) => (Number(max) > 0 ? `${used}/${max}` : String(used));

  return `📊 Today: ${cap(r.count || 0, cfg.maxPostsPerDay)} replies · `
    + `${cap(r.dmCount || 0, cfg.maxDmsPerDay)} PMs`
    + (failed ? ` · ${failed} failed` : '')
    + ` · ${waiting} still to do`;
}

/**
 * The fuller picture, on request. Send "status" to the bot.
 *
 * Everything the dashboard shows, for when you are not at the machine - which
 * is most of the time if you are working from the phone.
 */
export async function statusReport(cfg) {
  const r = await getRateState();
  const leads = await getLeads();
  const day = new Date().toLocaleDateString('en-CA');
  const on = (t) => localDay(t) === day;   // 1.31: your local date, not UTC (00:00-07:00 Bangkok counted as yesterday)

  const foundToday = leads.filter((l) => on(l.foundAt)).length;
  const postedToday = leads.filter((l) => l.status === 'POSTED' && on(l.decidedAt || l.postedAt)).length;
  const pmToday = leads.filter((l) => l.pmSent && on(l.pmSentAt)).length;
  const failed = leads.filter((l) => l.pmError || l.error).slice(0, 5);
  const todo = leads.filter((l) => !SILENT_STATUSES.includes(l.status) && !l.pmSent);
  const hb = await tapsHeartbeat();
  const beat = hb ? Math.round((Date.now() - hb.at) / 1000) : null;

  // Whether an old-thread repeat is even possible on this install. The stamp
  // that stops it (tgSentAt) only exists from v0.78 - an install still running
  // an older build has none of this, and no amount of auditing the current
  // code proves anything about what an older build is doing. This is the one
  // line that tells the two apart without guessing.
  const running = chrome.runtime.getManifest().version;
  const { announcedBaseline } = await chrome.storage.local.get('announcedBaseline');
  const { queued, stale } = queueCounts(leads, cfg);

  // Anything actually mid-send right now - the same lock sendDm sets and
  // checks against a second tap. status answers "is something happening"
  // without needing to find the right card and read its button.
  const inFlight = leads.filter((l) => l.pmSending && Date.now() - l.pmSending < PM_LOCK_MS);
  const autoQueue = auto.pending(leads);

  // A generic draft was quietly indistinguishable from a real one until the
  // card itself started saying so (see telegram-card.js). Whether that has
  // actually been happening today belongs in the one place you check daily,
  // not only on the card you happened to still be looking at.
  const ai = cfg.aiSpecifics ? await aiStatus().catch(() => null) : null;
  const genericToday = leads.filter((l) => on(l.foundAt) && l.draftedByNote).length;

  // Sent and skipped, split by who decided: you, or auto mode. Local dates,
  // so "today" is your day and not UTC's.
  const today = (t) => !!t && new Date(t).toLocaleDateString('en-CA') === day;
  const haf = leads.filter((l) => l.kind !== 'thread');
  const other = leads.filter((l) => l.kind === 'thread');
  const autoSent = haf.filter((l) => today(l.autoSentAt));
  const pmSentToday = leads.filter((l) => l.pmSent && today(l.pmSentAt));
  const repliesToday = leads.filter((l) => l.status === 'POSTED' && today(l.decidedAt || l.foundAt));
  const skippedByYou = leads.filter((l) => l.status === 'SKIPPED' && today(l.decidedAt));
  const skippedByAuto = haf.filter((l) => l.autoSendBlocked && !l.pmSent && today(l.foundAt));
  const heldByYou = haf.filter((l) => l.autoSendHeld && !l.pmSent && today(l.foundAt));
  const whyAuto = {};
  for (const l of skippedByAuto) { const k = String(l.autoSendBlocked).replace(/\s*\(.*$/, '').replace(/:.*$/, ''); whyAuto[k] = (whyAuto[k] || 0) + 1; }
  const hours = Number(cfg.threadMaxAgeHours) || 48;
  const recent = (l) => new Date((l.bump && l.bumpedAt) || l.postedAt || l.foundAt || 0).getTime() >= Date.now() - hours * 3600000;
  const waitingOther = other.filter((l) => !SILENT_STATUSES.includes(l.status) && recent(l));
  const waitingHaf = haf.filter((l) => !SILENT_STATUSES.includes(l.status) && !l.pmSent && recent(l));
  const idx = await indexStats().catch(() => ({ size: 0, bumped: 0 }));
  const bank = await bankStats().catch(() => ({ threads: 0, replies: 0 }));

  const lines = [
    `📊 <b>Today</b>`,
    `Running v${running}`,
    `Found: ${foundToday} · Replies posted: ${postedToday} · PMs sent: ${pmToday}`,
    '',
    '<b>✉️ Sent today</b>',
    `PMs: ${pmSentToday.length} (${autoSent.length} by auto mode, ${Math.max(0, pmSentToday.length - autoSent.length)} by your tap)`,
    `Public replies: ${repliesToday.length} (${repliesToday.filter((l) => l.kind === 'thread').length} on other forums, ${repliesToday.filter((l) => l.kind !== 'thread').length} on HAF) - always by your tap`,
    '',
    '<b>⏭ Skipped today</b>',
    `By you: ${skippedByYou.length} · Held by you: ${heldByYou.length}`,
    `By auto mode: ${skippedByAuto.length}` + (skippedByAuto.length ? ' - waiting for you' : ''),
    ...Object.entries(whyAuto).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `   • ${n} × ${escHtml(k)}`),
    '',
    '<b>🧭 Waiting</b>',
    `HAF: ${waitingHaf.length} · Other forums: ${waitingOther.length} (${waitingOther.filter((l) => l.bump).length} bumped) - last ${hours}h, send "next 5"`,
    `Found today on other forums: ${other.filter((l) => today(l.foundAt)).length} · Index: ${idx.size} threads · Bank: ${bank.threads} threads`,
    await checkLine(cfg),
    '',
    '<b>⚙️ System</b>',
    `BHW pages this hour: ${await readsLastHour()} of ${PAGES_PER_HOUR} max · checks today: ${await wallsToday()}`,
    `Copies: ${describeOwner(await ownership().catch(() => null))}`,
    `Account: ${cfg.boundAccount ? `tied to ${escHtml(cfg.boundAccount)}` : 'not tied (Settings → This copy works for BHW account)'}${(await loginMismatch(cfg)) ? ' - ⚠️ ' + escHtml(await loginMismatch(cfg)) : ''}`
      + ((await conflictMinutes()) ? ` · 🚨 another program was reading this bot ${await conflictMinutes()} min ago` : ''),
    `Telegram shows: ${cfg.telegramOtherSources ? 'Hire a Freelancer + other forums' : 'Hire a Freelancer only (other forums muted - "others on")'}`,
    `Caps: ${r.count || 0}/${cfg.maxPostsPerDay || '∞'} replies · ${r.dmCount || 0}/${cfg.maxDmsPerDay || '∞'} PMs`,
    `Telegram queue: ${queued} waiting to be announced, ${stale} held back as too old`
      + (announcedBaseline ? '' : ' — baseline not yet set, old leads may still announce'),
    `Still to do: ${todo.length}`,
    `⚡ Auto mode: ${cfg.autoMode ? 'ON' : 'off'}`
      + (cfg.autoMode && autoQueue.length ? ` — ${autoQueue.length} counting down` : '')
      + ` · ${leads.filter((l) => l.autoSentAt && String(new Date(l.autoSentAt).toLocaleDateString('en-CA')) === day).length} PM(s) auto-sent today (send "auto" for detail)`,
    ...(ai ? claudeLines(ai, genericToday) : [cfg.aiSpecifics ? '🤖 Claude: status unavailable' : '🤖 Claude: off — every draft is the built-in generic rules']),
    inFlight.length
      ? `⏳ Right now: ${inFlight.map((l) => `"${String(l.title).slice(0, 30)}" `
          + `(${Math.round((Date.now() - l.pmSending) / 1000)}s)`).join(', ')}`
      : '⏳ Right now: nothing in progress',
    '',
    beat == null ? '⚠️ The tap checker has never run - Chrome may not be running.'
      : beat < 120 ? `✅ Connected (checked ${beat}s ago)`
      : `⚠️ Last checked ${Math.round(beat / 60)} min ago - Chrome may not be running.`
  ];

  if (failed.length) {
    lines.push('', `❌ <b>${failed.length} with errors</b>`);
    for (const l of failed) {
      lines.push(`· ${String(l.title || l.threadId).slice(0, 45)} — ${String(l.pmError || l.error).slice(0, 70)}`);
    }
  }
  return lines.join('\n');
}

/**
 * Everything not yet struck through, resent as real cards. "pending",
 * "todo", or "missed" to the bot - defaults to the last 24 hours, since old
 * leads from days ago kept surfacing otherwise, which is the opposite of
 * "what did I just miss". "pending 6" narrows it further, "pending 48"
 * widens it, and "pending 0" is the explicit way back to the whole table.
 *
 * Matches the dashboard's own definition of "unstruck" exactly - not
 * POSTED, not SKIPPED, not EXPIRED, and no PM sent - which deliberately
 * includes a History-labelled (BACKFILL) lead. Those are excluded from the
 * AUTOMATIC queue on purpose (they are not news), but an audit you asked for
 * by name is a different thing: the point is catching whatever slipped
 * through, wherever it is sitting - unless you narrowed the window yourself.
 *
 * Capped higher than the automatic announce batch (6) since this is a batch
 * you explicitly asked for right now, not an unprompted buzz - but still
 * capped, so one request cannot flood the chat with the whole table.
 */
const PENDING_BATCH = 8;

export async function sendPending(cfg, hours = 24, { only = '' } = {}) {
  if (!cfg.telegramChatId) return { skipped: 'off' };

  const leads = await getLeads();
  const windowMs = Math.max(0, Number(hours) || 0) * 3600000;
  const cutoff = windowMs ? Date.now() - windowMs : 0;
  // Measured from the THREAD's own post date, not foundAt (when we happened
  // to record it) - the exact bug already fixed once for the announce queue
  // in announce.js's isTooOld. foundAt is "did we only just notice it", which
  // a backfilled or re-swept lead can satisfy while the thread itself is
  // days old; postedAt is "is this actually recent", which is what a 24h
  // window is supposed to mean. Falls back to foundAt only when postedAt
  // was never recorded at all.
  const ageOf = (l) => new Date(l.postedAt || l.foundAt || 0).getTime();
  const unstruck = leads
    .filter((l) => !['POSTED', 'SKIPPED', 'EXPIRED'].includes(l.status) && !l.pmSent
                 && (!only || (only === 'haf' ? l.kind !== 'thread' : l.kind === 'thread'))
                 && (only || cfg.telegramOtherSources || l.kind !== 'thread')
                 && String(l.threadId) !== 'sample'
                 && (!cutoff || ageOf(l) >= cutoff))
    .sort((a, b) => ageOf(b) - ageOf(a));

  const windowLabel = windowMs ? ` from the last ${hours}h` : '';
  if (!unstruck.length) {
    await telegram.say(cfg.telegramChatId, `✅ Nothing pending${windowLabel} — everything is posted, PM'd, or skipped.`);
    return { pending: 0 };
  }

  const batch = unstruck.slice(0, PENDING_BATCH);
  try {
    const t = await telegram.sendLeads(batch, cfg, { max: PENDING_BATCH });
    // Same freeze as announceNew: what this card shows is what a tap will
    // send, whether this is the first time or the fifth.
    for (const id of t.sentIds || []) {
      const shown = t.approved?.[String(id)] || {};
      await updateLead(id, {
        tgSentAt: new Date().toISOString(), tgCards: t.cards?.[String(id)],
        dmApproved: shown.dm || '', draftApproved: shown.draft || ''
      });
    }
    const left = unstruck.length - (t.sentIds?.length || 0);
    await telegram.say(cfg.telegramChatId,
      `📋 ${t.sentIds?.length || 0} pending lead(s)${windowLabel} sent above — tap to act, or Skip to clear it.`
      + (left > 0 ? ` ${left} more waiting — send "pending${hours ? ' ' + hours : ''}" again for the next batch.` : ''));
    await log(`sent ${t.sentIds?.length || 0} pending lead(s)${windowLabel} to Telegram on request`
      + (left > 0 ? `, ${left} more waiting` : ''));
    return { pending: unstruck.length, sent: t.sentIds?.length || 0, left };
  } catch (e) {
    await telegram.say(cfg.telegramChatId, `❌ Could not send them: ${e.message}`);
    await log(`pending command failed: ${e.message}`, 'error');
    return { pending: unstruck.length, error: e.message };
  }
}

/**
 * The recap. "today" to the bot: exactly what went out today, with links,
 * rather than the counts alone that "status" gives - for when you want to
 * check what was actually said, not just how many.
 */
export async function sendToday(cfg) {
  if (!cfg.telegramChatId) return { skipped: 'off' };

  const leads = await getLeads();
  const day = new Date().toLocaleDateString('en-CA');
  const on = (t) => localDay(t) === day;   // 1.31: your local date, not UTC (00:00-07:00 Bangkok counted as yesterday)

  const posted = leads.filter((l) => l.status === 'POSTED' && on(l.decidedAt || l.postedAt))
    .sort((a, b) => new Date(b.decidedAt || 0) - new Date(a.decidedAt || 0));
  const pmd = leads.filter((l) => l.pmSent && on(l.pmSentAt))
    .sort((a, b) => new Date(b.pmSentAt || 0) - new Date(a.pmSentAt || 0));

  if (!posted.length && !pmd.length) {
    await telegram.say(cfg.telegramChatId, '📭 Nothing sent yet today.');
    return { posted: 0, pmd: 0 };
  }

  const lines = [`📬 <b>Today</b> — ${posted.length} repl${posted.length === 1 ? 'y' : 'ies'} posted, `
    + `${pmd.length} PM${pmd.length === 1 ? '' : 's'} sent`];
  if (posted.length) {
    lines.push('', '🚀 <b>Replies</b>');
    for (const l of posted.slice(0, 20)) lines.push(`· ${String(l.title || l.threadId).slice(0, 50)}`
      + (l.postUrl ? `\n  ${l.postUrl}` : ''));
  }
  if (pmd.length) {
    lines.push('', '✉️ <b>PMs</b>');
    for (const l of pmd.slice(0, 20)) lines.push(`· ${String(l.title || l.threadId).slice(0, 50)}`
      + (l.pmUrl ? `\n  ${l.pmUrl}` : ''));
  }
  await telegram.say(cfg.telegramChatId, lines.join('\n'), { html: true });
  return { posted: posted.length, pmd: pmd.length };
}

/**
 * The trend. "digest" (or "digest 14") to the bot: found/posted/PM'd per day
 * over the last N days (7 by default), so a slow week shows up as a shape
 * rather than something you have to notice yourself.
 */
export async function sendDigest(cfg, days = 7) {
  if (!cfg.telegramChatId) return { skipped: 'off' };
  const n = Math.min(30, Math.max(1, Number(days) || 7));

  const leads = await getLeads();
  const key = (t) => t ? new Date(t).toLocaleDateString('en-CA') : null;
  const order = Array.from({ length: n }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (n - 1 - i));
    return d.toLocaleDateString('en-CA');
  });
  const byDay = Object.fromEntries(order.map((d) => [d, { found: 0, posted: 0, pm: 0 }]));

  for (const l of leads) {
    const f = key(l.foundAt); if (f && byDay[f]) byDay[f].found++;
    if (l.status === 'POSTED') { const p = key(l.decidedAt || l.postedAt); if (p && byDay[p]) byDay[p].posted++; }
    if (l.pmSent) { const m = key(l.pmSentAt); if (m && byDay[m]) byDay[m].pm++; }
  }

  const totals = order.reduce((acc, d) => ({
    found: acc.found + byDay[d].found, posted: acc.posted + byDay[d].posted, pm: acc.pm + byDay[d].pm
  }), { found: 0, posted: 0, pm: 0 });

  const lines = [
    `📈 <b>Last ${n} day${n === 1 ? '' : 's'}</b>`,
    `Found ${totals.found} · Posted ${totals.posted} · PMs ${totals.pm}`, ''
  ];
  for (const d of order) {
    const b = byDay[d];
    lines.push(`${d}: ${b.found} found · ${b.posted} posted · ${b.pm} PM${b.pm === 1 ? '' : 's'}`);
  }
  await telegram.say(cfg.telegramChatId, lines.join('\n'), { html: true });
  return { days: n, ...totals };
}

// ---------------------------------------------------------- service threads
//
// A short, fixed list of threads YOU run (your own "SEO services" / "social
// accounts" / etc. listing) - separate from everything above, which watches
// OTHER people's buyer threads. There is no keyword matching here: you add a
// thread by hand with "track", because there is nothing to discover.
//
// Nothing here posts to BHW by itself. A due thread gets a suggested update
// on Telegram; you post it yourself and tell the bot "bumped <label>" so the
// clock resets. See src/services.js for the actual 24h/72h cadence rule.
const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function findServiceThread(cfg, label) {
  const needle = String(label || '').trim().toLowerCase();
  if (!needle) return null;
  return (cfg.serviceThreads || []).find((t) =>
    String(t.id).toLowerCase() === needle || String(t.label || '').toLowerCase() === needle);
}

export async function trackServiceThread(cfg, url, label) {
  const id = threadIdFromUrl(url);
  if (!id) return { ok: false, error: 'Could not find a thread id in that URL.' };
  const threads = (cfg.serviceThreads || []).filter((t) => String(t.id) !== String(id));
  const clean = String(label || '').trim() || `thread ${id}`;
  threads.push({ id: String(id), url: String(url), label: clean });
  await setConfig({ serviceThreads: threads });
  return { ok: true, id: String(id), label: clean };
}

// Matches multiple thread links pasted in one go, however they're separated
// (new lines, spaces, a numbered list) - the box on the Settings page, not
// Telegram, because reading each thread's real title needs your logged-in
// session, which only the extension itself has.
const BHW_URL = /https?:\/\/(?:www\.)?blackhatworld\.com\/[^\s"'<>]+/gi;

export async function batchTrackServiceThreads(cfg, rawText) {
  const seen = new Set();
  const urls = [];
  for (const raw of String(rawText || '').match(BHW_URL) || []) {
    // Strip a "jump to this post" fragment - a link copied straight off BHW's
    // own share button carries one, and threadIdFromUrl only recognises a
    // thread id sitting at the end of the URL.
    const url = raw.split('#')[0];
    const id = threadIdFromUrl(url);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    urls.push({ url, id });
  }
  if (!urls.length) return { added: [], already: [], noTitle: [] };

  const threads = [...(cfg.serviceThreads || [])];
  const added = [], already = [], noTitle = [];
  for (const { url, id } of urls) {
    const existing = threads.find((t) => String(t.id) === id);
    if (existing) { already.push({ id, url, label: existing.label }); continue; }
    const title = await fetchThreadTitle(url);
    const label = title || `thread ${id}`;
    if (!title) noTitle.push({ id, url });
    threads.push({ id, url, label });
    added.push({ id, url, label });
    // One at a time, with a pause - this reads as a signed-in account
    // browsing its own threads, not a scraper firing off a burst.
    if (urls.length > 1) await new Promise((r) => setTimeout(r, 1200));
  }
  if (added.length) await setConfig({ serviceThreads: threads });
  return { added, already, noTitle };
}

export async function untrackServiceThread(cfg, label) {
  const found = findServiceThread(cfg, label);
  if (!found) return { removed: false };
  await setConfig({ serviceThreads: (cfg.serviceThreads || []).filter((t) => t !== found) });
  return { removed: true, thread: found };
}

/** "bumped <label>" - you posted the update yourself; reset the clock. */
export async function markBumped(cfg, label) {
  const found = findServiceThread(cfg, label);
  if (!found) return { marked: false };
  const threads = (cfg.serviceThreads || []).map((t) => t !== found ? t : {
    ...t, lastBumpedAt: new Date().toISOString(), lastBumpKind: 'promo', bumpNotifiedAt: ''
  });
  await setConfig({ serviceThreads: threads });
  return { marked: true, thread: found };
}

function pickBumpText(cfg) {
  const templates = cfg.bumpTemplates?.length ? cfg.bumpTemplates : DEFAULT_CONFIG.bumpTemplates;
  return spin(templates[Math.floor(Math.random() * templates.length)] || '');
}

/** Suggested wording for one tracked thread, on request, any time. Read-only:
 * never touches bumpNotifiedAt or the eligibility clock, unlike the
 * due-reminder. Shared by the Telegram "idea <label>" command and the
 * service-threads page's own "Get idea" button. */
export function bumpIdeaFor(cfg, label) {
  const found = findServiceThread(cfg, label);
  if (!found) return { ok: false };
  return { ok: true, thread: found, text: pickBumpText(cfg) };
}

/** "idea <label>" - the Telegram side of bumpIdeaFor. */
export async function sendBumpIdea(cfg, label) {
  if (!cfg.telegramChatId) return { skipped: 'off' };
  const r = bumpIdeaFor(cfg, label);
  if (!r.ok) {
    await telegram.say(cfg.telegramChatId, `No service thread called "${escHtml(label)}". Send "services" to see what's tracked.`, { html: true });
    return { ok: false };
  }
  const { thread: found, text } = r;
  await telegram.say(cfg.telegramChatId,
    `💡 Suggested update for <b>${escHtml(found.label || found.id)}</b>:\n\n<pre>${escHtml(text)}</pre>\n\n`
    + (found.url ? `<a href="${escHtml(found.url)}">Open thread</a>\n\n` : '')
    + `This is just wording, not a reminder - post it whenever you like, then send "bumped ${escHtml(found.label || found.id)}" if you do.`,
    { html: true });
  return { ok: true, thread: found };
}

export async function sendServicesStatus(cfg) {
  if (!cfg.telegramChatId) return { skipped: 'off' };
  const threads = cfg.serviceThreads || [];
  if (!threads.length) {
    await telegram.say(cfg.telegramChatId,
      'No service threads tracked yet. Send "track <thread url> <label>" to add one.');
    return { tracked: 0 };
  }
  const lines = [`🧵 <b>Your service threads</b>`];
  for (const t of threads) {
    const status = services.isBumpEligible(t) ? '🔔 eligible now' : `⏳ eligible in ${services.hoursUntilEligible(t)}h`;
    lines.push(`· <b>${escHtml(t.label || t.id)}</b> — ${status}`
      + (t.url ? `\n  <a href="${escHtml(t.url)}">${escHtml(t.url)}</a>` : ''));
  }
  await telegram.say(cfg.telegramChatId, lines.join('\n'), { html: true });
  return { tracked: threads.length };
}

/**
 * Runs on the 30-minute bump alarm. Held to your configured peak-traffic
 * window rather than firing the moment a thread is technically eligible - a
 * bump landing while buyers are actually browsing is worth more than one
 * fired at 3am and buried by morning.
 */
export async function checkServiceBumps() {
  const cfg = await getConfig();
  const threads = cfg.serviceThreads || [];
  if (!threads.length || !cfg.telegramChatId) return { skipped: 'off' };

  // Learn real traffic on every check, whether or not anything is due - the
  // sample is only useful if it keeps arriving on a schedule, not only when
  // there happens to be a thread to bump. Never fails the check: a missed
  // reading is one lost data point, not a broken poll.
  const counts = null;   // 1.32.4: no background read of BHW's online page (a bare request, the kind Cloudflare flags) - the manual window decides
  if (counts) await addTrafficSample(counts);
  const learned = traffic.isHighTrafficNow(await getTrafficSamples(), cfg);
  // Once there is enough real data, use it; until then, the manually
  // configured window (Options -> Your service threads) is the fallback.
  const isPeak = learned.ready ? learned.high : services.isPeakHours(cfg);
  if (!isPeak) return { skipped: 'outside peak hours', learned: learned.ready };

  const due = services.newlyDue(threads);
  if (!due.length) return { due: 0 };

  for (const t of due) {
    const text = pickBumpText(cfg);
    await telegram.say(cfg.telegramChatId,
      `🔔 <b>${escHtml(t.label || t.id)}</b> is due to bump.\n\n`
      + `Suggested update (tap to copy, post it yourself on BHW):\n<pre>${escHtml(text)}</pre>\n\n`
      + (t.url ? `<a href="${escHtml(t.url)}">Open thread</a>\n\n` : '')
      + `Once posted, send "bumped ${escHtml(t.label || t.id)}" so the timer resets.`,
      { html: true });
  }
  const dueIds = new Set(due.map((t) => t.id));
  const next = threads.map((t) => dueIds.has(t.id) ? { ...t, bumpNotifiedAt: new Date().toISOString() } : t);
  await setConfig({ serviceThreads: next });
  await log(`${due.length} service thread(s) due to bump — sent to Telegram`);
  return { due: due.length };
}

/** "traffic" - the live BHW online count, and what the learned pattern says about right now. */
export async function sendTrafficStatus(cfg) {
  if (!cfg.telegramChatId) return { skipped: 'off' };
  const counts = await traffic.fetchOnlineCounts();
  const samples = await getTrafficSamples();
  const learned = traffic.isHighTrafficNow(samples, cfg);

  const lines = [`📶 <b>BHW traffic</b>`];
  lines.push(counts
    ? `Right now: ${counts.members} members online (${counts.total} total visitors)`
    : 'Could not read the online count just now.');
  lines.push(learned.ready
    ? `This hour is usually <b>${learned.high ? 'busier' : 'quieter'}</b> than average`
      + (learned.hourAvg != null ? ` (${Math.round(learned.hourAvg)} vs ${Math.round(learned.dayAvg)} members typically)` : '')
      + ` — learned from ${learned.samples} readings.`
    : `Still learning — ${learned.samples}/${traffic.MIN_SAMPLES} readings so far. `
      + `Using your manual peak-hours window (${cfg.servicesPeakStartHour ?? 9}–${cfg.servicesPeakEndHour ?? 22}) until then.`);
  await telegram.say(cfg.telegramChatId, lines.join('\n'), { html: true });
  return { counts, learned };
}

export async function announceNew(cfg) {
  if (!cfg.telegramEnabled || !cfg.telegramChatId) return { skipped: 'off' };

  // The whole "is this new" rule lives in announce.js now, as one pure
  // function proven against the bug history in its own test file - not
  // re-derived here from status/age/tgSentAt separately, which is what let
  // three near-identical copies of this rule drift out of sync with each
  // other over the last dozen releases.
  // Other sources reach the phone only if you asked for them to.
  const all = (await getLeads()).filter((l) => cfg.telegramOtherSources || l.kind !== 'thread');
  const { send: waiting, stale } = selectQueue(all, cfg);

  // Too old to announce is a decision, not a maybe - stamp them so they are
  // never reconsidered, rather than re-checking the same rows every poll.
  for (const l of stale) await updateLead(l.threadId, { tgSentAt: TOO_OLD });
  if (stale.length) await log(`${stale.length} older thread(s) left off Telegram - they are on the dashboard`);

  if (!waiting.length) return { waiting: 0, stale: stale.length };

  try {
    const t = await telegram.sendLeads(waiting, cfg);
    // ONLY what actually went.
    for (const id of t.sentIds || []) {
      const shown = t.approved?.[String(id)] || {};
      await updateLead(id, {
        tgSentAt: new Date().toISOString(), tgCards: t.cards?.[String(id)],
        // Frozen: this is what goes to the buyer, whatever happens to the lead
        // afterwards.
        dmApproved: shown.dm || '', draftApproved: shown.draft || ''
      });
    }
    const left = waiting.length - (t.sentIds?.length || 0);
    if (t.error) await log(`Telegram: ${t.sent}/${waiting.length} lead(s), ${t.parts} message(s). Failed - ${t.error}`, 'error');
    else if (t.sent) await log(`Telegram: ${t.sent} lead(s) as ${t.parts} message(s)`
      + (left > 0 ? `, ${left} waiting for the next check` : ''));
    return { waiting: waiting.length, sent: t.sent, left };
  } catch (e) {
    // The leads are saved, so nothing is lost - they are still unstamped and
    // will be tried again on the next check.
    await log(`Telegram failed: ${e.message}`, 'error');
    return { waiting: waiting.length, error: e.message };
  }
}


// ---------------------------------------------------------------- v1.1: more sources

/** A lead from a watched forum or the site-wide feed. Public reply only; no draft until you give it one. */
export function enrichThread(item, cfg, { source, bump = false, bumpedAt = null, words = [], bumpWanted = false } = {}) {
  setCardZone(cfg);
  const lead = {
    ...item, kind: 'thread', source: source.key, sourceLabel: source.label,
    intent: intentOf(`${item.title}\n${item.snippet || ''}`),
    watchWords: words.map((w) => w.word), bump, bumpedAt, bumpWanted,
    score: 0, category: source.kind === 'forum' ? 'forum' : 'site', categoryLabel: source.label,
    allCategories: [], matched: words.map((w) => w.word), budget: '', budgetAmount: 0,
    draft: item.draft || '', dm: '', dmTitle: '', dmUrl: '',
    lint: lintDraft(item.draft || '', cfg.compliance), dmLint: null,
    draftedBy: 'you', draftedByNote: '',
    status: 'SENT', foundAt: new Date().toISOString()
  };
  lead.card = buildThreadCard(lead);
  return lead;
}

async function hasIndexed(sourceKey) {
  return Object.values(await getIndex()).some((e) => e.source === sourceKey);
}

function sourceLabelOf(cfg, key) {
  if (!key || key === 'haf') return 'Hire a Freelancer';
  return sourcesOf(cfg).find((s) => s.key === key)?.label || (key === SITE_KEY ? 'Site-wide' : key);
}

/**
 * The watched forums and the site-wide feed, once per check.
 *
 * Runs after the HAF poll so a HAF thread - which the site-wide feed also
 * carries - is already marked seen and stays with its own flow. Every item
 * goes into the search index; only the ones that pass become leads: any new
 * thread on a watched forum, a site-wide thread hitting a watch word, and a
 * bump where you asked for bump alerts. Sales threads never do.
 */
const WALL_KEY = 'sourcesBackoffUntil';
const WALL_STRIKES_KEY = 'sourcesBackoffStrikes';
const WALL_BASE_MS = 30 * 60000;
// A fixed 30-minute pause, forever, is asking a rate limiter that is already
// annoyed with you to be annoyed with you again every half hour, indefinitely
// - the opposite of what a backoff is for. Each wall hit while the last one
// never actually cleared doubles the pause, up to 4 hours; one clean read
// resets it to 30 minutes for next time (see clearWallNotice).
const WALL_MAX_MS = 4 * 3600000;
/** Is BHW currently refusing us? Both readers sit out while it is. */
// ---- 1.33.2 cool-down (owner 22 Dec: "don't scrape or do anything ... until i say auto ON it must wait for
// everything, even HAF"). Nothing touches BHW while it runs: no reads, no PMs, no tabs, auto mode off. Starts by
// itself once when this version first runs and has NO end time: only "auto on" (or "cool off") ends it.
export const COOL_KEY = 'coolUntil';
export async function cooling() {
  const { [COOL_KEY]: until = 0 } = await chrome.storage.local.get(COOL_KEY);
  return Date.now() < until ? until : 0;
}
const coolWhen = (t, cfg) => t - Date.now() > 365 * 86400000 ? 'you send auto on' : coolWhen2(t, cfg);
const coolWhen2 = (t, cfg) => new Date(t).toLocaleString('en-GB', { timeZone: zoneOf(cfg), day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
async function startCool(cfg, hours, { say = true } = {}) {
  const until = hours ? Date.now() + hours * 3600000 : Date.now() + 10 * 365 * 86400000;   // 0 = until you say auto on
  await chrome.storage.local.set({ [COOL_KEY]: until });
  await setConfig({ autoMode: false }).catch(() => {});
  for (const l of (await getLeads()).filter((x) => x.autoSendAt && !x.pmSent)) await updateLead(l.threadId, { autoSendAt: 0, autoSendBlocked: 'cool-down: nothing is sent' });
  await log(`cool-down: nothing touches BHW until ${coolWhen(until, cfg)}`);
  if (say && cfg.telegramChatId) await telegram.say(cfg.telegramChatId, `🧊 <b>Everything is on hold.</b>\nNo BHW reading, no PMs (HAF and Want to Buy too), no tabs${hours ? ` until <b>${coolWhen(until, cfg)}</b>` : ''}. Auto mode is off and nothing queued will send.\nSend <b>auto on</b> when you want it all back.`).catch(() => {});
  return until;
}
async function coolStartOnce(cfg) {
  const { coolAuto1332 } = await chrome.storage.local.get('coolAuto1332');
  if (coolAuto1332) return;
  await chrome.storage.local.set({ coolAuto1332: Date.now() });
  await startCool(cfg, 0);
}
/** "cool", "cool 48h", "cool off" - '' if the text is not one of them. */
async function takeCool(text, cfg) {
  const m = String(text || '').trim().toLowerCase().match(/^\/?cool(?:\s*down)?(?:\s+(off|stop|end|status|(\d{1,3})\s*h(?:ours?|rs?)?))?$/);
  if (!m) return false;
  if (/off|stop|end/.test(m[1] || '')) {
    await chrome.storage.local.remove(COOL_KEY);
    await log('cool-down ended by hand');
    await telegram.say(cfg.telegramChatId, '✅ Hold ended. Reading starts again at the normal slow pace. Auto mode stays off until you send auto on.').catch(() => {});
    return true;
  }
  if (m[1] === 'status' || (!m[1] && await cooling())) {
    const u = await cooling();
    await telegram.say(cfg.telegramChatId, u ? `🧊 On hold until <b>${coolWhen(u, cfg)}</b>. Send <b>auto on</b> to start again.` : 'Nothing is on hold. Send <b>cool</b> to hold everything.').catch(() => {});
    return true;
  }
  await startCool(cfg, Math.min(168, Number(m[2]) || 0));
  return true;
}
export const __coolForTest = { cooling, startCool, takeCool: (t, cfg) => takeCool(t, cfg), coolStartOnce };

async function walled() {
  const { [WALL_KEY]: until = 0 } = await chrome.storage.local.get(WALL_KEY);
  return Date.now() < until ? until : 0;
}
/** Your IP changed, or you just want to try: forget the wall. */
async function clearWall() {
  await chrome.storage.local.remove([WALL_KEY, WALL_STRIKES_KEY]);
  await log('BHW pause cleared by hand - reading again');
}

/**
 * A problem that starts, may keep going, and eventually clears - told once
 * on Telegram when it starts, repeated no more than hourly while it
 * continues, and confirmed once when it stops. Three different ways HAF used
 * to go silent for days with nothing but a local log line nobody was
 * reading - a BHW wall, Claude failing to draft, the feed poll itself not
 * running - all follow this exact shape, so they share one implementation.
 */
async function watch(cfg, key, isBad, badMsg, goodMsg) {
  const noteKey = `watch_${key}`;
  const { [noteKey]: startedAt } = await chrome.storage.local.get(noteKey);
  if (isBad) {
    if (!startedAt) {
      await chrome.storage.local.set({ [noteKey]: Date.now() });
      await log(badMsg, 'error');
      if (cfg.telegramChatId) await telegram.say(cfg.telegramChatId, `⚠️ ${badMsg}`);
    } else if (Date.now() - startedAt > 3600000) {
      await chrome.storage.local.set({ [noteKey]: Date.now() });
      if (cfg.telegramChatId) await telegram.say(cfg.telegramChatId,
        `⚠️ Still going, since ${new Date(startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: ${badMsg}`);
    }
    return true;
  }
  if (startedAt) {
    await chrome.storage.local.remove(noteKey);
    if (cfg.telegramChatId) await telegram.say(cfg.telegramChatId, `✅ ${goodMsg}`);
  }
  return false;
}

/** BHW showed a wall (429 / Cloudflare). Back off, longer each time it recurs
 * without a clean read in between; asking again at full strength is what
 * makes a rate limiter stay angry longer. */
async function wall(why) {
  // 1.29.3: a fixed 10-minute pause, then ONE HAF page as the re-check. It used to double (30 min, 1 h, 2 h, 4 h)
  // plus an hour at the slow pace - hours of silence after a check that had long cleared.
  const { [WALL_STRIKES_KEY]: strikes = 0, [WALL_KEY]: was = 0 } = await chrome.storage.local.get([WALL_STRIKES_KEY, WALL_KEY]);
  if (Date.now() < was) return;   // already paused: a second reader meeting the same check changes nothing
  // 1.32.5: the 10-minute re-check loaded a BHW page every 10 minutes WHILE the check was up - a robot knocking on a
  // locked door, which keeps the check on. Now 15 min, then 30, 60, 120 (resets after a clean read), and after it
  // clears HAF stays at the slow pace for 2 hours.
  const ms = wallWaitMs(strikes);
  const until = Date.now() + ms;
  const day = new Date().toLocaleDateString('en-CA');
  const { wallDay = {} } = await chrome.storage.local.get('wallDay');
  const today = wallDay.day === day ? (wallDay.n || 0) + 1 : 1;
  await chrome.storage.local.set({ [WALL_KEY]: until, [WALL_STRIKES_KEY]: strikes + 1, hafSlowUntil: until + 2 * 3600000, wallDay: { day, n: today } });
  const pagesHour = await readsLastHour();
  await log(`${why} - pausing every BHW read for ${Math.round(ms / 60000)} min, re-checking with one page at ${hhmm(until)} (check #${today} today, ${pagesHour} BHW pages in the last hour)`, 'error');
  const cfg = await getConfig();
  const tick = /tick|human/i.test(why);
  await watch(cfg, 'bhwWall', true,
    `BlackHatWorld showed its check (${why}). Check #${today} today; ${pagesHour} BHW pages in the last hour. Everything is paused for ${Math.round(ms / 60000)} min (next try ${hhmm(until)}) and I tell you the moment it clears.`
    + (tick ? ' It wants a human tick: on the server, open the BHW tab I left open in Chrome and tick the box - I notice within a minute, no need to send anything.' : ''), '');
  // Still blocked after 3 re-checks (30 min): say once what usually fixes it.
  if (strikes + 1 === 3 && cfg.telegramChatId) await telegram.say(cfg.telegramChatId, '⚠️ BHW\'s check has not cleared after 3 tries. It usually needs a human tick: on the SERVER (not your phone) open Chrome, go to the BHW tab I left open, and tick the box. I notice within a minute and resume by myself, slowly.');
}
const WALL_STEPS_MIN = [15, 30, 60, 120];
async function wallsToday() { const { wallDay = {} } = await chrome.storage.local.get('wallDay'); return wallDay.day === new Date().toLocaleDateString('en-CA') ? (wallDay.n || 0) : 0; }
export const wallWaitMs = (strikes = 0) => WALL_STEPS_MIN[Math.min(Math.max(0, strikes | 0), WALL_STEPS_MIN.length - 1)] * 60000;
const hhmm = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * 1.29.3: while paused, look at the check tab readInTab left open (no new page load). When it shows BHW again -
 * you ticked the box, or the check passed by itself - reading resumes at once and Telegram says so.
 */
export async function wallTabTick() {
  const { bhwCheckTab: id = 0 } = await chrome.storage.local.get('bhwCheckTab');
  if (!id) return { skipped: 'no check tab' };
  let still = null;
  try { const [p] = await chrome.scripting.executeScript({ target: { tabId: id }, func: isChallengePage }); still = p ? p.result === true : null; }
  catch { await chrome.storage.local.remove('bhwCheckTab'); return { skipped: 'tab gone' }; }
  if (still !== false) return { still: true };
  let bhw = false;
  try { const [q] = await chrome.scripting.executeScript({ target: { tabId: id }, func: () => !!document.querySelector('.p-pageWrapper, .p-body, .p-header') }); bhw = !!(q && q.result); } catch { /* navigating */ }
  if (!bhw) return { still: true };
  await chrome.storage.local.remove(['bhwCheckTab', WALL_KEY, WALL_STRIKES_KEY, RADAR_WALL_KEY]);
  await chrome.storage.local.set({ hafSlowUntil: Date.now() + 2 * 3600000 });   // 1.32.5: slow for 2 h after a check
  try { await chrome.tabs.remove(id); } catch { /* already closed */ }
  await log('BHW check cleared in its tab - reading again');
  await watch(await getConfig(), 'bhwWall', false, '', 'BHW\'s check is cleared - reading again now.');
  return { cleared: true };
}
/** A read just succeeded - the backoff resets to its shortest length for next
 * time, and if a wall was announced, say it's over. */
async function clearWallNotice(cfg) {
  await chrome.storage.local.remove(WALL_STRIKES_KEY);
  { const { bhwCheckTab: id = 0 } = await chrome.storage.local.get('bhwCheckTab'); if (id) { await chrome.storage.local.remove('bhwCheckTab'); try { await chrome.tabs.remove(id); } catch { /* gone */ } } }
  await watch(cfg, 'bhwWall', false, '', 'BlackHatWorld reads are back to normal.');
}

// --- 1.19: HAF comes first -------------------------------------------------------------
// Radar, the new-thread watch and Traffic keep their OWN pause: a wall they
// meet never stops HAF's reads (HAF's own wall still stops them, to be safe).
const RADAR_WALL_KEY = 'radarBackoffUntil';
async function radarPaused() {
  const until = await walled(); if (until) return until;
  const { [RADAR_WALL_KEY]: mine = 0 } = await chrome.storage.local.get(RADAR_WALL_KEY);
  return Date.now() < mine ? mine : 0;
}
async function radarWall(why) {
  await chrome.storage.local.set({ [RADAR_WALL_KEY]: Date.now() + 30 * 60000 });   // 1.29.3: 30 min (was 2 h); on request only anyway
  await log(`${why} - searches pause for 30 minutes (HAF keeps reading)`, 'error');
}
// While HAF is sending a PM or posting, the side readers wait: no tab of theirs
// opens next to HAF's content script.
const HAF_BUSY_KEY = 'hafBusyUntil';
const hafBusy = async () => { const { [HAF_BUSY_KEY]: until = 0 } = await chrome.storage.local.get(HAF_BUSY_KEY); return Date.now() < until; };
const hafBusyOn = () => chrome.storage.local.set({ [HAF_BUSY_KEY]: Date.now() + 4 * 60000 });
const hafBusyOff = () => chrome.storage.local.remove(HAF_BUSY_KEY);
// Claude's daily budget is shared; HAF's screen must never find it empty because
// Radar spent it. The side modules stop using Claude once the day's remaining
// budget falls under the reserve.
const CLAUDE_RESERVE = 1.5;
async function radarClaudeOk() {
  try { const a = await aiStatus(); if (!a || !(Number(a.budget) > 0)) return { ok: true }; return a.remaining > CLAUDE_RESERVE ? { ok: true, remaining: a.remaining } : { ok: false, remaining: a.remaining }; }
  catch { return { ok: true }; }
}

const SWEEP_KEY = 'sourcesSweep';
const FULL_SWEEP_EVERY_MS = 20 * 60000;

// ---------------------------------------------------------------- Thread Lab

const LAB_KEY = 'labRun';
const LAB_HISTORY = 'labHistory';

/**
 * Start a Thread Lab run and return at once; the page follows it through
 * storage. It reads pages in real tabs at the usual pace, so it takes a few
 * minutes, and one run at a time is plenty.
 */
async function startLab(opts) {
  const { [LAB_KEY]: cur } = await chrome.storage.local.get(LAB_KEY);
  if (cur?.status === 'running' && Date.now() - (cur.startedAt || 0) < 15 * 60000) return { error: 'A run is already going - it finishes in a few minutes.' };
  const until = await walled();
  if (until) return { error: `BlackHatWorld showed a wall recently; reading resumes at ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` };
  const run = { status: 'running', startedAt: Date.now(), steps: [], opts };
  await chrome.storage.local.set({ [LAB_KEY]: run });
  alive(async () => {
    await jobStart('Thread Lab');
    const step = async (m) => { run.steps.push({ t: Date.now(), m }); await chrome.storage.local.set({ [LAB_KEY]: { ...run } }); };
    try {
      const gap = () => new Promise((r) => setTimeout(r, 4000 + Math.random() * 5000));
      const result = await (opts.mode === 'main' ? runLab : runReviewLab)(opts, {
        step,
        readThread: async (u) => { await gap(); return readThreadTab(u); },
        readListing: async (u, pages) => { await gap(); return readListingPages(u, pages, { gapMs: 6000 }); },
        ask: (system, user) => askClaude(system, user, { maxTokens: 8000, timeoutMs: 150000 })
      });
      const done = { ...run, status: 'done', finishedAt: Date.now(), result };
      const { [LAB_HISTORY]: hist = [] } = await chrome.storage.local.get(LAB_HISTORY);
      await chrome.storage.local.set({ [LAB_KEY]: done, [LAB_HISTORY]: [result, ...hist].slice(0, 10) });
      await log(`Thread Lab (${result.mode === 'review' ? 'review copies' : 'main thread'}): ${result.competitors.length} thread(s) studied for "${String(result.mine.title).slice(0, 60)}" ($${Number(result.cost || 0).toFixed(3)})${(result.problems || []).length ? ` - ${result.problems.length} check(s) to look at` : ''}`);
    } catch (e) {
      if (/blocked/i.test(e.message)) await wall(e.message);
      await chrome.storage.local.set({ [LAB_KEY]: { ...run, status: 'error', finishedAt: Date.now(), error: e.message, raw: e.raw || '' } });
      await log(`Thread Lab: ${e.message}`, 'error');
    } finally { await jobEnd(); }
  }).catch(() => {});
  return { started: true };
}

// ------------------------------------------------------------- Thread Studio
//
// Separate from HAF entirely: its own keys, nothing written to the leads,
// nothing sent or posted. Runs only when you press Run on its page.
const STUDIO_KEY = 'studioRun';
const STUDIO_RUNS = 'studioRuns';

async function startStudio(opts) {
  const niche = String(opts?.niche || '').trim();
  const rx = nicheRegex(niche);
  if (!rx) return { error: 'Type a niche or keyword first, for example casino or crypto ads.' };
  const { [STUDIO_KEY]: cur } = await chrome.storage.local.get(STUDIO_KEY);
  if (cur?.status === 'running' && Date.now() - (cur.startedAt || 0) < 10 * 60000) return { error: 'A Thread Studio run is already going - it finishes in a minute or two.' };
  const until = await walled();
  if (until) return { error: `BlackHatWorld showed a wall recently; reading resumes at ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` };
  const days = [30, 60, 90].includes(Number(opts.days)) ? Number(opts.days) : 90;
  const run = { status: 'running', startedAt: Date.now(), steps: [], opts: { niche, service: String(opts.service || '').slice(0, 800), days, name: String(opts.name || '').slice(0, 80) } };
  await chrome.storage.local.set({ [STUDIO_KEY]: run });
  alive(async () => {
    await jobStart('Thread Studio');
    const step = async (m) => { run.steps.push({ t: Date.now(), m }); await chrome.storage.local.set({ [STUDIO_KEY]: { ...run } }); };
    // A short human gap between the few page loads this makes: 2-4 seconds.
    const gap = () => new Promise((r) => setTimeout(r, 2000 + Math.random() * 2000));
    const discussion = new Set(STUDIO_SECTIONS.map((x) => x.name.toLowerCase()));
    try {
      let rows = [], how = '';
      // 1. BHW's own search, signed in: title-only, newest first and most replied.
      //    Two page loads, and every row carries a snippet of the post.
      const q = encodeURIComponent(niche);
      // XenForo answers either form; the first that returns rows is used for both orders.
      const forms = [
        (o) => `https://www.blackhatworld.com/search/search?keywords=${q}&c[title_only]=1&o=${o}`,
        (o) => `https://www.blackhatworld.com/search/?q=${q}&t=post&c[title_only]=1&o=${o}`
      ];
      let searchOk = false, form = null;
      for (const f of forms) {
        await gap();
        const page = await readSearchTab(f('date'));
        if (page.blocked) throw new Error(page.blocked);
        if (page.loggedIn && page.rows && page.rows.length) { form = f; rows.push(...page.rows); await step(`BHW search, newest: ${page.rows.length} result(s)`); break; }
        if (!page.loggedIn) break;
      }
      if (form) {
        await gap();
        const page = await readSearchTab(form('replies'));
        if (page.blocked) throw new Error(page.blocked);
        rows.push(...(page.rows || []));
        await step(`BHW search, most replied: ${(page.rows || []).length} result(s)`);
        rows = rows.filter((r) => discussion.has(String(r.forum || '').toLowerCase()));
        await step(`${rows.length} of them are in discussion sections`);
        searchOk = true;
      }
      if (searchOk) how = 'BHW search (title only), newest and most replied';
      else {
        // 2. Signed out: a short crawl of the busiest sections instead (about a minute).
        rows = [];
        await step('Not signed in to BHW in this Chrome, so search is unavailable - reading the main sections instead');
        for (const sec of STUDIO_SECTIONS.slice(0, 6)) {
          await gap();
          const page = await readListingTab(`${sec.url}?order=post_date&direction=desc`);
          if (page.blocked) throw new Error(page.blocked);
          rows.push(...(page.rows || []).filter((r) => !r.sticky).map((r) => ({ ...r, forum: sec.name })));
          await gap();
          const top = await readListingTab(`${sec.url}?order=reply_count&direction=desc`);
          if (top.blocked) throw new Error(top.blocked);
          rows.push(...(top.rows || []).filter((r) => !r.sticky).map((r) => ({ ...r, forum: sec.name })));
          await step(`${sec.name}: newest page + most-replied page`);
        }
        how = 'the newest and most-replied pages of the 6 main discussion sections (sign in to BHW for a fuller search)';
      }
      const { recent, viral } = pickThreads(rows, rx, { days });
      await step(`Found ${recent.length} recent (last ${days} days) and ${viral.length} older "${niche}" discussion threads out of ${rows.length} read`);
      if (!recent.length && !viral.length) throw new Error(`No "${niche}" discussion threads found - try a broader word`);
      // The snippets stand in for the opening posts: no thread is opened.
      const ops = [...recent.slice(0, 10), ...viral.slice(0, 4)].filter((r) => r.snippet).map((r) => ({ title: r.title, body: r.snippet }));
      await step('Claude is grouping the pains and drafting 8 threads (about a minute)');
      const user = studioPrompt({ niche, service: run.opts.service, recent, viral, ops });
      // A dropped connection to Anthropic is retried once: the research is already done and should not be lost to a blip.
      const ask = async (extra) => {
        const call = () => askClaude(STUDIO_SYSTEM, user + (extra || ''), { maxTokens: 16000, timeoutMs: 240000 });
        try { return await call(); }
        catch (e) {
          if (!/could not reach Anthropic|did not answer/i.test(e.message)) throw e;
          await step(`Claude did not answer (${e.message}) - trying once more`);
          await new Promise((r) => setTimeout(r, 5000));
          return call();
        }
      };
      let a = await ask();
      let plan;
      try { plan = parseStudio(a.text); }
      catch (e) {
        await step(`The first answer was not usable (${e.message}) - asking once more, shorter`);
        const b = await ask('\n\nReturn ONLY the JSON object, complete and valid. Keep each body under 150 words and each reply under 30 words.');
        plan = parseStudio(b.text); a = { ...b, cost: (a.cost || 0) + (b.cost || 0) };
      }
      const slim = (r) => ({ title: r.title, url: r.url, forum: r.forum, startedAt: r.startedAt, replies: r.replyCount, views: r.views ?? null });
      const result = { niche, service: run.opts.service, days, how, at: new Date().toISOString(), scanned: rows.length,
        recent: recent.slice(0, 40).map(slim), viral: viral.map(slim), pains: plan.pains, threads: plan.threads, cost: a.cost || 0,
        seconds: Math.round((Date.now() - run.startedAt) / 1000) };
      const { [STUDIO_RUNS]: runs = {} } = await chrome.storage.local.get(STUDIO_RUNS);
      // Every run is its own saved plan - a later run for the same niche never replaces it.
      const saved = addPlan(runs, result, { name: run.opts.name });
      await chrome.storage.local.set({ [STUDIO_KEY]: { ...run, status: 'done', finishedAt: Date.now(), key: saved.id }, [STUDIO_RUNS]: saved.plans });
      await log(`Thread Studio: "${niche}" - ${recent.length} recent + ${viral.length} older threads via ${how}, 8 threads drafted in ${result.seconds}s ($${Number(a.cost || 0).toFixed(3)})`);
    } catch (e) {
      if (/blocked/i.test(e.message)) await wall(e.message);
      await chrome.storage.local.set({ [STUDIO_KEY]: { ...run, status: 'error', finishedAt: Date.now(), error: e.message } });
      await log(`Thread Studio: ${e.message}`, 'error');
    } finally { await jobEnd(); }
  }).catch(() => {});
  return { started: true };
}

// --------------------------------------------------------------- BHW Traffic
//
// Separate from everything else: its own keys (pulseSamples, pulseCfg,
// pulseMeta), its own page, its own Telegram messages. Every 30 minutes, on the
// main system only, it opens BHW's "members online" page in a background tab
// and keeps the three counts. Nothing else is read, written or sent.
const PULSE_KEY = 'pulseSamples';
const PULSE_CFG = 'pulseCfg';
const PULSE_META = 'pulseMeta';

async function getPulse() {
  const o = await chrome.storage.local.get([PULSE_KEY, PULSE_CFG, PULSE_META]);
  return { samples: o[PULSE_KEY] || [], cfg: { on: true, dailyAt: 9, halfHour: false, ...(o[PULSE_CFG] || {}) }, meta: o[PULSE_META] || {} };
}
/** The line that closes Radar's messages (1.17): the latest reading and today so far. */
async function trafficLineNow() {
  try { const { samples } = await getPulse(); const cfg = await getConfig(); return pulse.trafficLine(samples, zoneOf(cfg), pulse.thresholds(samples)); } catch { return ''; }
}
const setPulseMeta = async (patch) => { const { meta } = await getPulse(); await chrome.storage.local.set({ [PULSE_META]: { ...meta, ...patch } }); };

/** One reading of BHW's online page, in a tab. Never throws into the tick. */
export async function pulseRead({ force = false } = {}) {
  if (await hafBusy()) return { skipped: 'haf' };
  const { samples, meta } = await getPulse();
  const now = Date.now();
  if (!force && meta.lastReadAt && now - meta.lastReadAt < pulse.EVERY_MS) return { skipped: 'not due' };
  if (meta.reading && now - meta.reading < 3 * 60000) return { skipped: 'busy' };
  if (await radarPaused()) return { skipped: 'wall' };
  await setPulseMeta({ reading: now });
  try {
    const r = await readInTab(pulse.ONLINE_URL, pulse.extractOnline);
    if (r.missing) { await setPulseMeta({ reading: 0, lastReadAt: now, lastError: `the online page had no counts (${String(r.sample || '').slice(0, 80)})` }); return { error: 'no counts' }; }
    const next = pulse.addSample(samples, r, now);
    await chrome.storage.local.set({ [PULSE_KEY]: next, [PULSE_META]: { ...(await getPulse()).meta, reading: 0, lastReadAt: now, lastError: '', last: { ts: now, ...r } } });
    return { ok: true, ...r };
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    await setPulseMeta({ reading: 0, lastReadAt: now, lastError: e.message });
    await log(`BHW traffic: ${e.message}`, 'error');
    return { error: e.message };
  }
}

/** The minute tick: a reading when due, the morning message, the Sunday grid. */
async function pulseTick() {
  const { cfg: pc } = await getPulse();
  if (!pc.on) return;
  const read = await pulseRead();
  const cfg = await getConfig();
  if (!cfg.telegramChatId || !(await telegram.hasToken())) return;
  const tz = zoneOf(cfg);
  const { samples, meta } = await getPulse();
  const p = pulse.partsOf(Date.now(), tz);
  // The count now and the whole day so far after every reading - off by default since 1.17 (it rides on Radar's messages instead); "online every" turns it on.
  if (read.ok && pc.halfHour === true) await telegram.say(cfg.telegramChatId, pulse.halfHourReport(samples, tz, pulse.thresholds(samples)), { html: true });
  if (p.hour >= (Number(pc.dailyAt) || 9) && meta.dailySent !== p.date && samples.length) {
    const thr = pulse.thresholds(samples);
    await telegram.say(cfg.telegramChatId, pulse.dailyReport(samples, pulse.shiftDate(p.date, -1), tz, thr), { html: true });
    await setPulseMeta({ dailySent: p.date });
    if (p.dow === 6 && meta.weeklySent !== pulse.weekStart(p.date)) {
      await telegram.say(cfg.telegramChatId, pulse.weeklyReport(samples, tz, thr), { html: true });
      await setPulseMeta({ weeklySent: pulse.weekStart(p.date) });
    }
  }
}

/** Tests only: the tick, without the rest of the minute's work. */
export const __pulseTickForTest = () => pulseTick();

/** "online", "online on" / "online off" / "online now". True when the message was for Traffic. */
async function pulseCommand(body, cfg) {
  // "traffic" alone stays HAF's own bump-timing report; this one answers to "online".
  const m = String(body || '').trim().match(/^\/?online\b\s*(on|off|now|quiet|every)?\s*[.!]?$/i);
  if (!m) return false;
  const verb = (m[1] || '').toLowerCase();
  if (verb === 'on' || verb === 'off') {
    const { cfg: pc } = await getPulse();
    await chrome.storage.local.set({ [PULSE_CFG]: { ...pc, on: verb === 'on' } });
    await telegram.say(cfg.telegramChatId, verb === 'on' ? '📈 BHW traffic is ON: a reading every 30 minutes, the day\'s report every morning, the week\'s grid on Sunday.' : '📈 BHW traffic is OFF. Send "online on" to start it again.');
    return true;
  }
  if (verb === 'quiet' || verb === 'every') {
    const { cfg: pc } = await getPulse();
    await chrome.storage.local.set({ [PULSE_CFG]: { ...pc, halfHour: verb === 'every' } });
    await telegram.say(cfg.telegramChatId, verb === 'every' ? '📈 The traffic message now comes after every half-hour reading.' : '📈 Half-hour traffic messages are off. Readings continue; the morning report and the Sunday grid still come. Send "online every" to turn them back on.');
    return true;
  }
  if (verb === 'now') await pulseRead({ force: true });
  const { samples } = await getPulse();
  await telegram.say(cfg.telegramChatId, pulse.todayReport(samples, zoneOf(cfg), pulse.thresholds(samples)), { html: true });
  return true;
}

// --------------------------------------------------------------- Reply Radar
//
// Separate from HAF entirely: its own keys (radar, radarCfg), nothing written
// to the leads, nothing typed or posted on BHW. Once an hour it reads the first
// page of eight discussion sections (never Hire a Freelancer or the
// Marketplace), picks the best three threads you have not answered, reads those
// three, has Claude say what is already there, and sends three cards.
const RADAR_KEY = 'radar';
const RADAR_CFG = 'radarCfg';

export async function getRadarCfg() {
  const { [RADAR_CFG]: c = {} } = await chrome.storage.local.get(RADAR_CFG);
  return { ...DEFAULT_RADAR_CFG, ...c, words: { ...RADAR_WORDS, ...(c.words || {}) }, muted: Array.isArray(c.muted) ? c.muted : [], families: c.families && typeof c.families === 'object' ? c.families : {} };
}
async function getRadar() { const { [RADAR_KEY]: st } = await chrome.storage.local.get(RADAR_KEY); return { ...radarEmpty(), ...(st || {}) }; }
const setRadar = (st) => chrome.storage.local.set({ [RADAR_KEY]: st });
/**
 * Save the state a run has been holding in memory WITHOUT losing what you did
 * meanwhile. A sweep holds its copy for two or three minutes while it reads
 * BHW; a tap on "I replied" in those minutes wrote to storage, and writing the
 * stale copy back brought the thread into the next batch. So: re-read, and
 * let the saved replied / hidden / counted / manual win over the in-memory ones.
 */
async function saveRadar(mem) {
  const { [RADAR_KEY]: saved } = await chrome.storage.local.get(RADAR_KEY);
  const cur = { ...radarEmpty(), ...(saved || {}) };
  const st = { ...mem, replied: { ...(mem.replied || {}), ...(cur.replied || {}) }, hidden: { ...(mem.hidden || {}), ...(cur.hidden || {}) },
    counted: { ...(mem.counted || {}), ...(cur.counted || {}) }, manual: cur.manual || mem.manual, queue: { ...(mem.queue || {}) },
    checked: { ...(mem.checked || {}), ...(cur.checked || {}) }, participated: { ...(mem.participated || {}), ...(cur.participated || {}) }, partAt: Math.max(Number(mem.partAt) || 0, Number(cur.partAt) || 0), partOk: mem.partOk ?? cur.partOk };
  for (const id of Object.keys(st.queue)) if (st.replied[id] || st.hidden[id] || st.participated[id]) delete st.queue[id];
  await setRadar(st);
  return st;
}

/** For the Radar page: settings, the queue and today's number. */
async function radarStatus() {
  const [cfg, st] = [await getRadarCfg(), await getRadar()];
  const blocks = (Array.isArray(cfg.blocks) && cfg.blocks.length ? cfg.blocks : DEFAULT_BLOCKS).map((b) => ({ ...b, boards: resolveBoards(b.boards, cfg.forumList || []).map((x) => ({ ...x, allowed: boardAllowed(x) })), lastRun: (st.blockRuns || {})[b.id] || 0 }));
  const fams = mergeFamilies(cfg.fams).map((f) => ({ ...f, lastRun: (st.famRuns || {})[f.id] || 0, held: ((st.held || {})[f.id] || []).length }));
  return { cfg, state: st, blocks, fams, today: countToday(st), defaults: { ...DEFAULT_RADAR_CFG, words: RADAR_WORDS, blocks: DEFAULT_BLOCKS }, sections: RADAR_SECTIONS.map((x) => x.name),
    nextAt: st.lastBatch?.at ? st.lastBatch.at + cfg.everyMinutes * 60000 : 0, wallUntil: await walled() };
}


/**
 * Is your username already in the thread? (1.20.1) The messages are built from
 * titles and board rows, which cannot tell. So the threads about to be SENT are
 * opened: page 1 and, when the thread has more pages, the last page (a 2-page
 * thread is read in full). Your name among the post authors = skipped, and
 * remembered. A thread nobody has replied to cannot hold a reply of yours, so
 * it is not opened. Each thread is checked once per change in its activity.
 */
async function mineInThreads(items, cfg, { fast = false, max = 12 } = {}) {
  const { bhwMe = '' } = await chrome.storage.local.get('bhwMe');
  const me = String(cfg.bhwUsername || bhwMe || cfg.boundAccount || '').trim().toLowerCase();
  const out = { keep: [], mine: [], unchecked: 0, reads: 0, me };
  if (!me) { out.keep = items.slice(); out.unchecked = items.length; return out; }
  const st = await getRadar();
  const checked = { ...(st.checked || {}) }; const newlyMine = {};
  const gap = () => (fast ? Promise.resolve() : new Promise((r) => setTimeout(r, 2500 + Math.random() * 2500)));
  for (const q of items) {
    const id = String(q.threadId); const act = ms(q.lastActivityAt); const rep = Number(q.replyCount) || 0;
    if (rep === 0) { out.keep.push(q); continue; }
    if (st.participated?.[id] || st.replied?.[id]) { out.mine.push(q); continue; }
    if (checked[id] && checked[id] >= act) { out.keep.push(q); continue; }
    if (out.reads >= max) { out.keep.push(q); out.unchecked++; continue; }
    try {
      const pagesIn = Math.max(1, Math.ceil((rep + 1) / 20));
      const urls = [q.url]; if (pagesIn > 1) urls.push(`${q.url}page-${pagesIn}`);
      let isMine = false;
      for (const u of urls) {
        const got = await readInTab(u, extractThread, fast ? { settleMs: 0 } : {});
        out.reads++;
        const authors = [got.firstAuthor, ...(got.replies || []).map((r) => r.author)].map((a) => String(a || '').trim().toLowerCase());
        if (authors.includes(me)) { isMine = true; break; }
        if (urls.length > 1 && u === urls[0]) await gap();
      }
      if (isMine) { newlyMine[id] = Date.now(); out.mine.push(q); } else { checked[id] = Math.max(act, Date.now()); out.keep.push(q); }
    } catch (e) {
      if (/blocked/i.test(e.message)) throw e;
      out.keep.push(q); out.unchecked++;                       // an odd page: not proof either way, the item stays
    }
    await gap();
  }
  const cur = await getRadar();
  const trimmed = Object.fromEntries(Object.entries(checked).sort((a, b) => b[1] - a[1]).slice(0, 4000));
  await setRadar({ ...cur, checked: trimmed, participated: { ...(cur.participated || {}), ...newlyMine } });
  return out;
}

/**
 * The threads you have posted in, read from BHW's own list (signed in): page 1
 * and 2, at most every 15 minutes, remembered for good (1.20). Radar's own taps
 * only knew what you told it; this also knows every reply you made by hand,
 * with someone else's reply after yours, or before Radar existed.
 */
export async function refreshParticipated({ fast = false } = {}) {
  const st0 = await getRadar();
  if (st0.partAt && Date.now() - st0.partAt < PARTICIPATED_EVERY_MS) return { cached: true, n: Object.keys(st0.participated || {}).length };
  const found = {}; let loggedIn = true;
  try {
    for (const pg of [1, 2]) {
      const page = await readInTab(pg === 1 ? PARTICIPATED_URL : `${PARTICIPATED_URL}?page=2`, extractRadarListing, fast ? { settleMs: 0 } : {});
      if (!page.loggedIn) { loggedIn = false; break; }
      if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
      for (const r of page.rows || []) if (r && r.threadId) found[String(r.threadId)] = Date.now();
      if (!(page.rows || []).length) break;
      if (!fast) await new Promise((r) => setTimeout(r, 2000 + Math.random() * 2000));
    }
  } catch (e) { if (/blocked/i.test(e.message)) throw e; /* an odd page: the old list stands */ }
  const cur = await getRadar();
  const merged = { ...(cur.participated || {}), ...found };
  const keep = Object.entries(merged).sort((a, b) => b[1] - a[1]).slice(0, 3000);
  await setRadar({ ...cur, participated: Object.fromEntries(keep), partAt: Date.now(), partOk: loggedIn && (Object.keys(found).length > 0 || cur.partOk === true) });
  return { n: keep.length, found: Object.keys(found).length, loggedIn };
}

/**
 * New threads, every 15 minutes (1.16): BHW's own "new threads" page, read once,
 * and only threads never shown before go out - with links, as one message.
 * Shares the "sent" memory with the hourly batch and "next", so nothing comes twice.
 */
/**
 * 1.23, once: Telegram carries HAF cards and the 10-minute new-threads list, nothing else. The families engine, blocks and
 * alerts are switched OFF (not removed: "families", "run casino", "notify me when..." bring any of them back). Your own
 * later choices are kept, because this runs exactly once.
 */
async function quietRadarOnce() {
  const { radarQuiet123 } = await chrome.storage.local.get('radarQuiet123');
  if (radarQuiet123) return;
  const { [RADAR_CFG]: c = {} } = await chrome.storage.local.get(RADAR_CFG);
  const blocks = Array.isArray(c.blocks) ? c.blocks.map((b) => ({ ...b, on: false })) : c.blocks;
  await chrome.storage.local.set({ [RADAR_CFG]: { ...c, familiesOn: false, alertsOn: false, newWatch: true, newAll: true, newEvery: 10, newMaxReplies: 10, ...(blocks ? { blocks } : {}) }, radarQuiet123: Date.now() });
  await log('1.23: Telegram now carries HAF cards and the 10-minute new-threads list only; families, blocks and alerts are off (send "families" or "notify me when ..." to use them again)');
}
export const __quietRadarOnceForTest = quietRadarOnce;

/** 1.28, once: no notifications except HAF / Want to Buy. Feed goes quiet (collector only), traffic counter, families, alerts, blocks, hunter off. */
async function quiet128Once() {
  const { quiet128 } = await chrome.storage.local.get('quiet128');
  if (quiet128) return;
  const { [RADAR_CFG]: c = {}, [PULSE_CFG]: pc = {} } = await chrome.storage.local.get([RADAR_CFG, PULSE_CFG]);
  const blocks = Array.isArray(c.blocks) ? c.blocks.map((b) => ({ ...b, on: false })) : c.blocks;
  await chrome.storage.local.set({ [RADAR_CFG]: { ...c, newQuiet: true, familiesOn: false, alertsOn: false, ...(blocks ? { blocks } : {}) }, [PULSE_CFG]: { ...pc, on: false }, quiet128: Date.now() });
  await setConfig({ huntAuto: false });
  await log('1.28: only HAF and Want to Buy send cards now. "new today", "casino", "haf" and the rest run when you send them.');
}

const NEW_DAY_KEY = 'newDay';
const COLLECT_EVERY_MIN = 15;
/** 1.28: the quiet collector. One page, every 15 minutes, saved; no message. Waits for HAF and for any wall pause. */
async function collectNew({ force = false, pages = 1 } = {}) {
  const { newDayAt = 0 } = await chrome.storage.local.get('newDayAt');
  if (!force && Date.now() - newDayAt < COLLECT_EVERY_MIN * 60000) return { skipped: 'not due' };
  if (await radarPaused()) return { skipped: 'wall' };
  await chrome.storage.local.set({ newDayAt: Date.now() });
  let rows = [];
  try {
    for (let p = 1; p <= pages; p++) {
      if (p > 1) await new Promise((r) => setTimeout(r, 15000 + Math.random() * 15000));
      const url = p === 1 ? NEW_THREADS_URLS[0] : `${NEW_THREADS_URLS[0]}page-${p}`;
      const page = await readInTab(url, extractRadarListing);
      if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
      rows = rows.concat(page.rows || []);
      if (!page.rows || !page.rows.length) break;
    }
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    return { error: e.message, read: rows.length };
  }
  if (rows.length) newRead = { at: Date.now(), rows };
  const { [NEW_DAY_KEY]: store = {} } = await chrome.storage.local.get(NEW_DAY_KEY);
  await chrome.storage.local.set({ [NEW_DAY_KEY]: mergeDay(store, rows) });
  return { ok: true, read: rows.length };
}
export const __collectNewForTest = collectNew;

/**
 * 1.31: "new" / "new today" - up to 5 pages of BHW's newest list (20-35 s apart), stopping early once a page reaches
 * activity older than your last "new". Threads started in the last 24 h, sorted into topics; a count summary with one
 * button per topic, and the tapped topic as a list (same list as keyword search: links, replies, NEW / (n), +k since).
 */
const NEW_LAST = 'newLast', NEW_CURSOR = 'newCursor';
async function sendNewToday(cfg) {
  const chat = cfg.telegramChatId;
  const until = await radarPaused();
  if (until) { await telegram.say(chat, `🆕 BHW's check is up, so this waits (next re-check ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}). Send "new" again after that, or "resume" if you cleared it.`); return { skipped: 'wall' }; }
  const budget = await askPagesLeft();
  const maxPages = Math.min(kws.NEW_PAGES, budget.left);
  if (maxPages < 1) { await telegram.say(chat, `🆕 Searches used ${niche.ASK_PAGES_PER_HOUR} BHW pages this hour (the safe limit). Send "new" again in ${budget.waitMin} min.`); return { skipped: 'budget' }; }
  const { [NEW_CURSOR]: cursor = 0 } = await chrome.storage.local.get(NEW_CURSOR);
  const now = Date.now();
  const since = now - kws.NEW_WINDOW_H * 3600000;
  const stopAt = Math.max(cursor, since);
  await telegram.say(chat, `🆕 Reading BHW's newest threads: up to ${maxPages} pages, slowly (about ${fastRuns ? 0 : 2}-3 min). Counts by topic first, then you pick.`);
  await jobStart('New threads');
  const rows = [];
  let pages = 0, stopped = '', url = NEW_THREADS_URLS[0], base = '';
  try {
    for (let p = 1; p <= maxPages && url; p++) {
      if (p > 1) await new Promise((r) => setTimeout(r, gapMs()));
      await noteAsk(); pages++;
      const page = await readInTab(url, extractRadarListing, { lane: 'user' });
      if (page && page.loggedIn === false) throw new Error('signed out of BHW');
      if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
      const got = page.rows || [];
      rows.push(...got);
      if (!got.length || page.next === false) break;
      // Sorted by latest activity: once this page reaches activity older than the last "new" (or 24 h), the rest is older still.
      const oldest = Math.min(...got.map((r) => new Date(r.lastActivityAt || r.startedAt || 0).getTime()).filter((t) => t > 0));
      if (isFinite(oldest) && oldest < stopAt) break;
      if (p === 1) { const u = String(page.url || ''); base = /\/whats-new\/[a-z-]+\/\d+\/?$/.test(u) ? u.replace(/\/?$/, '/') : NEW_THREADS_URLS[0]; }
      url = `${base}page-${p + 1}`;
    }
  } catch (e) {
    stopped = e.message;
    if (/blocked/i.test(e.message)) await wall(e.message);
    await log(`New threads: ${e.message}`, 'error');
  } finally { await jobEnd(); }
  if (/signed out/.test(stopped)) { await telegram.say(chat, '🆕 This Chrome is signed out of BHW. Sign in to BHW on the server and send "new" again.'); return { skipped: 'signed out' }; }
  if (rows.length) { const { [NEW_DAY_KEY]: store = {} } = await chrome.storage.local.get(NEW_DAY_KEY); await chrome.storage.local.set({ [NEW_DAY_KEY]: mergeDay(store, rows) }); }
  await dbSave(rows, cfg).catch(() => {});
  const rc = await getRadarCfg();
  const muted = (rc.muted || []).length ? new RegExp((rc.muted || []).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i') : null;
  const { [KW_SHOWN]: shown = {} } = await chrome.storage.local.get(KW_SHOWN);
  const skipForum = /hire a freelancer|want to buy|introduc|marketplace|for sale|selling|renting|seo - |packages|hosting|proxies|panels|freebies|giveaways/i;
  const { [KW_SNAP]: snap = {} } = await chrome.storage.local.get(KW_SNAP);
  const { groups, total, items: newItems } = kws.newGroups(rows, { now, shown, snap, skipForum, skipTitle: [SELLER_TITLE, WELCOME_TITLE, ...(muted ? [muted] : [])] });
  await chrome.storage.local.set({ [KW_SNAP]: kws.updateSnap(snap, newItems || [], now) });
  await chrome.storage.local.set({ [NEW_LAST]: { kw: 'New threads', at: now, groups }, ...(rows.length && !stopped ? { [NEW_CURSOR]: now } : {}) });
  const note = stopped ? (/blocked/i.test(stopped) ? `Stopped after ${pages} page(s): BHW showed its check - everything pauses and re-checks every 10 min` : `Stopped after ${pages} page(s): ${h(stopped)}`) : '';
  await telegram.sendCard(chat, kws.formatNewSummary(groups, { total, pages, sinceMs: since, tz: zoneOf(cfg), stopped: note }), kws.newKeyboard(groups));
  await log(`New threads: ${pages} page(s), ${total} started in 24 h, ${groups.all.length} with a topic`);
  return { pages, total, topic: groups.all.length };
}
export const __newRunForTest = (cfg) => { fastRuns = true; return sendNewToday(cfg); };

// ------------------------------------------------- 1.33.0: the new-threads database
// Every 3 hours BHW's newest list is read until it reaches what is already saved (usually 1-4 pages), and every thread
// started in the last 7 days is kept. "new", "new 12 hours", "new today", "new yesterday", "new casino today" first top
// it up the same way (only what came in since the last read), then answer from it: Buyers / Generic / All and topics.
// Watch words ping as soon as a read finds them. A BHW check stops the read; the next one catches up from where it was.
const NEWDB = 'newDb', NEWDB_META = 'newDbMeta', DB_LAST = 'dbLast';
const DB_SKIP_FORUM = /introduc|marketplace|for sale|selling|renting|seo - |packages|hosting|proxies|panels|freebies|giveaways/i;
const dbWords = (cfg) => (Array.isArray(cfg.newDbWords) ? cfg.newDbWords : ping.DEFAULT_WORDS).map((w) => String(w).toLowerCase().trim()).filter(Boolean);
async function dbMeta() { const { [NEWDB_META]: m = {} } = await chrome.storage.local.get(NEWDB_META); return m; }

/**
 * Read BHW's newest list from page 1 until a page reaches activity older than stopAt (or maxPages).
 * jump (1.33.0 catch-up): once page 1.. reaches jump.topAt (where an interrupted read began), skip straight to
 * jump.page (the page it had reached, moved down by the pages that filled up since) and go on until jump.stopAt.
 * Returns the last page read whole, so an interrupted read can be continued from there.
 */
async function readNewest({ stopAt, maxPages = ndb.DB_MAX_PAGES, lane = '', jump = null }) {
  const rows = [];
  let pages = 0, stopped = '', reached = false, url = NEW_THREADS_URLS[0], base = '', lastPage = 0, phase = jump ? 'top' : 'main';
  const oldestOf = (got) => Math.min(...got.map((r) => new Date(r.lastActivityAt || r.startedAt || 0).getTime()).filter((t) => t > 0));
  try {
    for (let p = 1; pages < maxPages && url;) {
      if (pages > 0) await new Promise((r) => setTimeout(r, gapMs()));
      if (lane === 'user') await noteAsk();
      pages++;
      const page = await readInTab(url, extractRadarListing, { lane });
      if (page && page.blocked) throw new Error(page.blocked);
      if (page && page.loggedIn === false) throw new Error('signed out of BHW');
      if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
      const got = page.rows || [];
      rows.push(...got);
      lastPage = p;
      if (p === 1) { const u = String(page.url || ''); base = /\/whats-new\/[a-z-]+\/\d+\/?$/.test(u) ? u.replace(/\/?$/, '/') : NEW_THREADS_URLS[0]; }
      if (!got.length || page.next === false) { reached = true; break; }
      const oldest = oldestOf(got);
      if (phase === 'top' && isFinite(oldest) && oldest < jump.topAt) {
        // the new part is read: jump to where the interrupted read stopped (pages since then push it down by p - 1)
        phase = 'main';
        const to = Math.max(p + 1, jump.page + (p - 1));
        p = to; url = `${base}page-${p}`;
        continue;
      }
      if (phase === 'main' && isFinite(oldest) && oldest < stopAt) { reached = true; break; }
      p++; url = `${base}page-${p}`;
    }
  } catch (e) {
    stopped = e.message;
    if (/blocked/i.test(e.message)) await wall(e.message);
  }
  return { rows, pages, stopped, reached, lastPage, jumped: !!jump && phase === 'main' };
}

// ---- 1.36.0 niche pings: new AND bumped threads with a watch word, once each, grouped by category ------------------
// Rows come from the same What's new read the database makes (every 15 min) - no extra BHW page. List only.
const PING_KEY = 'nichePings';
const PING_LOG = 'nicheLog';
async function nichePing(rows, db, words, cfg, { skipTitle = [SELLER_TITLE, WELCOME_TITLE], send = true } = {}) {
  const { [PING_KEY]: st0, [PING_LOG]: log0 = {} } = await chrome.storage.local.get([PING_KEY, PING_LOG]);
  let st = st0 || { pinged: {}, muted: {} };
  // 1.36.1: every hit goes into the niche log (behind "ping today"), pinged or not
  const hits = ping.pickPings(rows, { words, store: {}, skipForum: DB_SKIP_FORUM, skipTitle, freshHours: ping.LOG_DAYS * 24 });
  await chrome.storage.local.set({ [PING_LOG]: ping.logMerge(log0, hits) });
  if (!send) return 0;
  // threads the old single-thread ping already sent count as pinged
  for (const [id, v] of Object.entries(db || {})) if (v && v.alerted && !st.pinged[id]) st.pinged[id] = v.alerted;
  const leadIds = new Set((await getLeads().catch(() => [])).map((l) => String(l.threadId)));
  const all = ping.pickPings(rows, { words, store: st, leadIds, skipForum: DB_SKIP_FORUM, skipTitle });
  if (!all.length) { await chrome.storage.local.set({ [PING_KEY]: st }); return 0; }
  const items = all.slice(0, ping.PING_MAX);
  await telegram.sendCard(cfg.telegramChatId, ping.formatPings(items, { tz: zoneOf(cfg), more: all.length - items.length }), ping.pingKeyboard(items));
  st = ping.remember(st, ping.idsOf(all));
  for (const id of ping.idsOf(all)) if (db[id]) db[id] = { ...db[id], alerted: Date.now() };
  await chrome.storage.local.set({ [PING_KEY]: st });
  await log(`Niche ping: ${all.length} thread(s) (${all.filter((x) => x.bump).length} bumped)`);
  return all.length;
}
async function pingTap(ev) {
  const { [PING_KEY]: st = { pinged: {}, muted: {} } } = await chrome.storage.local.get(PING_KEY);
  await chrome.storage.local.set({ [PING_KEY]: ping.mute(st, ev.threadId) });
  return '✗ Hidden - this thread will not be pinged again.';
}
export const __nichePingForTest = (rows, db, words, cfg) => nichePing(rows, db, words, cfg);
export const __pingTapForTest = (ev) => pingTap(ev);

/**
 * 1.36.1 "ping": a fresh What's new read (when the last one is over 10 min old), then the casino / peptide / SEO
 * buyers / watch threads - new and bumped - from the niche log. "ping today" / "ping 6h" / "ping casino today":
 * from the log only, no BHW page. What it lists counts as pinged, so the 15-min ping does not send it again.
 */
async function pingAsk(q, cfg) {
  const chat = cfg.telegramChatId;
  let note = '';
  if (q.fresh) {
    const meta = await dbMeta();
    if (Date.now() - (meta.lastRead || 0) <= 10 * 60000) note = `ℹ️ Last read ${Math.max(1, Math.round((Date.now() - meta.lastRead) / 60000))} min ago - no new read needed.`;
    else if (await walled() || await radarPaused()) note = '⚠️ BHW\'s check is up, so no fresh read - this is from the saved log.';
    else if (await hafBusy()) note = 'ℹ️ HAF is being read right now - this is from the saved log; send ping again in a minute.';
    else {
      await telegram.say(chat, '📡 Reading BHW\'s newest threads now (new + bumped, ~30 s)…');
      const r = await dbRead(cfg, { lane: 'user', alerts: false });
      if (/signed out/.test(r.stopped || '')) note = '⚠️ This Chrome is signed out of BHW - sign in on the server. This is from the saved log.';
      else if (r.stopped) note = `⚠️ The read stopped${/blocked/i.test(r.stopped) ? ' (BHW showed its check - solve it on the server and send "resume")' : `: ${h(r.stopped)}`}. This is from the saved log.`;
      else note = `✅ Fresh read: ${r.pages} page(s).`;
    }
  }
  const { [PING_KEY]: st = { pinged: {}, muted: {} }, [PING_LOG]: plog = {} } = await chrome.storage.local.get([PING_KEY, PING_LOG]);
  const list = ping.pickLog(plog, q, { muted: st.muted || {} });
  await telegram.sendCard(chat, ping.formatPingList(list, q, { tz: zoneOf(cfg), pinged: st.pinged || {}, note }), null);
  await chrome.storage.local.set({ [PING_KEY]: ping.remember(st, list.map((v) => v.threadId)) });
  return list.length;
}
const pingDayStart = (cfg) => (offset) => {
  const tz = zoneOf(cfg);
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + offset * 86400000));
  return ndb.dayStart(ymd, tz);
};
async function pingCommand(body, cfg) {
  const q = ping.parsePing(body, { dayStart: pingDayStart(cfg) });
  if (!q) return false;
  await pingAsk(q, cfg);
  return true;
}
export const __pingCommandForTest = (body, cfg) => { fastRuns = true; return pingCommand(body, cfg); };

// ---- 1.37.0 boards: first page of one board, on request -> the threads you have not replied to (list only)
const BOARD_SHOWN = 'boardShown';
async function boardRead(board, cfg) {
  const chat = cfg.telegramChatId;
  const until = await radarPaused();
  if (until) { await telegram.say(chat, `📋 BHW's check is up, so reading waits (next re-check ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}). Send it again after that.`); return 'BHW check is up'; }
  await jobStart(`Board: ${board.name}`);
  let page = null, stopped = '';
  try {
    await noteAsk();
    page = await readInTab(boards.boardUrl(board), extractRadarListing, { lane: 'user' });
    if (page && page.loggedIn === false) throw new Error('signed out of BHW');
  } catch (e) {
    stopped = e.message;
    if (/blocked/i.test(e.message)) await wall(e.message);
    await log(`Board ${board.name}: ${e.message}`, 'error');
  } finally { await jobEnd(); }
  if (stopped) {
    await telegram.say(chat, /signed out/.test(stopped) ? '📋 This Chrome is signed out of BHW, so the board cannot be read. Sign in to BHW on the server and send it again.'
      : /blocked/i.test(stopped) ? '📋 BHW showed its check - everything pauses and re-checks every 10 min. Send it again after that.' : `📋 Could not read ${board.name}: ${stopped}`);
    return 'not read';
  }
  const { [BOARD_SHOWN]: shown = {} } = await chrome.storage.local.get(BOARD_SHOWN);
  const p = boards.pick(page.rows || [], { skipTitle: [SELLER_TITLE, WELCOME_TITLE], shown });
  const out = boards.format(board, p, { tz: zoneOf(cfg) });
  await telegram.sendCard(chat, out.text, null);
  await chrome.storage.local.set({ [BOARD_SHOWN]: boards.remember(shown, out.sent) });
  await log(`Board ${board.name}: ${p.total} thread(s), ${p.replied} replied, ${p.open.length} not replied`);
  return `${board.name}: ${p.open.length} not replied`;
}
async function boardsCommand(body, cfg) {
  const q = boards.parseBoards(body);
  if (!q) return false;
  if (q.board) await boardRead(q.board, cfg);
  else await telegram.sendCard(cfg.telegramChatId, boards.menuText(q.unknown), boards.menuKeyboard());
  return true;
}
async function boardTap(ev, cfg) {
  const b = boards.boardById(ev.threadId);
  if (!b) return 'That board is gone - send "boards" again.';
  return boardRead(b, cfg);
}
export const __boardsCommandForTest = (body, cfg) => { fastRuns = true; return boardsCommand(body, cfg); };
export const __boardTapForTest = (ev, cfg) => { fastRuns = true; return boardTap(ev, cfg); };

/** Save rows into the database; watch words ping for threads saved for the first time (never on the very first fill). */
async function dbSave(rows, cfg, { alerts = true } = {}) {
  if (!rows || !rows.length) return { fresh: 0 };
  const { [NEWDB]: db = {} } = await chrome.storage.local.get(NEWDB);
  const first = !Object.keys(db).length;
  const rc = await getRadarCfg().catch(() => ({}));
  const muted = (rc.muted || []).length ? new RegExp((rc.muted || []).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i') : null;
  const r = ndb.mergeDb(db, rows, { skipForum: DB_SKIP_FORUM, skipTitle: [SELLER_TITLE, WELCOME_TITLE, ...(muted ? [muted] : [])] });
  let pinged = 0;
  const words = dbWords(cfg);
  if (words.length && !first) {
    const send = alerts && cfg.newDbAlerts !== false && !!cfg.telegramChatId && await telegram.hasToken().catch(() => false);
    pinged = await nichePing(rows, r.db, words, cfg, { skipTitle: [SELLER_TITLE, WELCOME_TITLE, ...(muted ? [muted] : [])], send }).catch((e) => { log(`niche ping: ${e.message}`, 'error'); return 0; });
  }
  await chrome.storage.local.set({ [NEWDB]: r.db });
  const hidden = await hbAdd(r.fresh.map((id) => r.db[id]), 'new').catch(() => 0);   // 1.35.0
  return { fresh: r.fresh.length, pinged, hidden };
}

/**
 * One read into the database. The cursor (everything up to here is saved) moves only when the read reached it.
 * A read stopped by BHW's check or the page limit leaves a resume point - { stopAt, page, topAt } - and the next read
 * does the new part first, then jumps to that page and carries on, up to 25 pages, until the gap is covered.
 */
async function dbRead(cfg, { lane = '', alerts = true } = {}) {
  const meta = await dbMeta();
  const now = Date.now();
  const res = meta.resume || null;
  const stopAt = res ? res.stopAt : Math.max(meta.cursor || 0, now - 24 * 3600000);
  await jobStart('New threads database');
  let got;
  try {
    got = await readNewest({ stopAt, lane, maxPages: res ? ndb.DB_CATCHUP_PAGES : ndb.DB_MAX_PAGES, jump: res ? { page: res.page, topAt: res.topAt } : null });
  } finally { await jobEnd(); }
  const saved = await dbSave(got.rows, cfg, { alerts });
  const next = { ...meta, lastTry: now };
  if (got.reached) Object.assign(next, { cursor: now, lastRead: now, lastPages: got.pages, lastFresh: saved.fresh, resume: null, busy: false });
  else {
    // stopped (a check, the hour limit) or out of pages: remember where, so the next read continues from there
    const page = Math.max(1, got.lastPage);
    Object.assign(next, { resume: { stopAt, page, topAt: now, since: (res && res.since) || now }, ...(got.stopped ? {} : { lastRead: now, busy: true }) });
  }
  await chrome.storage.local.set({ [NEWDB_META]: next });
  await log(`New threads database: ${got.pages} page(s)${res ? ` (catching up from page ${res.page})` : ''}, ${saved.fresh} new saved${saved.pinged ? `, ${saved.pinged} alert(s)` : ''}${got.stopped ? ` - stopped at page ${got.lastPage + 1}: ${got.stopped} - the next read continues from there` : got.reached ? '' : ` - not finished after ${got.pages} pages, the next read continues`}`);
  return { ...got, ...saved, resumed: !!res };
}

/** The background read, every 3 hours (newDbEveryMin). Same rules as Want to Buy: not while HAF reads, not during a check. */
export async function newDbTick({ force = false } = {}) {
  const cfg = await getConfig();
  if (!cfg.enabled || cfg.newDbOn === false) return { skipped: 'off' };
  if (!force && cfg.sleepEnabled && night.inWindow(cfg, cfg.sleepStart, cfg.sleepEnd)) return { skipped: 'asleep' };
  if (await hafBusy()) return { skipped: 'haf' };
  if (await walled() || await radarPaused()) return { skipped: 'wall' };
  const meta = await dbMeta();
  const every = Math.max(15, Number(cfg.newDbEveryMin) || 15) * 60000;   // 1.36.0: every 15 min (new + bumped niche pings); never under 15
  if (!force && Date.now() < (meta.nextAt || 0)) return { skipped: 'not due' };
  const { lastPollAt = 0 } = await chrome.storage.local.get('lastPollAt');
  if (!force && Date.now() - lastPollAt < 45000) return { skipped: 'HAF just read' };
  if (!force && await pagesLeftThisHour() < 4) return { skipped: 'hour limit' };
  await chrome.storage.local.set({ [NEWDB_META]: { ...meta, nextAt: Date.now() + every } });
  const r = await dbRead(cfg);
  if (r.stopped || !r.reached) await chrome.storage.local.set({ [NEWDB_META]: { ...(await dbMeta()), nextAt: Date.now() + 20 * 60000 } });   // a gap is left: continue in 20 min
  return r;
}
export const __newDbTickForTest = (o) => { fastRuns = true; return newDbTick(o); };

// ---- 1.35.0 hidden buyers: people asking for a service / price / recommendation outside HAF and Want to Buy -------
// A list for the owner. Nothing here sends a PM, a reply or a post. Sources: every new thread the hourly database
// read saves, plus a small BHW search three times a day (4 result pages each). Hourly Telegram message when something
// new was found, and the day's top 10 at 9 PM.
const HB = 'hiddenBuyers', HB_META = 'hiddenBuyersMeta';
async function hbAdd(rows, via) {
  if (!rows || !rows.length) return 0;
  const { [HB]: st = {} } = await chrome.storage.local.get(HB);
  const r = hb.addFound(st, rows, { via });
  await chrome.storage.local.set({ [HB]: r.store });
  return r.added.length;
}
async function hbMeta(patch) {
  const { [HB_META]: m = {} } = await chrome.storage.local.get(HB_META);
  if (patch) { const n = { ...m, ...patch }; await chrome.storage.local.set({ [HB_META]: n }); return n; }
  return m;
}

/** Three small searches a day ("who can", "recommend", "looking for", ...), titles only, last day, one page each. */
async function buyersSearch(cfg, run) {
  const qs = hb.queriesFor(run);
  let pages = 0, found = 0, stopped = '';
  await jobStart('Hidden buyers search');
  try {
    for (const q of qs) {
      if (pages) await new Promise((r) => setTimeout(r, gapMs()));
      pages++;
      const page = await readInTab(`${searchUrl(q, { days: 1, titleOnly: true })}&grouped=1`, extractRadarSearch, {});
      if (page && page.blocked) throw new Error(page.blocked);
      if (page && page.loggedIn === false) throw new Error('signed out of BHW');
      found += await hbAdd(page.rows || [], 'search');
    }
  } catch (e) {
    stopped = e.message;
    if (/blocked/i.test(e.message)) await wall(e.message);
  } finally { await jobEnd(); }
  await log(`Hidden buyers search (${qs.join(', ')}): ${pages} page(s), ${found} new${stopped ? ` - stopped: ${stopped}` : ''}`);
  return { pages, found, stopped };
}

/** The minute tick: search at 9 AM / 2 PM / 8 PM, the hourly message, the 9 PM top 10. */
export async function buyersTick({ now = Date.now() } = {}) {
  const cfg = await getConfig();
  if (!cfg.enabled || cfg.hiddenBuyers === false || !cfg.telegramChatId) return { skipped: 'off' };
  let meta = await hbMeta();
  const tz = zoneOf(cfg);
  const p = partsIn(new Date(now), cfg);
  const out = {};
  const slot = hb.SEARCH_HOURS.filter((x) => p.hour >= x).pop();
  const slotKey = slot != null ? `${p.key} ${slot}` : '';
  if (slotKey && meta.searchSlot !== slotKey && p.hour - slot < 2
      && cfg.hiddenBuyersSearch === true   // 1.36.0: off by default
      && !(await hafBusy()) && !(await walled()) && !(await radarPaused()) && (await pagesLeftThisHour()) >= hb.QUERIES_PER_RUN + 2) {
    meta = await hbMeta({ searchSlot: slotKey, runs: (meta.runs || 0) + 1 });
    out.search = await buyersSearch(cfg, meta.runs - 1);
  }
  const hasToken = await telegram.hasToken().catch(() => false);
  if (!hasToken) return out;
  const { [HB]: st = {} } = await chrome.storage.local.get(HB);
  if (now - (meta.sentAt || 0) >= 55 * 60000) {
    const list = hb.unsent(st);
    if (list.length) {
      await telegram.say(cfg.telegramChatId, hb.formatHourly(list, { now }), { html: true });
      for (const i of list) st[i.threadId] = { ...st[i.threadId], sentAt: now };
      await chrome.storage.local.set({ [HB]: st });
      meta = await hbMeta({ sentAt: now });
      out.hourly = list.length;
    }
  }
  if (p.hour >= hb.DAILY_HOUR && meta.dailyKey !== p.key) {
    await hbMeta({ dailyKey: p.key });
    const day = hb.between(st, ndb.dayStart(p.key, tz), now);
    await telegram.say(cfg.telegramChatId, hb.formatDaily(day, { label: 'today', now }), { html: true });
    out.daily = day.length;
  }
  return out;
}
export const __buyersTickForTest = (o) => { fastRuns = true; return buyersTick(o); };

/** "buyers" / "buyers today" / "buyers yesterday" / "buyers on" / "buyers off". */
async function buyersAsk(q, cfg) {
  const chat = cfg.telegramChatId;
  if (q.cmd) {
    await setConfig({ hiddenBuyers: q.cmd === 'on' });
    await telegram.say(chat, q.cmd === 'on'
      ? '🎯 Hidden buyers ON: new threads checked every 15 min, top 10 at 9 PM. List only - nothing is sent to anyone.'
      : '🎯 Hidden buyers OFF. Casino / peptide pings and the new-threads database keep running every 15 min.');
    return;
  }
  const now = Date.now();
  const tz = zoneOf(cfg);
  const today = partsIn(new Date(now), cfg).key;
  const start = ndb.dayStart(today, tz);
  const { [HB]: st = {} } = await chrome.storage.local.get(HB);
  const list = q.day === 'yesterday' ? hb.between(st, start - 86400000, start - 1) : hb.between(st, start, now);
  await telegram.say(chat, hb.formatDaily(list, { label: q.day, now }), { html: true });
}
export const __buyersAskForTest = (body, cfg) => buyersAsk(hb.parseAsk(body), cfg);

/** "new ..." / "db ...": top up (only what came in since the last read), then the counts and buttons. */
async function newAsk(q, cfg) {
  const chat = cfg.telegramChatId;
  if (q.error) { await telegram.say(chat, `🆕 ${q.error}`); return; }
  if (q.cmd) { await dbCommand(q.cmd, cfg); return; }
  let meta = await dbMeta();
  let note = '';
  if (Date.now() - (meta.lastRead || 0) > 10 * 60000 || meta.resume) {
    if (await walled() || await radarPaused()) note = '⚠️ BHW\'s check is up, so this is from the database without a fresh read.';
    else {
      await telegram.say(chat, `🆕 Updating the database first (only what came in since ${meta.lastRead ? new Date(meta.lastRead).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: zoneOf(cfg) || undefined }) : 'the last 24 h'}, ~30 s a page)…`);
      const r = await dbRead(cfg, { lane: 'user' });
      if (/signed out/.test(r.stopped)) note = '⚠️ This Chrome is signed out of BHW - sign in on the server. This is from the database.';
      else if (r.stopped) note = `⚠️ The update stopped at page ${r.lastPage + 1}${/blocked/i.test(r.stopped) ? ' (BHW showed its check - solve it on the server and send "resume")' : `: ${h(r.stopped)}`}. The next read continues from that page. The rest is from the database.`;
      else if (!r.reached) note = `ℹ️ Busy: ${r.pages} pages read, the rest is read in 20 min (it continues from page ${r.lastPage + 1}).`;
      meta = await dbMeta();
    }
  }
  const { [NEWDB]: db = {} } = await chrome.storage.local.get(NEWDB);
  const { [KW_SHOWN]: shown = {} } = await chrome.storage.local.get(KW_SHOWN);
  const items = ndb.pick(db, { fromMs: q.fromMs, toMs: q.toMs, topic: q.topic, word: q.word, shown });
  const g = ndb.groupsDb(items);
  const label = `${q.label}${q.topic ? ` · ${kws.TOPIC_LABELS[q.topic] || 'Other'}` : q.word ? ` · "${q.word}"` : ''}`;
  await chrome.storage.local.set({ [DB_LAST]: { kw: `New - ${label}`, at: Date.now(), groups: g } });
  const every = Math.max(15, Number(cfg.newDbEveryMin) || 15);   // 1.36.4: the read is every 15 min
  let text = ndb.formatDbSummary(g, { label: q.label, topic: q.topic, word: q.word, saved: Object.keys(db).length, lastRead: meta.lastRead, nextRead: meta.lastRead ? meta.lastRead + every * 60000 : 0, tz: zoneOf(cfg), words: dbWords(cfg), on: cfg.newDbOn !== false });
  if (note) text += `\n\n${note}`;
  await telegram.sendCard(chat, text, ndb.dbKeyboard(g, { topics: !q.topic && !q.word }));
}
export const __newAskForTest = (body, cfg) => { fastRuns = true; return newAsk(ndb.parseNew(body, { tz: zoneOf(cfg), parseWhen: kws.parseWhen }), cfg); };

/** A Buyers / Generic / All / topic button under a "new" summary. */
async function dbTap(ev, cfg) {
  const key = String(ev.threadId || '');
  const { [DB_LAST]: last } = await chrome.storage.local.get(DB_LAST);
  if (!last || !last.groups || !last.groups[key]) return 'That list is gone - send "new" again.';
  if (Date.now() - last.at > kws.KW_LAST_HOURS * 3600000) return 'That list is old - send "new" again for fresh numbers.';
  const { [KW_SHOWN]: shown = {} } = await chrome.storage.local.get(KW_SHOWN);
  const list = kws.order(kws.markSeen(last.groups[key], shown));
  const tz = zoneOf(cfg);
  await telegram.sendCard(cfg.telegramChatId, kws.formatList(last.kw, key, list, { tz, label: ndb.DB_LABELS[key] }), null);
  await chrome.storage.local.set({ [KW_SHOWN]: kws.remember(shown, list.slice(0, kws.fitCount(list, { tz }))) });
  return `${ndb.DB_LABELS[key]}: ${list.length}`;
}
export const __dbTapForTest = dbTap;

/** "new words", "new add cloaking", "new drop casino", "new on" / "new off". */
async function dbCommand(cmd, cfg) {
  const chat = cfg.telegramChatId;
  let m, words = dbWords(cfg);
  if ((m = cmd.match(/^add\s+(.{2,40})$/))) { words = [...new Set([...words, m[1].trim()])]; await setConfig({ newDbWords: words }); }
  else if ((m = cmd.match(/^(?:drop|remove)\s+(.{2,40})$/))) { words = words.filter((w) => w !== m[1].trim()); await setConfig({ newDbWords: words }); }
  else if (cmd === 'on' || cmd === 'off') {
    await setConfig({ newDbOn: cmd === 'on' });
    await telegram.say(chat, cmd === 'on' ? '🆕 The new-threads database reads BHW every 3 hours again.' : '🆕 The 3-hour reads are OFF. "new" still updates the database when you send it. "new on" to start them again.');
    return;
  }
  await telegram.say(chat, `🔔 Alert words (a ping when a new thread has one): <b>${words.length ? words.map(h).join(', ') : 'none'}</b>\n"new add &lt;word&gt;" · "new drop &lt;word&gt;"`, { html: true });
}


let newRead = { at: 0, rows: [] };
export const __forgetNewReadForTest = () => { newRead = { at: 0, rows: [] }; };   // tests only
export async function radarNewTick({ force = false } = {}) {
  if (await hafBusy()) return { skipped: 'haf' };
  const rc = await getRadarCfg();
  // 1.28: quiet by default - read one What's-new page every 15 minutes and keep it for "new today". Nothing is sent.
  if (!force && rc.newQuiet !== false) return { skipped: 'on request only' };   // 1.29.2: "new today" reads when you ask
  if (rc.newWatch === false && !force) return { skipped: 'off' };
  let st = await getRadar();
  const every = Math.max(5, Number(rc.newEvery) || 10) * 60000;
  if (!force && st.newAt && Date.now() - st.newAt < every) return { skipped: 'not due' };
  if (await radarPaused()) return { skipped: 'wall' };
  await setRadar({ ...st, newAt: Date.now() });
  const cfg = await getConfig();
  const all = rc.newAll !== false;
  try {
    let rows = [];
    for (const url of NEW_THREADS_URLS) {                 // the threads-only page first; the summary page if BHW has no such page
      const page = await readInTab(url, extractRadarListing);
      if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
      if (page.rows && page.rows.length) { rows = page.rows; break; }
      await new Promise((r) => setTimeout(r, 2000 + Math.random() * 2000));
    }
    if (rows.length) newRead = { at: Date.now(), rows };      // alerts reuse this read instead of opening the page again
    await refreshParticipated();
    st = await getRadar();
    const seen = Object.fromEntries(Object.entries(st.newSeen || {}).filter(([, t]) => Date.now() - t < 7 * 86400000));
    const items = pickNewThreads(rows, st, compileWords(rc.words), { muted: rc.muted, seen, all, maxReplies: Number(rc.newMaxReplies) || 10 });
    const over = all ? items.slice(NEW_MAX_PER_MESSAGE) : [];            // 1.23: beyond 10 wait for the next check instead of flooding you
    const waiting = new Set(over.map((q) => String(q.threadId)));
    for (const r of rows) if (r && r.threadId && !waiting.has(String(r.threadId))) seen[String(r.threadId)] = seen[String(r.threadId)] || Date.now();   // everything on the page is now "seen", shown or not
    if (!items.length) { await saveRadar({ ...st, newSeen: seen }); return { ok: true, read: rows.length, sent: 0 }; }
    if (!cfg.telegramChatId || !(await telegram.hasToken())) { await saveRadar({ ...st, newSeen: seen }); return { ok: true, read: rows.length, sent: 0 }; }
    let batch = items.slice(0, all ? NEW_MAX_PER_MESSAGE : 8);
    { const chk = await mineInThreads(batch, cfg); batch = chk.keep; if (!batch.length) { await saveRadar({ ...(await getRadar()), newSeen: seen }); return { ok: true, read: rows.length, sent: 0 }; } }
    const mid = await telegram.sendCard(cfg.telegramChatId, formatNewThreads(batch, { count: countToday(st), target: rc.dailyTarget, families: rc.families, more: over.length, all }), batchKeyboard(batch));
    const cards = { ...(st.cards || {}) };
    if (mid) cards[String(mid)] = { kind: 'batch', ids: batch.map((q) => q.threadId), at: Date.now(), items: Object.fromEntries(batch.map((q) => [q.threadId, { threadId: q.threadId, url: q.url, title: q.title, section: q.section, startedAt: q.startedAt, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount, brief: null }])) };
    const queue = { ...st.queue };
    for (const q of batch) if (!queue[q.threadId]) queue[q.threadId] = { ...q, views: null, shown: 1, shownAt: Date.now(), brief: null, firstSeen: Date.now() };
    await saveRadar({ ...markSent({ ...st, queue, newSeen: seen }, batch.map((q) => q.threadId)), cards: Object.fromEntries(Object.entries(cards).filter(([, v]) => v && v.ids).slice(-100)) });
    await log(`Reply Radar new threads: ${rows.length} on the page, ${batch.length} new for you, one message`);
    return { ok: true, read: rows.length, sent: batch.length };
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    await log(`Reply Radar new threads: ${e.message}`, 'error');
    return { error: e.message };
  }
}

// ------------------------------------------------- 1.27.0: the SEO buyer hunter
// One pool of threads, filled from BHW's what's-new list (all forums) every 10-15 minutes by day and
// every 30 at night, plus a one-time 7-day history from a few boards. The hunter's own BHW pages
// count against PAGES_PER_HOUR (HAF is paced on its own), and HAF always goes first. Gems ping Telegram at
// once (8 a day at most); everything else waits until 10 or more new threads make one summary.
// The pool is mirrored to the central database (haf-mobile) for the phone and for safe keeping.
const HUNT_KEY = 'hunt', HUNT_POOL_KEY = 'huntPool';
let huntRunning = false;
const huntState = async () => (await chrome.storage.local.get(HUNT_KEY))[HUNT_KEY] || {};
const huntPool = async () => (await chrome.storage.local.get(HUNT_POOL_KEY))[HUNT_POOL_KEY] || {};
// 1.27.0: the hunter counts only its own BHW pages (12 an hour); HAF keeps its own 1.26.2 pace.
const HUNT_READS_KEY = 'huntReadLog';
const readLog = async () => (await chrome.storage.local.get(HUNT_READS_KEY))[HUNT_READS_KEY] || [];
async function huntReadInTab(url, func) {
  const now = Date.now();
  await chrome.storage.local.set({ [HUNT_READS_KEY]: [...(await readLog()).filter((t) => now - t < 3 * 3600000), now].slice(-300) });
  return readInTab(url, func);
}
const huntFocus = (cfg) => (Array.isArray(cfg.huntFocus) && cfg.huntFocus.length ? cfg.huntFocus : ['seo', 'content']);
const huntGap = () => new Promise((r) => setTimeout(r, 6000 + Math.random() * 9000));

export async function huntTick({ force = false } = {}) {
  const cfg = await getConfig();
  if (cfg.huntOn === false && !force) return { skipped: 'off' };
  if (!force && !cfg.huntAuto) return { skipped: 'on request only' };   // 1.27.3: no background BHW reading - the 10-minute feed covers what's new
  if (huntRunning) return { skipped: 'running' };
  if (!force && cfg.sleepEnabled && night.inWindow(cfg, cfg.sleepStart, cfg.sleepEnd)) return { skipped: 'asleep' };
  if (await hafBusy()) return { skipped: 'haf' };
  if (await radarPaused()) return { skipped: 'wall' };
  // 1.27.3: after a wall the hunter stays out an hour longer than HAF's slow pace, so HAF recovers first.
  { const { hafSlowUntil = 0 } = await chrome.storage.local.get('hafSlowUntil'); if (!force && Date.now() < hafSlowUntil + 3600000) return { skipped: 'cooling' }; }
  huntRunning = true;
  try {
    let st = await huntState();
    const now = Date.now();
    const quiet = night.inWindow(cfg, cfg.quietStart || '01:00', cfg.quietEnd || '07:00');
    if (!st.fastDone) return await huntUpdate(cfg, { pages: hunt.FAST_START_PAGES, fast: true });
    if (force || now >= (st.nextAt || 0)) return await huntUpdate(cfg, { pages: hunt.MAX_PAGES_PER_UPDATE, quiet });
    if (!st.history) { st = { ...st, history: { queue: [], done: false, lastAt: 0, total: 0, resolved: false } }; await chrome.storage.local.set({ [HUNT_KEY]: st }); }
    if (hunt.historyDue({ ...st, history: { ...st.history, queue: st.history.resolved ? st.history.queue : ['x'] } }, await readLog(), now)) return await huntHistoryStep(cfg);
    return { skipped: 'not due', nextAt: st.nextAt };
  } finally { huntRunning = false; }
}

/** Read one listing page into the pool. Returns { rows, url, fresh } or throws on a wall. */
async function huntRead(url, cfg, source) {
  const page = await huntReadInTab(url, extractRadarListing);
  if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
  // 1.27.2: the hunter is the only reader of the rest of the site now, so what it
  // reads goes into the search index too - "casino" on the phone finds these.
  await upsertIndex((page.rows || []).filter((r) => r && r.threadId).map((r) => rowItem(r, 'hunt')), 'hunt', { days: cfg.indexDays })
    .catch((e) => log(`hunt index: ${e.message}`, 'error'));
  const now = Date.now();
  const merged = hunt.mergeRows(await huntPool(), page.rows || [], { now, focus: huntFocus(cfg), source });
  await chrome.storage.local.set({ [HUNT_POOL_KEY]: merged.pool });
  const touched = (page.rows || []).map((r) => String(r.threadId)).filter((id) => merged.pool[id]);
  await huntQueuePush(touched);
  return { rows: page.rows || [], url: page.url || url, fresh: merged.fresh };
}

async function huntUpdate(cfg, { pages, fast = false, quiet = false }) {
  const fresh = [];
  let read = 0, firstUrl = '', wall = '';
  for (let p = 1; p <= pages; p++) {
    if (hunt.pagesLeft(await readLog()) < 1) break;
    const url = p === 1 ? hunt.POSTS_URL : hunt.pageUrl(firstUrl, p);
    if (!url) break;
    try {
      const got = await huntRead(url, cfg, 'new');
      read++; fresh.push(...got.fresh);
      if (p === 1) firstUrl = got.url;
      if (!got.rows.length) break;
    } catch (e) {
      if (/blocked/i.test(e.message)) { wall = e.message; await radarWall(e.message); break; }
      await log(`Hunt: ${e.message}`, 'error'); break;
    }
    if (!fast && fresh.length >= hunt.MIN_NEW_PER_UPDATE) break;
    if (p < pages) await huntGap();
  }
  const now = Date.now();
  const before = await huntPool();
  const pruned = hunt.prunePool(before, { now });
  await chrome.storage.local.set({ [HUNT_POOL_KEY]: pruned.pool });
  const st = await huntState();
  const pending = [...new Set([...(st.pending || []), ...fresh])].filter((id) => pruned.pool[id] && !hunt.isHaf(pruned.pool[id].forum));
  const next = {
    ...st, fastDone: true, lastAt: now, nextAt: now + hunt.nextGapMin(quiet) * 60000,
    lastUpdate: { at: now, pages: read, fresh: fresh.length, wall: wall ? 1 : 0, fast },
    pending, drop: [...(st.drop || []), ...pruned.dropped.map((id) => ({ id, day: before[id]?.day || '' }))].slice(-2000)
  };
  await chrome.storage.local.set({ [HUNT_KEY]: next });
  await wtbHandOff(cfg, fresh).catch((e) => log(`Want to Buy: ${e.message}`, 'error'));
  await huntGems(cfg, fresh);
  if (fast && read) await huntReady(cfg);
  else await huntSummary(cfg);
  await huntPushNow().catch(() => {});
  mobileSoon();
  await log(`Hunt: ${read} BHW page(s), ${fresh.length} new thread(s)${wall ? ' - BHW showed a check, pausing' : ''}`);
  return { ok: true, pages: read, fresh: fresh.length, wall: !!wall };
}

/** The 7-day history, one board page at a time, a few minutes apart. The forum list is read once to find the boards known by name only. */
async function huntHistoryStep(cfg) {
  const st = await huntState();
  const h0 = st.history || {};
  try {
    if (!h0.resolved) {
      let boards = hunt.HISTORY_BOARDS;
      if (boards.some((b) => !b.id)) {
        const got = await huntReadInTab(hunt.FORUM_LIST_URL, extractForumList);
        boards = resolveBoards(boards, got.boards);
      }
      const queue = hunt.historyQueue(boards);
      await chrome.storage.local.set({ [HUNT_KEY]: { ...st, history: { queue, done: !queue.length, lastAt: Date.now(), total: queue.length, resolved: true } } });
      return { ok: true, history: 'boards found', pages: queue.length };
    }
    const [step, ...rest] = h0.queue;
    const got = await huntRead(step.url, cfg, 'history');
    const st2 = await huntState();
    await chrome.storage.local.set({ [HUNT_KEY]: { ...st2, history: { ...h0, queue: rest, done: !rest.length, lastAt: Date.now() } } });
    await wtbHandOff(cfg, got.fresh).catch((e) => log(`Want to Buy: ${e.message}`, 'error'));
    await huntGems(cfg, got.fresh, { history: true });
    if (!rest.length) await huntHistoryDone(cfg);
    await huntPushNow().catch(() => {});
    mobileSoon();
    return { ok: true, history: step.board, fresh: got.fresh.length, left: rest.length };
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    const st2 = await huntState();
    // a board that will not load is skipped, never retried in a loop
    await chrome.storage.local.set({ [HUNT_KEY]: { ...st2, history: { ...h0, queue: h0.resolved ? h0.queue.slice(1) : h0.queue, lastAt: Date.now(), resolved: h0.resolved || /blocked/i.test(e.message) ? h0.resolved : true } } });
    await log(`Hunt history: ${e.message}`, 'error');
    return { error: e.message };
  }
}

/**
 * 1.27.0: Want to Buy buyers go down HAF's own path - the
 * same match, thread read, Claude screen, the DM wording ("your WTB thread"), Telegram card and auto-mode
 * rules and caps - as if they had been found on Hire a Freelancer. At most cfg.wtbPerDay a day (10).
 * Nothing here posts anything; a PM goes only through auto mode's normal checks.
 */
async function wtbHandOff(cfg, ids) {
  if (cfg.wtbOn === false || !ids.length || !cfg.enabled) return { skipped: 'off' };   // 1.33.1: only HAF
  const pool = await huntPool();
  const st = await huntState();
  const day = new Date().toLocaleDateString('en-CA');
  const done = st.wtbDay === day ? { ...(st.wtbDone || {}) } : {};
  const cap = Math.max(0, Number(cfg.wtbPerDay ?? 50));
  const seen = await getSeen();
  const known = new Set((await getLeads()).map((l) => String(l.threadId)));
  const cats = Array.isArray(cfg.wtbCats) && cfg.wtbCats.length ? cfg.wtbCats : hunt.WTB_CATS;
  const skipped = {};
  const pick = [];
  for (const id of ids) {
    const i = pool[id];
    if (!i || !hunt.isWtb(i.forum) || done[id] || seen[id] || known.has(String(id))) continue;
    const t = hunt.wtbTarget(i, { cats, all: cfg.wtbAll !== false });
    if (!t.ok) { skipped[id] = t.why; continue; }
    if (Object.keys(done).length + pick.length >= cap) break;
    pick.push(i);
  }
  if (Object.keys(skipped).length) await chrome.storage.local.set({ [HUNT_KEY]: { ...(await huntState()), wtbSkipped: { ...((await huntState()).wtbSkipped || {}), ...skipped } } });
  if (!pick.length) return { handed: 0, skipped: Object.keys(skipped).length };
  const items = pick.map((i) => ({ threadId: i.id, url: i.url, title: i.title, author: i.author, snippet: '', forum: i.forum || '', forumNode: i.forumNode || '',   // 1.34.0: the board the list page showed
    postedAt: i.startedAt || new Date().toISOString(), lastActivityAt: i.lastActivityAt, postedAtSource: i.startedAt ? 'listing' : 'feed', replyCount: i.replyCount }));
  const matched = items
    .filter((item) => !isExcludedThread(item, cfg))
    .map((item) => matchLead(item, cfg) || { ...item, score: 0, category: '', categoryLabel: '', matched: [], budget: '', budgetAmount: 0 });
  const read = (await withThreads(matched, cfg)).map((m) => rematch(m, cfg));
  // 1.33.1: the thread page says which board it is really on; anything that is not Want to Buy / HAF is dropped here
  const full = read.filter((m) => !auto.notHaf(m, cfg));   // 1.34.0: board unknown (page not read) is dropped too
  if (full.length < read.length) await log(`Want to Buy: ${read.length - full.length} thread(s) dropped - ${read.filter((m) => !full.includes(m)).map((m) => `"${m.title}": ${boardVerdict(m)}`).join('; ')} - no PM, no card`);
  const { specifics: ai, note: aiNote } = await specificsFor(full.map((m) => ({ ...m, board: 'WTB' })), cfg);
  const leads = full.map((m) => {
    const got = ai[m.threadId];
    const lead = enrich({ ...m, board: 'WTB' }, cfg, 'SENT', got, !got && cfg.aiSpecifics ? (aiNote || 'Claude did not write this one') : '');
    if (got) lead.aiFrom = sourceOf(m);
    return { ...lead, board: 'WTB', sourceLabel: 'Want to Buy' };
  });
  await markSeen(items.map((i) => i.threadId));
  if (leads.length) await recordLeads(leads);
  for (const i of pick) done[i.id] = Date.now();
  await chrome.storage.local.set({ [HUNT_KEY]: { ...(await huntState()), wtbDay: day, wtbDone: done } });
  await log(`Want to Buy: ${leads.length} buyer thread(s) handed to HAF (screen, draft, auto mode) - ${Object.keys(done).length} of ${cap} today`);
  return { handed: leads.length };
}

/**
 * 1.29.2: Want to Buy has its own light read - page 1 of the board every 10-14 min by day, every 30 min at night,
 * never while HAF is reading or BHW's check is up. New buyers go down HAF's path (wtbHandOff) as before.
 */
export const WTB_URL = 'https://www.blackhatworld.com/forums/want-to-buy.92/';
export async function wtbTick({ force = false } = {}) {
  const cfg = await getConfig();
  if (!cfg.enabled || cfg.wtbOn === false) return { skipped: 'off' };
  if (!force && cfg.sleepEnabled && night.inWindow(cfg, cfg.sleepStart, cfg.sleepEnd)) return { skipped: 'asleep' };
  if (await hafBusy()) return { skipped: 'haf' };
  if (await walled() || await radarPaused()) return { skipped: 'wall' };
  const { wtbNextAt = 0, lastPollAt = 0 } = await chrome.storage.local.get(['wtbNextAt', 'lastPollAt']);
  if (!force && Date.now() < wtbNextAt) return { skipped: 'not due' };
  if (!force && Date.now() - lastPollAt < 45000) return { skipped: 'HAF just read' };   // never two BHW pages back to back
  const quiet = !!(cfg.quietStart && cfg.quietEnd && night.inWindow(cfg, cfg.quietStart, cfg.quietEnd));
  if (!force && await pagesLeftThisHour() < 6) return { skipped: 'hour limit' };   // 1.32.5: leave room for HAF and your requests
  await chrome.storage.local.set({ wtbNextAt: Date.now() + (quiet ? 60 : 30 + Math.floor(Math.random() * 10)) * 60000 });   // 1.32.5: 30-40 min (was 10-14)
  let page;
  try { page = await readInTab(WTB_URL, extractRadarListing); }
  catch (e) { if (/blocked/i.test(e.message)) await wall(e.message); return { error: e.message }; }
  const rows = (page.rows || []).map((r) => ({ ...r, forum: r.forum || 'Want to Buy', forumNode: r.forumNode || '92' }));
  await dbSave(rows, cfg).catch(() => {});   // 1.33.0: Want to Buy threads go into the database too (no extra page)
  const merged = hunt.mergeRows(await huntPool(), rows, { now: Date.now(), focus: huntFocus(cfg), source: 'wtb' });
  await chrome.storage.local.set({ [HUNT_POOL_KEY]: merged.pool, wtbReadAt: Date.now() });
  const r = await wtbHandOff(cfg, merged.fresh).catch((e) => ({ error: e.message }));
  if (r && r.handed) await announceNew(await getConfig()).catch(() => {});
  return { ok: true, rows: rows.length, fresh: merged.fresh.length, ...(r || {}) };
}

async function huntTelegramOk(cfg) { return !!cfg.telegramChatId && (await telegram.hasToken().catch(() => false)); }

/** Gems among the fresh ids: an instant message each, 8 a day at most, never twice for one thread. */
async function huntGems(cfg, ids, { history = false } = {}) {
  if (cfg.huntGems === false || !ids.length || !(await huntTelegramOk(cfg))) return 0;
  const pool = await huntPool();
  const st = await huntState();
  const day = new Date().toISOString().slice(0, 10);
  const sent = st.gemDay === day ? { ...(st.gemsSent || {}) } : {};
  let n = Object.keys(sent).length, out = 0;
  const cap = Number(cfg.huntGemsPerDay) || hunt.GEMS_PER_DAY;
  const marks = await hafMarks();
  const cands = ids.map((id) => pool[id]).filter((i) => i && !['dm', 'posted'].includes(marks[i.id]))
    .map((i) => ({ i, why: hunt.gemOf(i, { focus: huntFocus(cfg) }) })).filter((x) => x.why && !sent[x.i.id])
    .sort((a, b) => b.i.score - a.i.score);
  for (const { i, why } of cands) {
    if (n >= cap) break;
    if (history && Date.now() - new Date(i.startedAt || 0).getTime() > 3 * 3600000) continue;
    try { await telegram.sendCard(cfg.telegramChatId, hunt.formatGem(i, why), hunt.gemKeyboard(i)); sent[i.id] = Date.now(); n++; out++; }
    catch (e) { await log(`Hunt gem: ${e.message}`, 'error'); break; }
  }
  await chrome.storage.local.set({ [HUNT_KEY]: { ...(await huntState()), gemDay: day, gemsSent: sent } });
  return out;
}

/** 10 or more new threads waiting: one message, then the count starts again. */
async function huntSummary(cfg) {
  if (cfg.huntSummary === false || !(await huntTelegramOk(cfg))) return false;
  const st = await huntState();
  const pool = await huntPool();
  const items = (st.pending || []).map((id) => pool[id]).filter((i) => i && !hunt.isHaf(i.forum));
  if (items.length < hunt.MIN_NEW_PER_UPDATE) return false;
  try { for (const msg of hunt.formatFeed(items)) await telegram.sendCard(cfg.telegramChatId, msg); }
  catch (e) { await log(`Hunt feed: ${e.message}`, 'error'); return false; }
  await chrome.storage.local.set({ [HUNT_KEY]: { ...(await huntState()), pending: [], summaryAt: Date.now() } });
  return true;
}

async function huntReady(cfg) {
  if (!(await huntTelegramOk(cfg))) return;
  const c = hunt.countPool(await huntPool());
  await telegram.say(cfg.telegramChatId, `✅ Hunt is ready: ${c.all} threads so far, 💰 ${c.buyers} buyers, 🎓 ${c.experts} questions.\nThe last 7 days load quietly over the next 1-2 hours. Gems come here straight away; the live feed comes every 10 new threads. Hire a Freelancer stays with HAF.`).catch(() => {});
  await chrome.storage.local.set({ [HUNT_KEY]: { ...(await huntState()), pending: [] } });
}

async function huntHistoryDone(cfg) {
  if (!(await huntTelegramOk(cfg))) return;
  const c = hunt.countPool(await huntPool());
  await telegram.say(cfg.telegramChatId, `📚 History loaded: ${c.all} threads in your database, 💰 ${c.buyers} buyers, 🎓 ${c.experts} questions. From now on: new threads every 10-15 minutes.`).catch(() => {});
}

// ---- the central database (haf-mobile): the pool, per account, under the phone link's private code
async function huntQueuePush(ids) {
  if (!ids.length) return;
  const st = await huntState();
  await chrome.storage.local.set({ [HUNT_KEY]: { ...st, pushQ: [...new Set([...(st.pushQ || []), ...ids])].slice(-5000) } });
}
/** What our own system already did with a thread (HAF auto DM, a posted reply, still in HAF's queue), by id. */
async function hafMarks() {
  const out = {};
  for (const l of await getLeads().catch(() => [])) {
    const id = String(l.threadId || '');
    if (!id || id === 'sample') continue;
    const m = hunt.hafMark(l);
    if (m) out[id] = m;
  }
  return out;
}
const huntRow = (i) => ({ id: i.id, url: i.url, title: i.title, author: i.author, forum: i.forum, startedAt: i.startedAt, lastActivityAt: i.lastActivityAt,
  replyCount: i.replyCount, cat: i.cat, topic: i.topic, lane: i.lane, score: i.score, budget: !!i.budget, firstSeen: i.firstSeen, day: i.day, status: i.status || '', haf: i.haf || '' });

export async function huntPushNow() {
  const { mobileOn = true } = await chrome.storage.local.get('mobileOn');
  if (mobileOn === false) return { skipped: 'off' };
  const st = await huntState();
  const q = st.pushQ || [], drop = st.drop || [];
  if (!q.length && !drop.length) return { ok: true, sent: 0 };
  const pool = await huntPool();
  const marks = await hafMarks();
  for (const id of Object.keys(pool)) pool[id] = { ...pool[id], haf: marks[id] || '' };
  const k = await mobileKey();
  const account = (await getConfig()).boundAccount || (await chrome.storage.local.get('bhwMe')).bhwMe || '';
  let sent = 0;
  for (let i = 0; i < Math.max(q.length, 1); i += 300) {
    const items = q.slice(i, i + 300).map((id) => pool[id]).filter(Boolean).map(huntRow);
    const r = await fetch(`${MOBILE_URL}/api/pool`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, account, items, drop: i ? [] : drop }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { await chrome.storage.local.set({ huntPushErr: j.error || `HTTP ${r.status}` }); return { error: j.error || `HTTP ${r.status}` }; }
    sent += items.length;
  }
  await chrome.storage.local.set({ [HUNT_KEY]: { ...(await huntState()), pushQ: [], drop: [], pushedAt: Date.now() }, huntPushErr: '' });
  return { ok: true, sent };
}

/** The dashboard's Hunt page. */
async function huntView() {
  const cfg = await getConfig();
  const st = await huntState();
  const pool = await huntPool();
  const marks = await hafMarks();
  for (const id of Object.keys(pool)) if (marks[id]) pool[id] = { ...pool[id], haf: marks[id] };
  const log0 = await readLog();
  const h0 = st.history || {};
  return {
    on: cfg.huntOn !== false, focus: huntFocus(cfg), pool, counts: hunt.countPool(pool), picks: hunt.nextPicks(pool, { shown: st.shown || {} }).map((i) => i.id),
    lastUpdate: st.lastUpdate || null, nextAt: st.nextAt || 0, pagesHour: hunt.readsLastHour(log0), pagesCap: hunt.PAGES_PER_HOUR,
    history: { total: h0.total || 0, left: (h0.queue || []).length, done: !!h0.done, started: !!h0.resolved },
    fastDone: !!st.fastDone, pending: (st.pending || []).length, gemsToday: st.gemDay === new Date().toISOString().slice(0, 10) ? Object.keys(st.gemsSent || {}).length : 0,
    pushedAt: st.pushedAt || 0, pushErr: (await chrome.storage.local.get('huntPushErr')).huntPushErr || '',
    paused: await radarPaused(), account: cfg.boundAccount || (await chrome.storage.local.get('bhwMe')).bhwMe || '',
    categories: hunt.ALL_CATEGORIES.map((c) => ({ id: c.id, name: c.name, icon: c.icon, topics: c.topics.map((t) => ({ id: t.id, name: t.name })) })),
    phone: mobileLink(await mobileKey())
  };
}

async function huntMark(id, status) {
  const pool = await huntPool();
  if (!pool[id]) return { error: 'not in the pool' };
  pool[id] = { ...pool[id], status: status || '' };
  await chrome.storage.local.set({ [HUNT_POOL_KEY]: pool });
  await huntQueuePush([String(id)]);
  return { ok: true };
}

/** "Next 10": the picks on screen count as shown, so the next best come up. */
async function huntNextPicks() {
  const st = await huntState();
  const pool = await huntPool();
  const shown = { ...(st.shown || {}) };
  for (const i of hunt.nextPicks(pool, { shown })) shown[i.id] = Date.now();
  const keep = Object.fromEntries(Object.entries(shown).filter(([, t]) => Date.now() - t < 3 * 86400000));
  await chrome.storage.local.set({ [HUNT_KEY]: { ...st, shown: keep } });
  return { ok: true };
}

export const __huntForTest = { search: (q, d) => huntSearch(q, d), mark: (id, s) => huntMark(id, s), view: () => huntView() };

/** One BHW search, on a tap only, inside the hourly cap. */
async function huntSearch(term, days = 7) {
  const cfg = await getConfig();
  const q = String(term || '').trim().slice(0, 60);
  if (!q) return { error: 'type a word to search' };
  if (await radarPaused()) return { error: 'BHW showed a check a moment ago - search waits until the pause ends' };
  if (hunt.pagesLeft(await readLog()) < 1) return { error: `${hunt.PAGES_PER_HOUR} BHW pages already this hour - try again a little later` };
  try {
    const page = await huntReadInTab(searchUrl(q, { days }), extractRadarSearch);
    const rows = (page.rows || []).map((r) => ({ ...r, forum: r.forum || r.section || '' }));
    const merged = hunt.mergeRows(await huntPool(), rows, { focus: huntFocus(cfg), source: 'search' });
    await chrome.storage.local.set({ [HUNT_POOL_KEY]: merged.pool });
    const ids = rows.map((r) => String(r.threadId)).filter((id) => merged.pool[id]);
    await huntQueuePush(ids);
    huntPushNow().catch(() => {});
    return { ok: true, ids, fresh: merged.fresh.length };
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    return { error: e.message };
  }
}

// ------------------------------------------------- 1.17: blocks on a schedule, "brief N"
async function blocksCfg() {
  const rc = await getRadarCfg();
  const blocks = Array.isArray(rc.blocks) && rc.blocks.length ? rc.blocks : DEFAULT_BLOCKS.map((b) => ({ ...b, on: false }));   // families are the engine since 1.18; blocks are opt-in
  return { rc, blocks };
}

/** Board ids for slugs, read once from BHW's forum list and kept. */
async function resolvedBoards(block, rc) {
  let boards = resolveBoards(block.boards, rc.forumList || []);
  if (boards.some((b) => !b.id)) {
    try {
      const got = await readInTab('https://www.blackhatworld.com/forums/', extractForumList);
      if (got.boards && got.boards.length) { await setRadarCfg({ forumList: got.boards.slice(0, 400) }); boards = resolveBoards(block.boards, got.boards); }
    } catch (e) { if (/blocked/i.test(e.message)) throw e; }
  }
  return boards.filter(boardAllowed);
}

/** One block: page 1 of each of its boards, one message, plus "they answered you" when it applies. */
export async function runBlock(blockId, { force = false, fast = false } = {}) {
  if (await hafBusy()) return { skipped: 'haf' };
  const { rc, blocks } = await blocksCfg();
  const block = blocks.find((b) => b.id === blockId);
  if (!block) return { error: `no block "${blockId}"` };
  if (!block.on && !force) return { skipped: 'off' };
  let st = await getRadar();
  if (st.blockRunning && Date.now() - st.blockRunning < 10 * 60000) return { skipped: 'busy' };
  if (await radarPaused()) return { skipped: 'wall' };
  await setRadar({ ...st, blockRunning: Date.now() });
  const gap = () => (fast ? Promise.resolve() : new Promise((r) => setTimeout(r, 2500 + Math.random() * 2500)));
  const tabOpts = fast ? { settleMs: 0 } : {};
  try {
    const boards = await resolvedBoards(block, rc);
    const pages = [];
    for (const board of boards) {
      const page = await readInTab(boardUrl(board), extractRadarListing, tabOpts);
      if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
      pages.push({ board, rows: page.rows || [] });
      await gap();
    }
    await refreshParticipated({ fast });
    st = await getRadar();
    const { items, back } = pickBlock(pages, st, compileWords(rc.words), { muted: rc.muted });
    const cfg = await getConfig();
    const canSend = cfg.telegramChatId && (await telegram.hasToken());
    const names = boards.map((b) => b.name);
    let ordered = blockOrder(items, names);
    { const chk = await mineInThreads(ordered, cfg, { fast }); const drop = new Set(chk.mine.map((q) => q.threadId)); if (drop.size) { ordered = ordered.filter((q) => !drop.has(q.threadId)); for (let i = items.length - 1; i >= 0; i--) if (drop.has(items[i].threadId)) items.splice(i, 1); } }
    let sent = 0;
    if (ordered.length && canSend) {
      const mid = await telegram.sendCard(cfg.telegramChatId, formatBlock(block.name, items, names, { count: countToday(st), target: rc.dailyTarget, traffic: await trafficLineNow(), families: rc.families }), batchKeyboard(ordered));
      const cards = { ...(st.cards || {}) };
      if (mid) cards[String(mid)] = { kind: 'batch', ids: ordered.map((q) => q.threadId), at: Date.now(), items: Object.fromEntries(ordered.map((q) => [q.threadId, { threadId: q.threadId, url: q.url, title: q.title, section: q.section, startedAt: q.startedAt, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount, brief: null }])) };
      const queue = { ...st.queue }; const seenActivity = { ...(st.seenActivity || {}) };
      for (const q of ordered) { if (!queue[q.threadId]) queue[q.threadId] = { ...q, views: null, shown: 1, shownAt: Date.now(), brief: null, firstSeen: Date.now() }; seenActivity[q.threadId] = ms(q.lastActivityAt); }
      st = { ...markSent({ ...st, queue, seenActivity: Object.fromEntries(Object.entries(seenActivity).slice(-2000)), lastMessageId: mid }, ordered.map((q) => q.threadId)), cards: Object.fromEntries(Object.entries(cards).filter(([, v]) => v && v.ids).slice(-100)) };
      sent = ordered.length;
    }
    if (back.length && canSend) {
      await telegram.sendCard(cfg.telegramChatId, formatAnswered(back), batchKeyboard(back.map((b) => ({ threadId: b.threadId, url: b.url })), Object.fromEntries(back.map((b) => [b.threadId, 'replied']))));
      const backSent = { ...(st.backSent || {}) }; for (const b of back) backSent[b.threadId] = ms(b.lastActivityAt);
      st = { ...st, backSent };
    }
    await saveRadar({ ...st, blockRunning: 0, blockRuns: { ...(st.blockRuns || {}), [block.id]: Date.now() } });
    await log(`Reply Radar ${block.name}: ${boards.length} boards, ${pages.reduce((n, p) => n + p.rows.length, 0)} threads on page 1, ${sent} in the message${back.length ? `, ${back.length} answered you` : ''}`);
    return { ok: true, sent, back: back.length, boards: boards.length };
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    await log(`Reply Radar ${block.name}: ${e.message}`, 'error');
    return { error: e.message };
  } finally { const cur = await getRadar(); if (cur.blockRunning) await setRadar({ ...cur, blockRunning: 0 }); }
}
const ms = (iso) => { const n = new Date(iso || 0).getTime(); return isFinite(n) ? n : 0; };

/** Tests only. */
let fastRuns = false;
export const __blocksTickForTest = (fast = true) => { fastRuns = fast; return blocksTick(); };
export const __familiesTickForTest = (fast = true) => { fastRuns = fast; return familiesTick(); };

// ------------------------------------------------- 1.18: families, every 20 minutes
async function familiesCfg() { const rc = await getRadarCfg(); return { rc, families: mergeFamilies(rc.fams) }; }

/**
 * One family run: 3 rotating terms through BHW search (signed in), page 1 of
 * its home boards, merged, gated by Claude only when there is a surplus, one
 * message with HOT first and at least 3 (seen-before threads top it up). The
 * rest of the candidates wait on the Radar page as the held list.
 */
export async function runFamily(famId, { force = false, fast = false, more = false } = {}) {
  if (await hafBusy()) return { skipped: 'haf' };
  const { rc, families } = await familiesCfg();
  const f = families.find((x) => x.id === famId);
  if (!f) return { error: `no family "${famId}"` };
  let st = await getRadar();
  if (st.famRunning && Date.now() - st.famRunning < 10 * 60000) return { skipped: 'busy' };
  if (await radarPaused()) return { skipped: 'wall' };
  await setRadar({ ...st, famRunning: Date.now() });
  const gap = () => (fast ? Promise.resolve() : new Promise((r) => setTimeout(r, 2500 + Math.random() * 2500)));
  const tabOpts = fast ? { settleMs: 0 } : {};
  let cost = 0;
  try {
    const cfg = await getConfig();
    // 1. search, rotating terms
    const idx = (st.termIdx || {})[f.id] || 0;
    const { terms, idx: nextIdx } = nextTerms(f, idx, 3);
    let searchRows = [], loggedIn = true;
    for (const term of terms) {
      const page = await readInTab(searchUrl(term, { days: 14 }), extractRadarSearch, tabOpts);
      if (!page.loggedIn) { loggedIn = false; break; }
      searchRows.push(...(page.rows || []));
      await gap();
    }
    // 2. home boards
    const pages = [];
    for (const board of (f.boards || []).filter(boardAllowed)) {
      const page = await readInTab(boardUrl(board), extractRadarListing, tabOpts);
      if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
      pages.push({ board, rows: page.rows || [] });
      await gap();
    }
    await refreshParticipated({ fast });
    st = await getRadar();
    let { fresh, seenBefore } = familyCandidates(f, { searchRows, pages }, st, { muted: rc.muted });
    const found = fresh.length;
    // 3. the Claude gate, only when there is more than a message's worth
    let gated = 0;
    const claudeOk = await radarClaudeOk();
    if (fresh.length > GATE_ABOVE && rc.gate !== false && claudeOk.ok) {
      try {
        const a = await askClaude(GATE_SYSTEM, gatePrompt(f, fresh), { maxTokens: 1500, timeoutMs: 60000 });
        cost += a.cost || 0;
        const scores = parseGate(a.text);
        if (Object.keys(scores).length) { fresh = fresh.map((c) => ({ ...c, score: scores[c.threadId] ?? null })); const keep = fresh.filter((c) => c.score == null || c.score >= 7); gated = fresh.length - keep.length; fresh = keep.sort((a, b) => (a.hot === b.hot ? (b.score || 0) - (a.score || 0) : a.hot ? -1 : 1)); }
      } catch (e) { await log(`Reply Radar ${f.name}: gate skipped (${e.message})`); }
    }
    // Your username inside the threads about to go out (page 1 and the last page): yours are dropped and replaced from the rest.
    let items = chooseFamilyItems(fresh, seenBefore);
    let pool = [...fresh, ...seenBefore.map((c) => ({ ...c, seenBefore: true }))].filter((c) => !items.some((q) => q.threadId === c.threadId));
    let skippedMine = 0, unchecked = 0, readsDone = 0;
    for (let round = 0; round < 3; round++) {
      const chk = await mineInThreads(items, cfg, { fast });
      readsDone += chk.reads; unchecked += chk.unchecked; skippedMine += chk.mine.length;
      if (!chk.mine.length) { items = chk.keep; break; }
      const need = Math.max(FAMILY_MIN, chk.keep.length + chk.mine.length) - chk.keep.length;
      const mineIds = new Set(chk.mine.map((q) => q.threadId));
      pool = pool.filter((c) => !mineIds.has(c.threadId));
      items = [...chk.keep, ...pool.splice(0, need)];
    }
    const partNow = (await getRadar()).participated || {};
    fresh = fresh.filter((c) => !items.some((q) => q.threadId === c.threadId) && !(c.threadId in partNow));
    const held = fresh;
    const canSend = cfg.telegramChatId && (await telegram.hasToken());
    let sent = 0;
    if (items.length && canSend) {
      // The full command list once a day, before the day's first family message, so the words are never far away.
      const today = new Date().toLocaleDateString('en-CA');
      if (st.helpDay !== today) { await telegram.say(cfg.telegramChatId, RADAR_HELP, { html: true }); st = { ...st, helpDay: today }; }
      const funnel = `Found ${found}${claudeOk.ok ? '' : ' · gate off (Claude kept for HAF)'}${skippedMine ? ` · ${skippedMine} you already replied to skipped` : ''}${unchecked ? ` · ${unchecked} not checked` : ''}${st.partOk ? ` · ${Object.keys(st.participated || {}).length} replied threads on file` : ' · could not read your replied list'}${!loggedIn ? ' (boards only: this Chrome is signed out of BHW, so search was skipped)' : ''} · gated ${gated} · sent ${items.length} · held ${held.length}`;
      const mid = await telegram.sendCard(cfg.telegramChatId, formatFamily(f, items, { count: countToday(st), target: rc.dailyTarget, traffic: await trafficLineNow(), funnel, families: rc.families }), batchKeyboard(items));
      const cards = { ...(st.cards || {}) };
      if (mid) cards[String(mid)] = { kind: 'batch', ids: items.map((q) => q.threadId), at: Date.now(), items: Object.fromEntries(items.map((q) => [q.threadId, { threadId: q.threadId, url: q.url, title: q.title, section: q.section, startedAt: q.startedAt, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount, brief: null }])) };
      const queue = { ...st.queue }; const seenActivity = { ...(st.seenActivity || {}) };
      for (const q of items) { if (!queue[q.threadId]) queue[q.threadId] = { ...q, views: null, shown: 1, shownAt: Date.now(), brief: null, firstSeen: Date.now() }; seenActivity[q.threadId] = ms(q.lastActivityAt); }
      st = { ...markSent({ ...st, queue, seenActivity: Object.fromEntries(Object.entries(seenActivity).slice(-2000)), lastMessageId: mid }, items.map((q) => q.threadId)), cards: Object.fromEntries(Object.entries(cards).filter(([, v]) => v && v.ids).slice(-100)) };
      sent = items.length;
    }
    await saveRadar({ ...st, famRunning: 0, famRuns: { ...(st.famRuns || {}), [f.id]: Date.now() }, termIdx: { ...(st.termIdx || {}), [f.id]: nextIdx },
      held: { ...(st.held || {}), [f.id]: held.slice(0, 40).map((c) => ({ ...c, at: Date.now() })) } });
    await log(`Reply Radar ${f.name}: terms ${terms.join(', ')} · ${searchRows.length} search rows, ${pages.reduce((n, p) => n + p.rows.length, 0)} board rows · found ${found}, gated ${gated}, sent ${sent}, held ${held.length}${cost ? ` ($${cost.toFixed(3)})` : ''}${loggedIn ? '' : ' · signed out, boards only'}`);
    return { ok: true, sent, found, gated, held: held.length, loggedIn, terms };
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    await log(`Reply Radar ${f.name}: ${e.message}`, 'error');
    return { error: e.message };
  } finally { const cur = await getRadar(); if (cur.famRunning) await setRadar({ ...cur, famRunning: 0 }); }
}

/** The minute tick: one family every 20 minutes - a pinned one that waited an hour first, else the longest-waiting. */
async function familiesTick() {
  const { rc, families } = await familiesCfg();
  if (!rc.on || rc.familiesOn === false) return;
  const st = await getRadar();
  const every = Math.max(10, Number(rc.familyEvery) || FAMILY_EVERY_MIN) * 60000;
  if (st.famAt && Date.now() - st.famAt < every) return;
  const f = pickNextFamily(families, st.famRuns || {}, Date.now());
  if (!f) return;
  await setRadar({ ...st, famAt: Date.now() });
  alive(() => runFamily(f.id, { fast: fastRuns })).catch(() => {});
}

/** The minute tick: each block runs once an hour, from its minute on. */
async function blocksTick() {
  const { rc, blocks } = await blocksCfg();
  if (!rc.on) return;
  const st = await getRadar();
  const now = new Date(Date.now()); const hourKey = Math.floor(now.getTime() / 3600000);
  for (const b of blocks) {
    if (!b.on) continue;
    if (now.getMinutes() < (Number(b.minute) || 0)) continue;
    const lastRun = (st.blockRuns || {})[b.id] || 0;
    if (Math.floor(lastRun / 3600000) === hourKey) continue;
    await setRadar({ ...st, blockRuns: { ...(st.blockRuns || {}), [b.id]: Date.now() } });   // claimed for this hour before the read starts
    alive(() => runBlock(b.id, { fast: fastRuns })).catch(() => {});
    return;                                              // one block per tick; the next one gets the next minute
  }
}

/** "brief 3": Claude's asked / already said / missing for thread 3 of the last message. */
async function briefCommand(n, cfg) {
  const st = await getRadar(); const rc = await getRadarCfg();
  const card = st.cards?.[String(st.lastMessageId)];
  const id = card?.ids?.[n - 1];
  if (!id) { await telegram.say(cfg.telegramChatId, `No thread ${n} in the last message.`); return; }
  const q = card.items?.[id] || st.queue[id] || { threadId: id, url: st.replied[id]?.url, title: st.replied[id]?.title || '' };
  if (!q.url) { await telegram.say(cfg.telegramChatId, `Thread ${n} has no link saved.`); return; }
  if (await radarPaused()) { await telegram.say(cfg.telegramChatId, 'BHW showed a wall recently; try again in a while.'); return; }
  { const c = await radarClaudeOk(); if (!c.ok) { await telegram.say(cfg.telegramChatId, `Claude's remaining budget today ($${Number(c.remaining || 0).toFixed(2)}) is kept for HAF's screen. Briefs come back tomorrow, or raise the limit in Settings.`); return; } }
  try {
    const first = await readInTab(q.url, extractThread, { lane: 'user' });
    let replies = first.replies || [];
    const pagesIn = Math.ceil(((Number(q.replyCount) || 0) + 1) / 20);
    if (pagesIn > 1) { const lastPage = await readInTab(`${q.url}page-${pagesIn}`, extractThread); replies = [...replies.slice(0, 4), { author: lastPage.firstAuthor, text: lastPage.body }, ...(lastPage.replies || [])]; }
    const a = await askClaude(BRIEF_SYSTEM, briefPrompt([{ threadId: id, title: q.title, starter: first.starter || first.firstAuthor, author: q.author, body: first.body, replies }]), { maxTokens: 4000, timeoutMs: 90000 });
    const b = parseBriefs(a.text)[String(id)];
    if (!b) { await telegram.say(cfg.telegramChatId, 'Claude did not return a summary for it. Try once more.'); return; }
    const lines = [`📝 <b>${h(q.title)}</b>`, ''];
    if (b.asked) lines.push(`Asked: ${h(b.asked)}`);
    if (b.said && b.said.length) lines.push(`Already said: ${b.said.map((x) => `${h(x.point)} (${x.n})`).join('; ')}`); else lines.push('Already said: nothing yet');
    if (b.back) lines.push(`Starter asked again: ${h(b.back)}`);
    if (b.gap) lines.push(`Missing: ${h(b.gap)}`);
    await telegram.sendCard(cfg.telegramChatId, lines.join('\n'), batchKeyboard([{ threadId: id, url: q.url }]));
    await log(`Reply Radar brief for "${q.title}" ($${Number(a.cost || 0).toFixed(3)})`);
  } catch (e) { if (/blocked/i.test(e.message)) await radarWall(e.message); await telegram.say(cfg.telegramChatId, `Could not make the brief: ${e.message}`); }
}
const h = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The minute tick: is a batch due? Never blocks the tick - the run is its own job. */
async function radarTick() {
  const cfg = await getRadarCfg();
  if (!cfg.on) return;
  const st = await getRadar();
  const every = Math.max(30, Number(cfg.everyMinutes) || 60) * 60000;
  if (st.lastTryAt && Date.now() - st.lastTryAt < every) return;
  alive(() => runRadar()).catch(() => {});
}

/** One sweep and one batch. `send: false` reads and queues only (the page's Refresh). `fast` drops the human pauses - tests only. */
export async function runRadar({ send = true, fast = false } = {}) {
  if (await hafBusy()) return { skipped: 'haf' };
  const cfg = await getConfig();
  const rc = await getRadarCfg();
  let st = await getRadar();
  if (st.running && Date.now() - st.running < 10 * 60000) return { skipped: 'busy' };
  const until = await radarPaused();
  if (until) return { skipped: 'wall', until };
  st = { ...st, running: Date.now(), ...(send ? { lastTryAt: Date.now() } : {}) };
  await setRadar(st);
  const gap = () => (fast ? Promise.resolve() : new Promise((r) => setTimeout(r, 2500 + Math.random() * 2500)));
  const tabOpts = fast ? { settleMs: 0 } : {};
  let cost = 0, read = 0, note = '';
  try {
    // 1. The eight section pages.
    const rx = compileWords(rc.words);
    const pages = [];
    for (const section of RADAR_SECTIONS) {
      if (RADAR_NEVER.test(section.url)) continue;
      const page = await readInTab(section.url, extractRadarListing, tabOpts);
      if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
      pages.push({ section, rows: page.rows || [] });
      read += (page.rows || []).length;
      await gap();
    }
    st = await saveRadar({ ...foldSweep(st, pages, rx, { general: rc.general === true, muted: rc.muted }), running: st.running, lastTryAt: st.lastTryAt });
    if (!send) return { ok: true, read, queued: Object.keys(st.queue).length };

    // 2. The batch, and what is already in each of its threads.
    const want = Math.min(5, Math.max(1, Number(rc.perBatch) || 3));
    let batch = pickBatch(st, { n: want, muted: rc.muted });
    const { bhwMe = '' } = await chrome.storage.local.get('bhwMe');
    const me = String(cfg.bhwUsername || bhwMe || cfg.boundAccount || '').toLowerCase();
    const texts = [];
    if (rc.briefs !== false && (await radarClaudeOk()).ok) {
      const tried = new Set();
      // Two rounds: a pick that turns out to carry your reply already is dropped and replaced once.
      for (let round = 0; round < 2; round++) {
        for (const q of batch) {
          if (q.brief || tried.has(q.threadId)) continue;      // nothing new on it since the last brief
          tried.add(q.threadId);
          try {
            const first = await readInTab(q.url, extractThread, tabOpts);
            let replies = first.replies || [];
            const pagesIn = Math.ceil(((Number(q.replyCount) || 0) + 1) / 20);
            if (pagesIn > 1) { await gap(); const lastPage = await readInTab(`${q.url}page-${pagesIn}`, extractThread, tabOpts); replies = [...replies.slice(0, 4), ...[{ author: lastPage.firstAuthor, text: lastPage.body }, ...(lastPage.replies || [])]]; }
            // Your name is already in it (the section page did not show that): out, quietly.
            if (me && replies.some((r) => String(r.author || '').toLowerCase() === me)) { st = { ...st, queue: Object.fromEntries(Object.entries(st.queue).filter(([id]) => id !== q.threadId)), replied: { ...st.replied, [q.threadId]: { at: Date.now(), title: q.title, section: q.section, url: q.url } } }; continue; }
            texts.push({ threadId: q.threadId, title: q.title, starter: first.starter || first.firstAuthor || q.author, author: q.author, body: first.body, replies });
          } catch (e) { if (/blocked/i.test(e.message)) throw e; }
          await gap();
        }
        const kept = batch.filter((q) => st.queue[q.threadId]);
        if (kept.length === batch.length) break;
        batch = pickBatch(st, { n: want, muted: rc.muted });
      }
      batch = batch.filter((q) => st.queue[q.threadId]);
      if (texts.length) {
        try {
          const a = await askClaude(BRIEF_SYSTEM, briefPrompt(texts), { maxTokens: 4000, timeoutMs: 90000 });
          cost = a.cost || 0;
          const briefs = parseBriefs(a.text);
          const queue = { ...st.queue };
          for (const [id, b] of Object.entries(briefs)) if (queue[id]) queue[id] = { ...queue[id], brief: b, briefAt: queue[id].lastActivityAt };
          st = { ...st, queue };
          batch = batch.map((q) => st.queue[q.threadId] || q);
        } catch (e) { note = ` (no briefs: ${e.message})`; }
      }
    }
    if (!batch.length) { await saveRadar({ ...st, running: 0 }); await log(`Reply Radar: ${read} threads read, nothing new to send`); return { ok: true, read, sent: 0 }; }

    // 3. Three cards, like HAF's: one per thread, each with its own buttons.
    if (!cfg.telegramChatId || !(await telegram.hasToken())) { await saveRadar({ ...st, running: 0 }); await log('Reply Radar: batch ready on the Radar page - Telegram is not set up, so no cards were sent', 'error'); return { ok: true, read, sent: 0 }; }
    st = await saveRadar(st);                             // your taps during the reads win: a replied thread is not sent
    batch = batch.filter((q) => st.queue[q.threadId]);
    if (!batch.length) { await saveRadar({ ...st, running: 0 }); return { ok: true, read, sent: 0 }; }
    const count = countToday(st), cards = { ...(st.cards || {}) };
    let sent = 0;
    // The first cards of the day come after the list of words you can send.
    const today = new Date().toLocaleDateString('en-CA');
    if (st.helpDay !== today) { await telegram.say(cfg.telegramChatId, RADAR_HELP, { html: true }); st = { ...st, helpDay: today }; }
    // One message for the whole batch (1.14.1): three threads, buttons per thread, keyword ideas at the end.
    const mid = await telegram.sendCard(cfg.telegramChatId, formatBatchMessage(batch, { count, target: rc.dailyTarget, families: rc.families }), batchKeyboard(batch));
    // A slim copy of what the message shows, so a tap can redraw it even after the thread leaves the queue.
    if (mid) cards[String(mid)] = { kind: 'batch', ids: batch.map((q) => q.threadId), at: Date.now(), items: Object.fromEntries(batch.map((q) => [q.threadId, { threadId: q.threadId, url: q.url, title: q.title, section: q.section, startedAt: q.startedAt, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount, brief: q.brief || null }])) };
    sent = batch.length;
    st = await saveRadar({ ...markSent(markShown(st, batch.map((q) => q.threadId)), batch.map((q) => q.threadId)), cards: Object.fromEntries(Object.entries(cards).filter(([, v]) => v && v.ids).slice(-100)), running: 0 });
    await log(`Reply Radar: ${read} threads read, ${Object.keys(st.queue).length} in the queue, ${sent} thread(s) in one message${cost ? ` ($${Number(cost).toFixed(3)})` : ''}${note}`);
    return { ok: true, read, sent, cost };
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    await log(`Reply Radar: ${e.message}`, 'error');
    return { error: e.message };
  } finally {
    const cur = await getRadar();
    if (cur.running) await setRadar({ ...cur, running: 0 });
  }
}

/** A tap on a Radar card: "I replied" or "Not relevant". Returns the toast. */
async function radarTap(ev, cfg) {
  const rc = await getRadarCfg();
  let st = await getRadar();
  const id = String(ev.threadId || '');
  const q = st.queue[id] || st.replied[id] || { title: '', url: '' };
  const replied = ev.action === 'rr';
  if (replied) { if (!st.replied[id] || !st.counted?.[id]) st = markReplied(st, id); }
  else st = markHidden(st, id);
  const card = st.cards?.[String(ev.messageId)];
  const done = { ...(card?.done || {}), [id]: replied ? 'replied' : 'hidden' };
  if (card) st = { ...st, cards: { ...st.cards, [String(ev.messageId)]: { ...card, done } } };
  await setRadar(st);
  if (card && card.ids) {
    // The message holds several threads: redraw it with this one marked and its buttons gone.
    const items = card.ids.map((tid) => card.items?.[tid] || st.queue[tid] || (st.replied[tid] ? { threadId: tid, ...st.replied[tid], replyCount: 0 } : null)).filter(Boolean);
    const text = card.kind === 'search' ? formatClusterMessage(card.clusters || [], card.rows || [], { keyword: card.keyword, count: countToday(st), target: rc.dailyTarget, done, families: rc.families })
      : formatBatchMessage(items, { count: countToday(st), target: rc.dailyTarget, done, families: rc.families });
    await telegram.editCard(ev.chatId, ev.messageId, text, card.kind === 'search' ? batchKeyboard((card.clusters || []).map((c) => (card.rows || []).find((r) => String(r.threadId) === c.ids[0])).filter(Boolean), done) : batchKeyboard(items, done));
  } else {
    await telegram.editCard(ev.chatId, ev.messageId, settledCard(q, replied ? 'replied' : 'hidden', { count: countToday(st), target: rc.dailyTarget }));
  }
  return replied ? `Marked as replied. Today: ${countToday(st)} of ${rc.dailyTarget}.` : 'Hidden - it will not be shown again.';
}

const setRadarCfg = async (patch) => { const { [RADAR_CFG]: c = {} } = await chrome.storage.local.get(RADAR_CFG); await chrome.storage.local.set({ [RADAR_CFG]: { ...c, ...patch } }); };

/**
 * "next casino" - the whole forum, live, for one keyword and its family, grouped
 * into clusters, best thread per cluster, never a thread you have seen before.
 * HAF's own "next" / "next 5" (a number or nothing) is untouched: only a word
 * after "next" comes here.
 */
async function radarSearch(keyword, n, cfg) { return kwRun(keyword, cfg); }   // 1.30: every search word = one BHW search for that word, counts first, then your pick

/**
 * 1.30: "casino" -> one BHW search for that word only (threads, newest first, last 30 days), up to 3 result pages,
 * 20-35 s apart. Duplicates removed. A count summary with buttons goes to Telegram; the tapped group comes as a
 * list (kwTap). Inside the hourly request budget, never while BHW's check is up.
 */
const KW_LAST = 'kwLast', KW_SHOWN = 'kwShown', KW_SNAP = 'kwSnap';
async function kwRun(keyword, cfg, range = null) {
  const chat = cfg.telegramChatId;
  const kw = String(keyword || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!kw) return;
  if (range && range.error) { await telegram.say(chat, `🔎 ${range.error}`); return; }
  const until = await radarPaused();
  if (until) { await telegram.say(chat, `🔎 BHW's check is up, so searching waits (next re-check ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}). Send "${kw}" again after that. HAF keeps its place.`); return; }
  const budget = await askPagesLeft();
  if (budget.left < kws.KW_PAGES) { await telegram.say(chat, `🔎 Searches used ${niche.ASK_PAGES_PER_HOUR} BHW pages this hour (the safe limit, ${Math.floor(niche.ASK_PAGES_PER_HOUR / kws.KW_PAGES)} searches). Send "${kw}" again in ${budget.waitMin} min.`); return; }
  const maxPages = range ? kws.KW_RANGE_PAGES : kws.KW_PAGES;
  await telegram.say(chat, `🔎 Searching BHW for <b>${h(kw)}</b>${range ? `, <b>${h(range.label)}</b>` : ''}: up to ${maxPages} pages${range ? ' (stops when those days run out)' : ''} + ${kws.KW_ACTIVE_PAGES} for older threads with new replies, slowly (about 30 s a page). Counts first, then you pick.`, { html: true });
  await jobStart(`Search: ${kw}${range ? ` (${range.label})` : ''}`);
  const rows = [], rowsB = [];
  let more = false;
  // 1.32.8: a day or dates after the word -> BHW's own Newer than / Older than boxes, then only those days are kept
  let titlePages = 0;
  let pages = 0, stopped = '', url = range ? `${kws.rangeUrl(kw, range.from, range.to)}&grouped=1` : `${searchUrl(kw, { days: kws.KW_DAYS, titleOnly: true })}&grouped=1`;   // 1.32.2: titles only - every hit is a thread with its reply count (a hit in a reply has none)
  try {
    for (let p = 1; p <= maxPages && url; p++) {
      if (p > 1) await new Promise((r) => setTimeout(r, gapMs()));
      await noteAsk(); pages++;
      const page = await readInTab(url, extractRadarSearch, { lane: 'user' });
      if (page && page.loggedIn === false) throw new Error('signed out of BHW');
      rows.push(...(page.rows || []));
      more = !!page.next;
      if (!page.next || !(page.rows || []).length) break;
      url = searchPage(page.url || '', p + 1);
    }
    // 1.36.5: the title search only finds threads STARTED in those days. Two more pages of BHW's full search (newest
    // posts first) find the older threads with the word in the title that got new replies (owner 26 Dec, "iptv").
    titlePages = pages;
    url = range ? kws.rangeUrl(kw, range.from, range.to, { titleOnly: false }) : searchUrl(kw, { days: kws.KW_DAYS });
    for (let p = 1; p <= kws.KW_ACTIVE_PAGES && url; p++) {
      await new Promise((r) => setTimeout(r, gapMs()));
      await noteAsk(); pages++;
      const page = await readInTab(url, extractRadarSearch, { lane: 'user' });
      if (page && page.loggedIn === false) throw new Error('signed out of BHW');
      rowsB.push(...(page.rows || []));
      if (!page.next || !(page.rows || []).length) break;
      url = searchPage(page.url || '', p + 1);
    }
  } catch (e) {
    stopped = e.message;
    if (/blocked/i.test(e.message)) await wall(e.message);
    await log(`Search ${kw}: ${e.message}`, 'error');
  } finally { await jobEnd(); }
  if (/signed out/.test(stopped)) { await telegram.say(chat, '🔎 This Chrome is signed out of BHW, so search is unavailable. Sign in to BHW on the server and send it again.'); return; }
  const a = kws.dedupe(range ? kws.inRange(rows, range.from, range.to, zoneOf(cfg)) : rows);
  const b = kws.activeItems(range ? kws.inRange(rowsB, range.from, range.to, zoneOf(cfg)) : rowsB, kw, new Set(a.items.map((i) => i.threadId)));
  const items = [...a.items, ...b.items], dupes = a.dupes;
  const { [KW_SHOWN]: shown = {} } = await chrome.storage.local.get(KW_SHOWN);
  const { [KW_SNAP]: snap = {} } = await chrome.storage.local.get(KW_SNAP);
  const marked = kws.applyMetrics(kws.markSeen(items, shown), snap);   // 1.31.2: pages, replies a day, growth since last look
  const g = kws.groupsOf(marked);
  await chrome.storage.local.set({ [KW_SNAP]: kws.updateSnap(snap, items) });
  await chrome.storage.local.set({ [KW_LAST]: { kw, at: Date.now(), groups: g } });
  const online = await onlineLine(false).catch(() => '');
  let text = kws.formatSummary(kw, g, { total: items.length, dupes, pages, online, when: range ? range.label : '' });
  if (more && !stopped) text += `\n\nℹ️ BHW has more results after ${titlePages || pages} pages${range ? ' - send fewer days to see them all' : ''}.`;
  if (stopped) text += `\n\n⚠️ Stopped after ${pages} page${pages === 1 ? '' : 's'}: ${/blocked/i.test(stopped) ? 'BHW showed its check - everything pauses and re-checks every 10 min' : h(stopped)}`;
  await telegram.sendCard(chat, text, kws.summaryKeyboard(g));
  await log(`Search "${kw}"${range ? ` ${range.from}..${range.to}` : ''}: ${pages} page(s), ${items.length} thread(s), ${dupes} duplicate(s) removed`);
}
/** A button under the summary: send that group's list, then remember what was shown. */
async function kwTap(ev, cfg) {
  const key = String(ev.threadId || '');
  const isNew = ev.action === 'nw';
  const store = isNew ? NEW_LAST : KW_LAST;
  const { [store]: last } = await chrome.storage.local.get(store);
  if (!last || !last.groups || !last.groups[key]) return 'That search is gone - send the word again.';
  if (Date.now() - last.at > kws.KW_LAST_HOURS * 3600000) return isNew ? 'That list is old - send "new" again for fresh numbers.' : 'That search is old - send the word again for fresh numbers.';
  const { [KW_SHOWN]: shown = {} } = await chrome.storage.local.get(KW_SHOWN);
  const list = kws.order(kws.markSeen(last.groups[key], shown));   // marked again: a list tapped twice shows (1) the second time
  await telegram.sendCard(cfg.telegramChatId, kws.formatList(last.kw, key, list, { tz: zoneOf(cfg), label: isNew ? kws.TOPIC_LABELS[key] : '' }), null);
  await chrome.storage.local.set({ [KW_SHOWN]: kws.remember(shown, list.slice(0, kws.fitCount(list, { tz: zoneOf(cfg) }))) });   // only what actually fitted counts as shown
  return `${isNew ? kws.TOPIC_LABELS[key] : kws.LABELS[key]}: ${list.length}`;
}
export const __kwRunForTest = (kw, cfg, range) => { fastRuns = true; return kwRun(kw, cfg, range); };
export const __kwTapForTest = kwTap;
export const __takeAskForTest = (body, cfg) => { fastRuns = true; return takeAsk({ kind: 'reply', body }, cfg); };

const NICHE_SHOWN = 'nicheShown', ASK_LOG = 'askReads';
const gapMs = () => (fastRuns ? 0 : 20000 + Math.random() * 15000);   // 20-35 s between any two pages: a person reading, never a burst
async function askPagesLeft() {
  // 1.32.6: your requests are never refused - you search whenever you want. They still count toward the one hourly
  // total, so HAF and Want to Buy step back afterwards to keep BHW's checks away.
  return { left: 1000, waitMin: 0 };
}
async function noteAsk() {
  const { [ASK_LOG]: log0 = [] } = await chrome.storage.local.get(ASK_LOG);
  await chrome.storage.local.set({ [ASK_LOG]: [...log0.filter((t) => Date.now() - t < 3600000), Date.now()] });
}
/** "👥 Online 1,240 · traffic HIGH" from the saved readings; reads the online page itself at most once an hour, from the request budget. */
async function onlineLine(allowRead) {
  try {
    let { samples, meta } = await getPulse();
    if (allowRead && (!meta.lastReadAt || Date.now() - meta.lastReadAt > 3600000) && (await askPagesLeft()).left > 0) {
      await noteAsk(); await pulseRead({ force: true }).catch(() => {}); ({ samples, meta } = await getPulse());
    }
    const last = meta.last;
    if (!last || last.members == null || Date.now() - (last.ts || 0) > 3 * 3600000) return '';
    const label = pulse.labelOf(last.members, pulse.thresholds(samples));
    return `👥 Online ${Number(last.members).toLocaleString('en-US')}${label ? ` · traffic ${label.toUpperCase()}` : ''}`;
  } catch { return ''; }
}

/**
 * 1.29: one keyword -> up to 5 FRESH + 10 BUMPED threads, never one you were shown before (a bumped one comes back only
 * after a newer post). Reads at most 8 BHW pages, 20-35 s apart, and stops as soon as the list is full.
 * compare = run A, B, C and D each on their own and send the score table, then the combined list.
 */
async function nicheRun(keyword, cfg, { compare = false } = {}) {
  const chat = cfg.telegramChatId;
  const kw = String(keyword || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!kw) return;
  const until = await radarPaused();
  if (until) { await telegram.say(chat, `🔎 BHW asked us to slow down; reading again in ${Math.max(1, Math.ceil((until - Date.now()) / 60000))} min. HAF keeps working. Cleared BHW's check yourself in the server's Chrome? Send "resume".`); return; }
  const budget = await askPagesLeft();
  if (budget.left < 2) { await telegram.say(chat, `🔎 Your requests used ${niche.ASK_PAGES_PER_HOUR} BHW pages this hour (the safe limit). Send it again in ${budget.waitMin} min. HAF keeps working.`); return; }
  const maxPages = Math.min(compare ? niche.COMPARE_PAGES : niche.PAGES_PER_ASK, budget.left);
  const rc = await getRadarCfg();
  const terms = niche.familyTerms(kw, rc.searchFamilies || {});
  const rx = niche.relevanceRx(terms);
  const muted = (rc.muted || []).length ? new RegExp((rc.muted || []).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i') : null;
  const tz = zoneOf(cfg);
  const today = pulse.partsOf(Date.now(), tz).date;
  const bumpSince = (() => { let t = Date.now() - 24 * 3600000; for (let i = 0; i < 48 && pulse.partsOf(t, tz).date === pulse.partsOf(Date.now() - 24 * 3600000, tz).date; i++) t -= 3600000; return t + 3600000; })();   // start of yesterday, your clock
  void today;
  await telegram.say(chat, compare
    ? `🧪 Comparing 4 ways to find <b>${h(kw)}</b> threads, slowly: up to ${maxPages} BHW pages, about ${Math.ceil(maxPages * 0.5)} min. HAF keeps working.`
    : `🔎 Looking for fresh and bumped <b>${h(kw)}</b> threads: up to ${maxPages} BHW pages, slowly (about ${Math.ceil(maxPages * 0.5)} min). HAF keeps working.`, { html: true });
  await jobStart(`${compare ? 'Compare' : 'Search'}: ${kw}`);
  const all = new Map();
  const per = { A: new Map(), B: new Map(), C: new Map(), D: new Map() };
  const pagesBy = { A: 0, B: 0, C: 0, D: 0 };
  let read = 0, stopped = '';
  const st0 = await getRadar();
  const { [NICHE_SHOWN]: shown0 = {} } = await chrome.storage.local.get(NICHE_SHOWN);
  const shown = { ...Object.fromEntries(Object.entries(st0.sent || {}).map(([id, t]) => [id, { at: t, lastActivityAt: new Date(t).toISOString() }])), ...shown0 };
  const judge = (map) => niche.classify([...map.values()], { rx, shown, state: st0, bumpSince, muted });
  const full = () => { const r = judge(all); return r.fresh.length >= niche.FRESH_MAX && r.bumped.length >= niche.BUMPED_MAX; };
  const add = (rows, m) => { niche.addRows(all, rows, m); niche.addRows(per[m], rows, m); };
  try {
    // D: free - what was already read today.
    { const { newDay: store = {} } = await chrome.storage.local.get('newDay'); add(Object.values(store).filter((r) => rx && rx.test(r.title || '')), 'D'); }
    const hitForums = [];
    const read1 = async (m, url, func, after) => {
      if (read >= maxPages) return null;
      if (read) await new Promise((r) => setTimeout(r, gapMs()));
      await noteAsk(); read++; pagesBy[m]++;
      const page = await readInTab(url, func, { lane: 'user' });
      if (page && page.loggedIn === false) throw new Error('signed out of BHW');
      if (after) after(page);
      return page;
    };
    const search = async (m, term) => read1(m, searchUrl(term, { days: niche.SEARCH_DAYS, titleOnly: true }), extractRadarSearch, (p) => { for (const r of p.rows || []) hitForums.push(r.forum); add(p.rows, m); });
    const steps = [];
    steps.push(() => search('A', kw));
    const famWords = terms.filter((t) => t !== kw).slice(0, 3);
    let boardsDone = false;
    const boards = () => niche.boardsFor(kw, rc.forumList || [], hitForums);
    steps.push(async () => { boardsDone = true; const b = boards()[0]; if (b) await read1('C', boardUrl(b), extractRadarListing, (p) => add((p.rows || []).map((r) => ({ ...r, forum: r.forum || b.name, forumNode: r.forumNode || b.id })), 'C')); });
    if (famWords[0]) steps.push(() => search('B', famWords[0]));
    steps.push(async () => { const b = boards()[1]; if (b) await read1('C', boardUrl(b), extractRadarListing, (p) => add((p.rows || []).map((r) => ({ ...r, forum: r.forum || b.name, forumNode: r.forumNode || b.id })), 'C')); });
    if (famWords[1]) steps.push(() => search('B', famWords[1]));
    steps.push(async () => { const b = boards()[2]; if (b) await read1('C', boardUrl(b), extractRadarListing, (p) => add((p.rows || []).map((r) => ({ ...r, forum: r.forum || b.name, forumNode: r.forumNode || b.id })), 'C')); });
    if (famWords[2]) steps.push(() => search('B', famWords[2]));
    void boardsDone;
    for (const step of steps) {
      if (read >= maxPages) break;
      if (!compare && full()) break;
      await step();
    }
  } catch (e) {
    stopped = e.message;
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    await log(`Search ${kw}: ${e.message}`, 'error');
  } finally { await jobEnd(); }
  if (/signed out/.test(stopped)) { await telegram.say(chat, '🔎 This Chrome is signed out of BHW, so search is unavailable. Sign in to BHW on the server and send it again.'); return; }
  const res = judge(all);
  const online = await onlineLine(true);
  if (compare) {
    const scores = ['A', 'B', 'C', 'D'].map((m) => { const r = judge(per[m]); const vals = [...per[m].values()]; return { method: m, pages: pagesBy[m], fresh: r.fresh.length + r.moreFresh, bumped: r.bumped.length + r.moreBumped, relevant: vals.filter((c) => rx && rx.test(`${c.title} ${c.snippet || ''}`)).length, total: vals.length }; });
    const winner = niche.pickWinner(scores);
    await telegram.say(chat, niche.formatCompare(kw, scores, { winner }) + (stopped ? `\n\n⚠️ Stopped early: ${/blocked/i.test(stopped) ? 'BHW asked us to slow down - everything pauses for 2 hours' : stopped}` : ''), { html: true });
    const { nicheScores = {} } = await chrome.storage.local.get('nicheScores');
    await chrome.storage.local.set({ nicheScores: { ...nicheScores, [kw]: { at: Date.now(), scores, winner } } });
  }
  const items = [...res.fresh, ...res.bumped];
  const text = niche.formatNiche(kw, res, { online, pages: read }) + (stopped && !compare ? `\n\n⚠️ Stopped early: ${/blocked/i.test(stopped) ? 'BHW asked us to slow down - everything pauses for 2 hours' : stopped}` : '');
  if (!items.length) { await telegram.say(chat, text, { html: true }); return; }
  const mid = await telegram.sendCard(chat, text, batchKeyboard(items));
  const st = await getRadar();
  const cards = { ...(st.cards || {}) };
  if (mid) cards[String(mid)] = { kind: 'batch', ids: items.map((q) => q.threadId), at: Date.now(), items: Object.fromEntries(items.map((q) => [q.threadId, { threadId: q.threadId, url: q.url, title: q.title, section: q.forum, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount ?? 0, brief: null }])) };
  await saveRadar({ ...markSent(st, items.map((q) => q.threadId)), cards: Object.fromEntries(Object.entries(cards).filter(([, v]) => v && v.ids).slice(-100)) });
  const { [NICHE_SHOWN]: sh = {} } = await chrome.storage.local.get(NICHE_SHOWN);
  await chrome.storage.local.set({ [NICHE_SHOWN]: niche.remember(sh, items) });
  await log(`Search "${kw}": ${read} page(s), ${res.fresh.length} fresh + ${res.bumped.length} bumped sent`);
}
export const __nicheRunForTest = (kw, cfg, o) => { fastRuns = true; return nicheRun(kw, cfg, o); };
export const __fastForTest = (on = true) => { fastRuns = on; };
const SEARCH_PAGES_PER_HOUR = 10, SEARCH_MAX_PAGES = 5, SEARCH_DAYS = 14;
/** Page n of a BHW search result, the way BHW writes it: /search/45765323/?page=2&q=casino&o=relevance */
const searchPage = (firstUrl, n) => {
  try { const u = new URL(firstUrl); if (!/^\/search\/\d+\/?$/.test(u.pathname)) return ''; u.searchParams.set('page', String(n)); if (!u.searchParams.get('o')) u.searchParams.set('o', 'date'); return u.toString(); } catch { return ''; }
};

/** "radar", "radar on|off|now|help", "radar count 4", "next <word>", "family", "add", "drop", "mute", "unmute". True when the message was for Radar. */
export const __radarCommandForTest = (b, c) => radarCommand(b, c);
async function radarCommand(body, cfg) {
  const text = String(body || '').trim();
  let x;
  if (/^\/?(keywords?|categories|keyword list|kw)\s*[.!]?$/i.test(text)) { await telegram.sendCard(cfg.telegramChatId, kwl.categoriesText(), kwl.categoriesKeyboard()); return true; }   // 1.32
  if ((x = text.match(/^\/?compare\s+([a-z][a-z0-9 .+-]{1,40}?)\s*[.!]?$/i))) { await nicheRun(x[1].trim(), cfg, { compare: true }); return true; }
  if ((x = text.match(/^\/?next\s+([a-z][a-z0-9 .+-]{1,40}?)\s*(\d{1,2})?\s*[.!]?$/i)) && !/^(reset|all|more)$/i.test(x[1].trim())) { await radarSearch(x[1].trim(), x[2] ? Number(x[2]) : 0, cfg); return true; }
  if ((x = text.match(/^\/?family\s+([a-z][a-z0-9 .+-]{1,40})\s*$/i))) {
    const rc = await getRadarCfg(); const kw = x[1].toLowerCase().trim(); const f = familyFor(kw, rc.families);
    await telegram.say(cfg.telegramChatId, f ? `🔎 <b>${kw}</b> searches as: ${f.join(', ')}` : `🔎 No family for <b>${kw}</b> yet - "next ${kw}" builds one.`, { html: true });
    return true;
  }
  if ((x = text.match(/^\/?(add|drop)\s+([a-z][a-z0-9.+-]{1,30})\s+(.{2,40})$/i))) {
    const rc = await getRadarCfg(); const kw = x[2].toLowerCase().trim(); const w = x[3].toLowerCase().trim();
    const fam = mergeFamilies(rc.fams).find((y) => y.id === kw);
    if (fam) {                                            // one of the engine's families: edit its term list
      const terms = x[1].toLowerCase() === 'add' ? [...new Set([...fam.terms, w])] : fam.terms.filter((t) => t !== w);
      const fams = (rc.fams || []).filter((y) => y.id !== kw); fams.push({ ...((rc.fams || []).find((y) => y.id === kw) || {}), id: kw, terms });
      await setRadarCfg({ fams });
      await telegram.say(cfg.telegramChatId, `${fam.emoji || '🔎'} <b>${kw}</b> now has ${terms.length} terms: ${terms.join(', ')}`, { html: true });
      return true;
    }
    const cur = familyFor(kw, rc.families) || [kw];
    const next = x[1].toLowerCase() === 'add' ? [...new Set([...cur, w])] : cur.filter((t) => t !== w);
    await setRadarCfg({ families: { ...rc.families, [kw]: next } });
    await telegram.say(cfg.telegramChatId, `🔎 <b>${kw}</b> now searches as: ${next.join(', ')}`, { html: true });
    return true;
  }
  if ((x = text.match(/^\/?(mute|unmute)\s+(.{2,40})$/i))) {
    const rc = await getRadarCfg(); const w = x[2].toLowerCase().trim();
    const muted = x[1].toLowerCase() === 'mute' ? [...new Set([...rc.muted, w])] : rc.muted.filter((t) => t !== w);
    await setRadarCfg({ muted });
    await telegram.say(cfg.telegramChatId, muted.length ? `🔇 Muted words: ${muted.join(', ')}` : '🔇 No muted words.');
    return true;
  }
  if ((x = text.match(/^\/?brief\s+(\d{1,2})\s*[.!]?$/i))) { await briefCommand(Number(x[1]), cfg); return true; }
  if ((x = text.match(/^\/?(?:run|more)\s+([a-z][a-z0-9-]{1,20})\s*[.!]?$/i))) {
    const { families } = await familiesCfg(); const id = x[1].toLowerCase();
    if (!families.some((f) => f.id === id)) { await telegram.say(cfg.telegramChatId, `No family "${id}". Send "families" for the list.`); return true; }
    const r = await runFamily(id, { force: true, more: /^\/?more/i.test(text) });
    if (!r.sent) await telegram.say(cfg.telegramChatId, r.error ? `Could not run ${id}: ${r.error}` : r.skipped === 'wall' ? 'BHW showed a wall recently; reading is paused for a while.' : r.skipped === 'busy' ? 'A family is already running.' : `Nothing new for ${id} right now (found ${r.found || 0}).`);
    return true;
  }
  if (/^\/?families\s*[.!]?$/i.test(text)) {
    const { families } = await familiesCfg(); const st = await getRadar();
    await telegram.say(cfg.telegramChatId, ['🔎 <b>Families</b> (one runs every 20 minutes; pinned ones at least hourly)', '', ...families.map((f) => `${f.emoji || '🔎'} <b>${f.id}</b>${f.pinned ? ' 📌' : ''} · ${f.terms.length} terms · ${(f.boards || []).length} boards${(st.famRuns || {})[f.id] ? ` · last ${new Date(st.famRuns[f.id]).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`), '', 'run casino · more casino · pin casino / unpin casino · add casino &lt;word&gt; · drop casino &lt;word&gt;'].join('\n'), { html: true });
    return true;
  }
  if ((x = text.match(/^\/?(pin|unpin)\s+([a-z][a-z0-9-]{1,20})\s*$/i))) {
    const { rc, families } = await familiesCfg(); const id = x[2].toLowerCase(); const f = families.find((y) => y.id === id);
    if (!f) { await telegram.say(cfg.telegramChatId, `No family "${id}".`); return true; }
    const fams = (rc.fams || []).filter((y) => y.id !== id); fams.push({ ...(rc.fams || []).find((y) => y.id === id), id, pinned: x[1].toLowerCase() === 'pin' });
    await setRadarCfg({ fams }); await telegram.say(cfg.telegramChatId, x[1].toLowerCase() === 'pin' ? `📌 ${id} runs at least every hour now.` : `${id} runs in its turn now.`);
    return true;
  }
  if ((x = text.match(/^\/?block\s+([a-z0-9-]+)\s*[.!]?$/i))) { const r = await runBlock(x[1].toLowerCase(), { force: true }); if (!r.sent) await telegram.say(cfg.telegramChatId, r.error ? `📋 ${r.error}` : r.skipped === 'wall' ? '📋 BHW showed a wall recently; reading is paused for a while.' : r.skipped === 'busy' ? '📋 A block is already running.' : '📋 Nothing new in that block right now.'); return true; }
  if (/^\/?new(\s*today)?\s*[.!]?$/i.test(text)) { await newAsk(ndb.parseNew(text.replace(/^\//, '').toLowerCase(), { tz: zoneOf(cfg), parseWhen: kws.parseWhen }), cfg); return true; }   // 1.35.1: the database, not the old 2-page reader
  if ((x = text.match(/^\/?new\s*threads?\s*(on|off|now)?\s*[.!]?$/i))) {
    const verb = (x[1] || 'now').toLowerCase();
    if (verb === 'on' || verb === 'off') { await setRadarCfg({ newWatch: verb === 'on', newQuiet: verb !== 'on' }); await telegram.say(cfg.telegramChatId, verb === 'on' ? '🆕 New-thread watch is ON: every 10 minutes, every thread started or answered on BHW with under 10 replies, never twice.' : '🆕 New-thread watch is OFF. Send "new threads on" to start it again.'); return true; }
    const r = await radarNewTick({ force: true });
    if (!r.sent) await telegram.say(cfg.telegramChatId, r.error ? `🆕 Could not read the new-threads page: ${r.error}` : r.skipped === 'wall' ? '🆕 BHW showed a wall recently; reading is paused for a while.' : '🆕 Nothing new since the last check.');
    return true;
  }
  const m = text.match(/^\/?radar\b\s*(on|off|now|count|help)?\s*(\d{1,3})?\s*[.!]?$/i);
  if (!m) return false;
  const rc = await getRadarCfg();
  const verb = (m[1] || '').toLowerCase();
  if (verb === 'help') { await telegram.say(cfg.telegramChatId, RADAR_HELP, { html: true }); return true; }
  if (verb === 'on' || verb === 'off') {
    const { [RADAR_CFG]: c = {} } = await chrome.storage.local.get(RADAR_CFG);
    await chrome.storage.local.set({ [RADAR_CFG]: { ...c, on: verb === 'on' } });
    await telegram.say(cfg.telegramChatId, verb === 'on' ? `📡 Reply radar is ON - ${rc.perBatch} threads every ${rc.everyMinutes} minutes.` : '📡 Reply radar is OFF. Send "radar on" to start it again.');
    return true;
  }
  if (verb === 'count' && m[2] != null) {
    const st = setCount(await getRadar(), Number(m[2]));
    await setRadar(st);
    await telegram.say(cfg.telegramChatId, `📡 Public replies today set to ${countToday(st)} of ${rc.dailyTarget}.`);
    return true;
  }
  if (verb === 'now') {
    const r = await runBlock('ads', { force: true });
    if (r.skipped || r.error || !r.sent) await telegram.say(cfg.telegramChatId, `📡 ${r.error ? `Could not run: ${r.error}` : r.skipped === 'busy' ? 'A block is already running.' : r.skipped === 'wall' ? 'BHW showed a wall recently; reading is paused for a while.' : 'Nothing new in the Ads block right now.'}`);
    return true;
  }
  const st = await getRadar();
  const until = await radarPaused(); const ck = await radarClaudeOk(); const ai = await aiStatus().catch(() => null);
  await telegram.say(cfg.telegramChatId, `📡 Reply radar is ${rc.on ? 'ON' : 'OFF'} · public replies today: ${countToday(st)} of ${rc.dailyTarget} · ${Object.keys(st.queue).length} thread(s) waiting${until ? ` · Radar reading paused until ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (Cloudflare wall)` : ''}${(await hafBusy()) ? ' · waiting: HAF is sending' : ''}.\nClaude today: $${Number(ai?.spentToday || 0).toFixed(2)} of $${Number(ai?.budget || 0).toFixed(2)}${ck.ok ? '' : ' · Radar\'s Claude paused, the rest is kept for HAF'}.\nSend "radar help" for everything you can type.`);
  return true;
}

// ------------------------------------------------- 1.21: ask mode - plain words in, matching threads out
const ASK_FRIENDLY = (e) => /blocked/i.test(e.message) ? 'BHW showed a wall; reading is paused for a while.' : e.message;

/** One short line about where Radar stands, so a chat question can be answered from fact. */
async function askStatus(rc, st) {
  const fams = mergeFamilies(rc.fams).map((f) => f.id).join(', ');
  const al = (rc.watches || []).map((w) => w.label).join(', ');
  return `${countToday(st)} of ${rc.dailyTarget} public replies today; ${Object.keys(st.queue || {}).length} threads waiting; new-thread watch ${rc.newWatch === false ? 'off' : 'on'}; alerts: ${al || 'none'}${rc.alertsOn === false ? ' (paused)' : ''}; families: ${fams}`;
}

async function askPlan(text, rc, st) {
  let plan = null, note = '', cost = 0;
  try {
    if (!(await radarClaudeOk()).ok) throw new Error('Claude kept for HAF today');
    const a = await askClaude(ASK_SYSTEM, askPrompt(text, { previous: st.askLast && Date.now() - st.askLast.at < 6 * 3600000 ? st.askLast : null, status: await askStatus(rc, st) }), { maxTokens: 700, timeoutMs: 45000 });
    cost += a.cost || 0;
    plan = parseAsk(a.text);
  } catch (e) { note = `Claude was not available (${String(e.message).slice(0, 60)}), so I read your words with simple rules.`; }
  if (!plan) { plan = ruleAsk(text); if (plan && !note) note = 'I read your words with simple rules this time.'; }
  return { plan, note, cost };
}

/** Rows to the shape every Radar message and button uses. */
const askRowOf = (r) => ({ threadId: String(r.threadId), url: r.url, title: r.title, forum: r.forum || '', section: r.forum || '', replyCount: Number(r.replyCount) || 0, lastActivityAt: r.lastActivityAt || r.at || null, startedAt: r.startedAt || null, snippet: r.snippet || '', author: r.author || '', sticky: !!r.sticky, locked: !!r.locked, mine: !!r.mine, hits: r.hits || 1 });

async function askSend(chat, st, rc, cfg, items, plan, { request, more = 0, funnel = '', note = '' }) {
  const mid = await telegram.sendCard(chat, formatAsk(items, plan, { request, count: countToday(st), target: rc.dailyTarget, more, funnel, note, traffic: await trafficLineNow().catch(() => '') }), batchKeyboard(items));
  const cards = { ...(st.cards || {}) };
  if (mid) cards[String(mid)] = { kind: 'batch', ids: items.map((q) => q.threadId), at: Date.now(), items: Object.fromEntries(items.map((q) => [q.threadId, { threadId: q.threadId, url: q.url, title: q.title, section: q.forum, startedAt: q.startedAt, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount, brief: null }])) };
  const queue = { ...st.queue };
  for (const q of items) if (!queue[q.threadId]) queue[q.threadId] = { threadId: q.threadId, url: q.url, title: q.title, section: q.forum, startedAt: q.startedAt, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount, match: 'ask', tier: 'S', views: null, shown: 1, shownAt: Date.now(), brief: null, firstSeen: Date.now() };
  return { ...markSent({ ...st, queue, lastMessageId: mid }, items.map((q) => q.threadId)), cards: Object.fromEntries(Object.entries(cards).filter(([, v]) => v && v.ids).slice(-100)) };
}

async function askRun(plan, text, cfg, { note = '' } = {}) {
  const chat = cfg.telegramChatId;
  const rc = await getRadarCfg();
  if (await hafBusy()) { await telegram.say(chat, '🤖 HAF is sending a message right now, so I am keeping BHW free for it. Send that again in a minute.'); return; }
  const until = await radarPaused();
  if (until) { await telegram.say(chat, `🤖 BHW showed a wall recently; I can read again from ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`); return; }
  let st = await getRadar();
  const hour = (st.searchLog || []).filter((t) => Date.now() - t < 3600000);
  if (hour.length >= 12) { await telegram.say(chat, '🤖 Twelve searches already this hour. Wait a few minutes and ask again, so BHW never sees a burst.'); return; }
  await setRadar({ ...st, searchLog: [...hour, Date.now()] });
  const topic = plan.terms.join(' / ');
  await telegram.say(chat, `🤖 ${plan.say || (plan.kind === 'new' && !topic ? 'Checking what is new' : `Looking for ${topic}`)}, last ${plan.hours >= 48 && plan.hours % 24 === 0 ? `${plan.hours / 24} days` : `${plan.hours} hours`}. One moment.`);
  await jobStart(`Reply Radar ask: ${text.slice(0, 40)}`);
  try {
    const gap = () => new Promise((r) => setTimeout(r, fastRuns ? 0 : 2000 + Math.random() * 2000));
    const tabOpts = fastRuns ? { settleMs: 0 } : {};
    let rows = [], loggedIn = true;
    if (plan.kind === 'new' && !plan.terms.length) {
      for (const url of NEW_THREADS_URLS) {
        const page = await readInTab(url, extractRadarListing, tabOpts);
        if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
        if (page.rows && page.rows.length) { rows = page.rows.map((r) => askRowOf({ ...r, forum: r.forum || r.section })); break; }
        await gap();
      }
    } else {
      const days = Math.max(1, Math.ceil(plan.hours / 24));
      for (const term of plan.terms.slice(0, 4)) {
        const page = await readInTab(searchUrl(term, { days }), extractRadarSearch, tabOpts);
        if (!page.loggedIn) { loggedIn = false; break; }
        rows.push(...(page.rows || []).map((r) => askRowOf({ ...r, lastActivityAt: r.at })));
        await gap();
      }
    }
    if (!loggedIn) { await telegram.say(chat, '🤖 This Chrome is not signed in to BHW, so the search page is closed to me. Sign in once in Chrome and ask again.'); return; }
    await refreshParticipated({ fast: fastRuns });
    st = await getRadar();
    const cands = pickAsk(rows, plan, st, { muted: rc.muted, deny: ASK_DENY, sales: RADAR_SALES, iPosted: radarIPosted, isMuted: radarIsMuted });
    const funnel0 = `Read ${rows.length} · ${cands.length} fit`;
    if (!cands.length) {
      await saveRadar({ ...(await getRadar()), askLast: { text, plan, rest: [], at: Date.now() } });
      await telegram.say(chat, `🤖 Nothing ${plan.again ? '' : 'new '}for ${topic || 'what is new'} in the last ${plan.hours} hours that you have not already been sent or replied to. ${funnel0}.\nTry a longer time ("last 7 days"), another word, or "${text} again" to include ones already sent.`);
      return;
    }
    // Claude keeps only what fits the request and says why, in the order worth answering first.
    let ranked = cands, rankNote = '';
    try {
      if (!(await radarClaudeOk()).ok) throw new Error('Claude kept for HAF today');
      const ask = plan.kind === 'new' && !plan.terms.length ? 'whatever is new on BlackHatWorld that an SEO / paid-ads / traffic expert could usefully answer' : `${plan.kind === 'new' ? 'new threads about' : 'threads about'} ${topic} (${text})`;
      const a = await askClaude(RANK_SYSTEM, rankPrompt(ask, cands, plan.limit + 6), { maxTokens: 2200, timeoutMs: 60000 });
      const kept = parseRank(a.text, cands);
      if (kept) ranked = kept;
    } catch (e) { rankNote = 'Not ranked by Claude (newest first).'; await log(`Reply Radar ask: ranking without Claude (${e.message})`); }
    if (!ranked.length) {
      await telegram.say(chat, `🤖 ${cands.length} thread(s) came up for ${topic || 'what is new'}, but none really fit what you asked. Try another word or a longer time.`);
      return;
    }
    // Not in threads you already posted in: opened and checked for your username (page 1 and the last page).
    const front = ranked.slice(0, plan.limit + 4), spare = ranked.slice(plan.limit + 4);
    const chk = await mineInThreads(front, cfg, { fast: fastRuns, max: 14 });
    const items = chk.keep.slice(0, plan.limit);
    const rest = chk.keep.slice(plan.limit).concat(spare).slice(0, 30);
    if (!items.length) { await telegram.say(chat, `🤖 Everything that fit (${front.length}) is a thread you already replied in. Nothing left to show.`); return; }
    const funnel = `${funnel0}${chk.mine.length ? ` · ${chk.mine.length} you already replied to skipped` : ''}${chk.unchecked ? ` · ${chk.unchecked} not checked` : ''}`;
    st = await getRadar();
    const next = await askSend(chat, st, rc, cfg, items, plan, { request: text, more: rest.length, funnel, note: [note, rankNote].filter(Boolean).join(' ') });
    await saveRadar({ ...next, askLast: { text, plan, rest, at: Date.now() } });
    await log(`Reply Radar ask "${text.slice(0, 50)}": ${plan.kind}, ${rows.length} read, ${cands.length} fit, ${items.length} sent${chk.mine.length ? `, ${chk.mine.length} already replied` : ''}`);
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    await log(`Reply Radar ask: ${e.message}`, 'error');
    await telegram.say(chat, `🤖 That did not work: ${ASK_FRIENDLY(e)}`);
  } finally { await jobEnd(); }
}

/** "more": the next threads from the last answer, no new search. */
async function askMore(cfg) {
  const chat = cfg.telegramChatId; const rc = await getRadarCfg(); let st = await getRadar();
  const last = st.askLast;
  if (!last || !(last.rest || []).length) { await telegram.say(chat, '🤖 Nothing more waiting from the last answer. Ask for something new, or a longer time.'); return; }
  const fresh = last.rest.filter((r) => !radarIPosted(st, r.threadId) && !st.hidden?.[r.threadId] && !st.sent?.[r.threadId]);
  const chk = await mineInThreads(fresh.slice(0, last.plan.limit + 4), cfg, { fast: fastRuns, max: 14 });
  const items = chk.keep.slice(0, last.plan.limit);
  if (!items.length) { await saveRadar({ ...(await getRadar()), askLast: { ...last, rest: [] } }); await telegram.say(chat, '🤖 The rest were threads you already replied in. That was all of them.'); return; }
  const rest = chk.keep.slice(items.length).concat(fresh.slice(last.plan.limit + 4));
  st = await getRadar();
  const next = await askSend(chat, st, rc, cfg, items, last.plan, { request: last.text, more: rest.length, funnel: chk.mine.length ? `${chk.mine.length} you already replied to skipped` : '' });
  await saveRadar({ ...next, askLast: { ...last, rest, at: Date.now() } });
}

/**
 * Alerts (1.22): "notify me when new threads come in SEO, guest outreach, content writing". Every 15 minutes the What's-new
 * page (read once, shared with the new-thread watch when that ran a moment ago) is matched against your alerts' words;
 * what started in the last 6 hours, has at most 5 replies, was never offered, and is not one you posted in comes as ONE message.
 */
export async function watchTick({ force = false, fast = fastRuns } = {}) {
  const rc = await getRadarCfg();
  const watches = (rc.watches || []).filter((w) => w.on !== false);
  if (!watches.length || (rc.alertsOn === false && !force)) return { skipped: 'off' };
  if (await hafBusy()) return { skipped: 'haf' };
  let st = await getRadar();
  const every = Math.max(5, Number(rc.alertEvery) || 15) * 60000;
  if (!force && st.watchAt && Date.now() - st.watchAt < every) return { skipped: 'not due' };
  if (await radarPaused()) return { skipped: 'wall' };
  await setRadar({ ...st, watchAt: Date.now() });
  const cfg = await getConfig();
  try {
    let rows = Date.now() - newRead.at < 5 * 60000 ? newRead.rows : [];
    if (!rows.length) {
      for (const url of NEW_THREADS_URLS) {
        const page = await readInTab(url, extractRadarListing, fast ? { settleMs: 0 } : {});
        if (page.me) await chrome.storage.local.set({ bhwMe: page.me });
        if (page.rows && page.rows.length) { rows = page.rows; newRead = { at: Date.now(), rows }; break; }
      }
    }
    await refreshParticipated({ fast });
    st = await getRadar();
    const seen = Object.fromEntries(Object.entries(st.watchSeen || {}).filter(([, t]) => Date.now() - t < 7 * 86400000));
    const askRows = rows.map((r) => askRowOf({ ...r, forum: r.forum || r.section }));
    let groups = matchWatches(askRows, watches, st, { seen, muted: rc.muted, sales: RADAR_SALES, iPosted: radarIPosted, isMuted: radarIsMuted });
    if (!groups.length) return { ok: true, read: rows.length, sent: 0 };
    if (!cfg.telegramChatId || !(await telegram.hasToken())) return { ok: true, read: rows.length, sent: 0 };
    // Not in threads you already posted in (opened and checked), then at most 8 in the message.
    const flat = groups.flatMap((g) => g.items);
    const chk = await mineInThreads(flat.slice(0, 12), cfg, { fast, max: 10 });
    const drop = new Set(chk.mine.map((q) => q.threadId));
    for (const q of chk.mine) seen[q.threadId] = Date.now();
    groups = groups.map((g) => ({ ...g, items: g.items.filter((q) => !drop.has(q.threadId)) })).filter((g) => g.items.length);
    st = await getRadar();
    if (!groups.length) { await saveRadar({ ...st, watchSeen: seen }); return { ok: true, read: rows.length, sent: 0 }; }
    const { text, shown } = formatWatch(groups, { count: countToday(st), target: rc.dailyTarget, watches });
    const mid = await telegram.sendCard(cfg.telegramChatId, text, batchKeyboard(shown));
    const cards = { ...(st.cards || {}) };
    if (mid) cards[String(mid)] = { kind: 'batch', ids: shown.map((q) => q.threadId), at: Date.now(), items: Object.fromEntries(shown.map((q) => [q.threadId, { threadId: q.threadId, url: q.url, title: q.title, section: q.forum, startedAt: q.startedAt, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount, brief: null }])) };
    const queue = { ...st.queue };
    for (const q of shown) { seen[q.threadId] = Date.now(); if (!queue[q.threadId]) queue[q.threadId] = { threadId: q.threadId, url: q.url, title: q.title, section: q.forum, startedAt: q.startedAt, lastActivityAt: q.lastActivityAt, replyCount: q.replyCount, match: 'alert', tier: 'N', views: null, shown: 1, shownAt: Date.now(), brief: null, firstSeen: Date.now() }; }
    await saveRadar({ ...markSent({ ...st, queue, watchSeen: Object.fromEntries(Object.entries(seen).slice(-3000)) }, shown.map((q) => q.threadId)), cards: Object.fromEntries(Object.entries(cards).filter(([, v]) => v && v.ids).slice(-100)) });
    await log(`Reply Radar alerts: ${rows.length} on the page, ${shown.length} new for your alerts, one message`);
    return { ok: true, read: rows.length, sent: shown.length };
  } catch (e) {
    if (/blocked/i.test(e.message)) await radarWall(e.message);
    await log(`Reply Radar alerts: ${e.message}`, 'error');
    return { error: e.message };
  }
}

/** The alert words you typed: add / remove / list / pause / resume, answered in one short message. */
async function watchCommand(plan, cfg) {
  const chat = cfg.telegramChatId; const rc = await getRadarCfg(); const list = rc.watches || [];
  if (plan.op === 'list') { await telegram.say(chat, formatWatchList(list, { paused: rc.alertsOn === false }), { html: true }); return; }
  if (plan.op === 'pause') { await setRadarCfg({ alertsOn: false }); await telegram.say(chat, '🔕 Alerts are paused. Nothing is lost: say "resume alerts" and they start again.'); return; }
  if (plan.op === 'resume') { await setRadarCfg({ alertsOn: true }); await telegram.say(chat, list.length ? `🔔 Alerts are back on: ${list.map((w) => w.label).join(', ')}.` : '🔔 Alerts are on, but you are not watching anything yet. Say "notify me when new threads come in SEO".'); return; }
  const r = applyWatch(list, plan);
  await setRadarCfg({ watches: r.list, ...(plan.op === 'add' ? { alertsOn: true } : {}) });
  const bits = [];
  if (r.added.length) bits.push(`Now watching: <b>${r.added.join(', ')}</b>`);
  if (r.extended.length) bits.push(`Added more words to: <b>${r.extended.join(', ')}</b>`);
  if (r.removed.length) bits.push(`Stopped watching: <b>${r.removed.join(', ')}</b>`);
  if (r.missing.length) bits.push(`You were not watching: ${r.missing.join(', ')}`);
  await telegram.say(chat, `🔔 ${bits.join('\n')}\nAll alerts: ${r.list.length ? r.list.map((w) => w.label).join(', ') : 'none'}.${plan.op === 'add' ? '\nEvery 15 minutes I check BlackHatWorld\'s new threads and send you the ones that match (started in the last 6 hours, 5 replies or fewer). Checking now…' : ''}`, { html: true });
  if (plan.op === 'add') {
    const t = await watchTick({ force: true }).catch((e) => ({ error: e.message }));
    if (t && !t.sent && !t.error && !t.skipped) await telegram.say(chat, '🔔 Nothing matching has appeared in the last few hours. The next one comes to you by itself.');
    else if (t && t.error) await telegram.say(chat, `🔔 Could not read the new-threads page just now (${t.error}). It tries again in 15 minutes.`);
  }
}

/** Free text to the bot: Claude (or simple rules) works out what you want and answers it. True when the message was handled. */
async function takeAsk(ev, cfg) {
  const raw = String(ev.body || '').trim();
  const chat = cfg.telegramChatId;
  let x;
  if ((x = raw.match(/^\/?ask\s+(on|off)\s*[.!]?$/i))) {
    await setRadarCfg({ ask: x[1].toLowerCase() === 'on' });
    await telegram.say(chat, x[1].toLowerCase() === 'on' ? '🤖 Ask mode is ON: type what you want in plain words.' : '🤖 Ask mode is OFF. Typing a word searches the old index again. Send "ask on" to bring it back.');
    return true;
  }
  if (/^\/?(?:ask|ai)\s*(?:help)?\s*[.!?]?$/i.test(raw)) { await telegram.say(chat, ASK_HELP, { html: true }); return true; }
  if (/^\/?(?:alerts?|watchlist|watching|my alerts)\s*[?.!]*$/i.test(raw)) { await watchCommand({ op: 'list' }, cfg); return true; }
  // 1.32.8: "peptide today", "casino yesterday", "gmb 20 dec", "seo 18-21 dec" -> that keyword, only those days
  const dated = /^\/?(?:ask|ai)\s/i.test(raw) ? null : kws.parseWhen(raw, { tz: zoneOf(cfg) });
  if (dated && dated.kw.split(/\s+/).length <= 4) { await kwRun(dated.kw, cfg, dated); return true; }
  const rc = await getRadarCfg();
  const forced = raw.match(/^\/?(?:ask|ai)\s+([\s\S]+)$/i);
  if (rc.ask === false && !forced) return false;
  const text = (forced ? forced[1] : raw).trim();
  if (/^more\s*[.!]?$/i.test(text)) {            // one word, so it must be checked before the length rule below
    if (!forced) return false;
    await telegram.say(chat, '🔎 Tap a button under your last search (Buyers, Services, Questions...) to see its threads.'); return true;
  }
  if (!forced) {
    if (raw.startsWith('/')) return false;
    const n = text.split(/\s+/).length;
    if (n < 2 || n > 16) return false;                      // one word is a code word or a search; a long message is an answer to a card
  }
  // 1.32.4: the old question search is gone (2-4 s between BHW pages, outside the hourly limit, its own old-style cards).
  // A sentence is read by simple rules and goes to the SAME search as a code word: "new ..." -> what's new,
  // anything else -> one keyword search (20-35 s gaps, inside the 15 pages an hour). No Claude, no fast reads.
  const plan = ruleAsk(text);
  if (!plan) { await telegram.say(chat, '🔎 Send one word to search (for example: casino), "new" for the newest threads, or "keywords" for ideas.'); return true; }
  if (plan.kind === 'chat') { await telegram.say(chat, '🔎 Send one word to search (for example: casino), "new" for the newest threads, or "keywords" for ideas.'); return true; }
  if (plan.kind === 'command') {
    const handled = (await radarCommand(plan.command, cfg).catch(() => false)) || (await pulseCommand(plan.command, cfg).catch(() => false));
    if (!handled) await telegram.say(chat, `🔎 I could not run "${plan.command}".`);
    return true;
  }
  if (plan.kind === 'watch') { await telegram.say(chat, '🔎 Background alerts are off so BHW sees fewer pages. Send the word itself to search it now.'); return true; }
  if (plan.kind === 'new') { const q = ndb.parseNew(`new ${(plan.terms || [])[0] || ''}`.trim(), { tz: zoneOf(cfg), parseWhen: kws.parseWhen }); if (q) { await newAsk(q, cfg); return true; } }   // 1.33.0: from the database
  const word = String((plan.terms || [])[0] || '').trim().split(/\s+/).slice(0, 4).join(' ');
  if (!word) { await newAsk(ndb.parseNew('new', { tz: zoneOf(cfg), parseWhen: kws.parseWhen }), cfg); return true; }   // 1.35.1
  await kwRun(word, cfg);
  return true;
}

// ------------------------------------------------- 1.25: the phone dashboard
/**
 * Every 2 minutes this Chrome sends what its dashboard shows to haf-mobile.vercel.app, where the phone link reads it:
 * the header (version, next check, replies and PMs against their caps), the main-system banner, the stat tiles of both
 * views and the newest 150 threads of each. Never keys, tokens or drafts. Off with Settings -> Phone dashboard.
 */
async function mobileKey() {
  let { mobileKey: k } = await chrome.storage.local.get('mobileKey');
  if (!k) { k = newMobileKey(); await chrome.storage.local.set({ mobileKey: k }); }
  return k;
}
async function mobileStatus() {
  const { mobileOn = true, mobileAt = 0, mobileErr = '' } = await chrome.storage.local.get(['mobileOn', 'mobileAt', 'mobileErr']);
  return { on: mobileOn !== false, link: mobileLink(await mobileKey()), lastAt: mobileAt, error: mobileErr };
}
const MOBILE_NAME = { mac: 'MacBook', win: 'Windows server', linux: 'Linux server' };

async function buildMobileSnap() {
  const cfg = await getConfig();
  const leads = await getLeads();
  const rate = await getRateState();
  const staged = await getStaged();
  const ai = await aiStatus().catch(() => ({}));
  const own = await ownership({}).catch(() => null);
  const tg = { stored: await telegram.hasToken().catch(() => false) };   // no network call: only whether a token is saved
  const alarm = await chrome.alarms.get(FEED_ALARM).catch(() => null);
  const { lastPollAt = 0, bhwMe = '' } = await chrome.storage.local.get(['lastPollAt', 'bhwMe']);
  const os = (await chrome.runtime.getPlatformInfo().catch(() => ({}))).os || '';
  const machine = MOBILE_NAME[os] || 'computer';
  const account = cfg.boundAccount || cfg.bhwUsername || bhwMe || '';

  // the banner, in the dashboard's own words
  let banner = null;
  const lm = await loginMismatch(cfg).catch(() => '');
  if (lm) banner = { kind: 'warn', text: `⛔ Wrong BHW login. ${lm}.` };
  else if (own?.wrongAccount) banner = { kind: 'warn', text: `⛔ This Telegram bot belongs to BHW account "${own.owner?.acct || ''}". This copy reads nothing, sends nothing and posts nothing.` };
  else if (own && (own.accountElsewhere || (own.known && !own.active))) banner = { kind: 'standby', text: `⏸ Standby. The main system is the ${MOBILE_NAME[String(own.owner?.os || '').toLowerCase()] || 'other machine'}; this copy reads nothing, sends nothing and posts nothing.` };
  else if (own?.known && own.active) banner = { kind: 'main', text: `✅ This ${machine} is the main system${own.owner?.pin ? ' - chosen by you' : ''}. Auto mode here: ${cfg.autoMode ? 'ON' : 'OFF'}.${account ? ` Account: ${account}` : ''}` };

  const haf = leads.filter((l) => l.kind !== 'thread' && String(l.threadId) !== 'sample');
  const other = leads.filter((l) => l.kind === 'thread');
  const t = (iso) => { const x = new Date(iso || 0).getTime(); return isFinite(x) ? x : 0; };
  const dayAgo = Date.now() - 86400000;
  const key = todayKey(cfg);
  const startedToday = haf.filter((l) => l.postedAtSource === 'listing' && !isNaN(new Date(l.postedAt)) && partsIn(new Date(l.postedAt), cfg).key === key).length;
  const n = (list, s) => list.filter((l) => l.status === s).length;
  const tilesHaf = [
    [haf.length, 'in database'], [startedToday, 'launched today'], [haf.filter((l) => t(l.foundAt) > dayAgo).length, 'found today'],
    [n(haf, 'POSTED'), 'replies posted'], [haf.filter((l) => l.pmSent).length, 'PMs sent'], [n(haf, 'SKIPPED'), 'skipped'],
    [Object.keys(staged || {}).length, 'staged']
  ];
  if (ai?.configured) tilesHaf.push([`$${Number(ai.spentToday || 0).toFixed(2)}`, ai.budget > 0 ? `claude today · of $${Number(ai.budget).toFixed(2)}` : 'claude today']);
  const hours = Number(cfg.threadMaxAgeHours) || 48;
  const act = (l) => t((l.bump && l.bumpedAt) || l.postedAt || l.foundAt);
  const otherToday = other.filter((l) => t(l.foundAt) > dayAgo);
  const idx = await indexStats().catch(() => null), bank = await bankStats().catch(() => null);
  const tilesOther = [
    [other.length, 'in database'], [otherToday.length, 'found today'], [otherToday.filter((l) => l.bump).length, 'bumps today'],
    [n(other, 'POSTED'), 'answered'],
    [other.filter((l) => !['POSTED', 'SKIPPED', 'EXPIRED', 'BACKFILL'].includes(l.status) && act(l) > Date.now() - hours * 3600000).length, `waiting · last ${hours}h`],
    [n(other, 'SKIPPED'), 'skipped'], [idx?.size ?? '—', 'in search index'], [bank?.threads ?? '—', 'threads in answer bank']
  ];
  const forums = sourcesOf(cfg).filter((x) => x.kind === 'forum' && x.enabled).map((x) => x.label);
  const words = watchWordsOf(cfg).filter((w) => w.enabled).map((w) => w.word);
  return {
    v: 1, version: chrome.runtime.getManifest().version, sentAt: Date.now(), machine, account,
    enabled: !!cfg.enabled, autoMode: !!cfg.autoMode, nextCheckAt: alarm?.scheduledTime || 0, lastPollAt,
    rate: { replies: rate.count || 0, repliesCap: Number(cfg.maxPostsPerDay) || 0, pms: rate.dmCount || 0, pmsCap: Number(cfg.maxDmsPerDay) || 0 },
    banner,
    tiles: { haf: tilesHaf, other: tilesOther },
    watching: {
      haf: cfg.enabled ? `Watching Hire a Freelancer · auto mode ${cfg.autoMode ? 'ON (private message only)' : 'off'}` : 'Not watching · turn it on in Settings',
      other: cfg.enabled ? `Watching ${forums.length ? forums.join(', ') : 'no forums'} · site-wide words: ${words.length ? words.join(', ') : 'none'}` : 'Not watching'
    },
    keys: { claude: !!ai?.configured, bot: !!tg?.stored, chat: !!cfg.telegramChatId },
    rows: { haf: mobileRows(leads, 'haf'), other: mobileRows(leads, 'other') }
  };
}

/** A change just happened (a check ran, a tap landed): send within ~10 s, never more than one send per 10 s. */
let mobileTimer = null;
function mobileSoon() {
  if (mobileTimer) return;
  mobileTimer = setTimeout(async () => {
    mobileTimer = null;
    const { mobileOn = true, mobileAt = 0 } = await chrome.storage.local.get(['mobileOn', 'mobileAt']);
    if (mobileOn !== false && Date.now() - mobileAt > 10000) await mobileTick({ force: true }).catch(() => {});
  }, 3000);
}

export async function mobileTick({ force = false } = {}) {
  const { mobileOn = true, mobileAt = 0 } = await chrome.storage.local.get(['mobileOn', 'mobileAt']);
  if (mobileOn === false && !force) return { skipped: 'off' };
  if (!force && Date.now() - mobileAt < MOBILE_EVERY_MS - 5000) return { skipped: 'not due' };
  await chrome.storage.local.set({ mobileAt: Date.now() });
  const k = await mobileKey();
  const snap = await buildMobileSnap();
  try {
    const r = await fetch(`${MOBILE_URL}/api/push`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, snap }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    await chrome.storage.local.set({ mobileErr: '' });
    return { ok: true, bytes: j.bytes, rows: snap.rows.haf.length + snap.rows.other.length };
  } catch (e) {
    await chrome.storage.local.set({ mobileErr: `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: ${e.message}` });
    return { error: e.message };
  }
}

export async function pollSources({ all = false } = {}) {
  const cfg = await getConfig();
  if (!cfg.enabled) return { skipped: 'disabled' };
  if (cfg.readMode === 'feeds') return pollSourcesFeeds(cfg);

  // One reader at a time, and a full sweep at most every twenty minutes. A
  // button press landing on top of the automatic check read every forum
  // twice in three minutes - the burst that gets an IP rate-limited.
  const { [SWEEP_KEY]: sw = {} } = await chrome.storage.local.get(SWEEP_KEY);
  const now = Date.now();
  if (sw.running && now - sw.running < 5 * 60000) return { skipped: 'busy', since: sw.running };
  if (all && sw.fullAt && now - sw.fullAt < FULL_SWEEP_EVERY_MS) return { skipped: 'cooldown', until: sw.fullAt + FULL_SWEEP_EVERY_MS };
  if (!all && sw.fullAt && now - sw.fullAt < 3 * 60000) return { skipped: 'just swept' };
  await chrome.storage.local.set({ [SWEEP_KEY]: { ...sw, running: now } });
  try { return await pollSourcesOnce(cfg, all); }
  finally {
    const { [SWEEP_KEY]: cur = {} } = await chrome.storage.local.get(SWEEP_KEY);
    await chrome.storage.local.set({ [SWEEP_KEY]: { ...cur, running: 0, ...(all ? { fullAt: Date.now() } : {}) } });
  }
}

async function pollSourcesOnce(cfg, all) {
  const r = await pollWhatsNew(cfg);
  // Automatic: one forum page per check, in turn. By hand: every forum, one
  // after another with a human gap - you pressed the button, you want it all.
  if (!r.skipped) r.forums = await pollForumTurn(cfg, { all }).catch((e) => [{ error: e.message }]);
  return r;
}

/** A listing row as the item shape the rest of the extension uses. */
const rowItem = (r, sourceKey) => ({
  threadId: r.threadId, url: r.url, title: r.title, author: r.author, snippet: '',
  postedAt: r.startedAt || r.lastActivityAt, startedAt: r.startedAt, lastActivityAt: r.lastActivityAt,
  postedAtSource: r.startedAt ? 'listing' : 'unknown', replyCount: r.replyCount,
  forum: r.forum, forumNode: r.forumNode, lastPoster: r.lastPoster || '', source: sourceKey
});

/** Your BHW username: the page says who is signed in; Settings can override. */
async function whoAmI(cfg, page) {
  if (page?.me) await chrome.storage.local.set({ bhwMe: page.me });
  const { bhwMe = '' } = await chrome.storage.local.get('bhwMe');
  return cfg.bhwUsername || page?.me || bhwMe || cfg.boundAccount || '';
}

/**
 * Everything on a listing that is worth answering NOW goes into the queue:
 * active within the window (48 h), not a sales thread, not one you have
 * decided, and - if the last post is yours - marked done rather than offered
 * back to you. Quiet: nothing is announced (a first look or a forum page is
 * dozens of threads at once); "next" and the dashboard serve them. `loud(r)`
 * names the exceptions that should reach Telegram - a bump you asked to hear about.
 */
async function queueRecent(cfg, rows, srcOf, { me = '', loud = () => false } = {}) {
  const hours = Number(cfg.threadMaxAgeHours) || 48;
  const cutoff = Date.now() - hours * 3600000;
  const words = watchWordsOf(cfg).filter((w) => w.enabled);
  const existing = new Map((await getLeads()).map((l) => [String(l.threadId), l]));
  const fresh = [], rearm = [];
  let mine = 0, loudN = 0;
  for (const r of rows) {
    if (!r || r.sticky || !r.threadId || !r.url) continue;
    if (String(r.forumNode) === HAF_NODE) continue;
    const act = new Date(r.lastActivityAt || r.startedAt || 0).getTime();
    if (!act || act < cutoff) continue;
    if (isSalesThread(r.title) || isExcludedThread(r, cfg)) continue;
    const src = srcOf(r);
    if (!src) continue;
    const old = existing.get(String(r.threadId));
    if (old && (SILENT_STATUSES.includes(old.status) || old.pmSent)) continue;
    const isMine = !!me && !!r.lastPoster && r.lastPoster.toLowerCase() === me.toLowerCase();
    const bump = !!r.startedAt && Date.now() - new Date(r.startedAt).getTime() > 24 * 3600000;
    const wantLoud = !isMine && loud(r);
    if (old) {
      if (isMine) { await updateLead(old.threadId, { status: 'POSTED', postUrl: r.url, decidedAt: new Date().toISOString(), error: '' }); mine++; }
      else if (wantLoud) rearm.push({ old, r });
      continue;
    }
    const l = enrichThread(rowItem(r, src.key), cfg, {
      source: src, words: src.kind === 'site' ? wordHits(r.title, words) : [],
      bump, bumpedAt: bump ? r.lastActivityAt : null, bumpWanted: true
    });
    if (isMine) { l.status = 'POSTED'; l.postUrl = r.url; l.decidedAt = new Date().toISOString(); mine++; }
    l.card = buildThreadCard(l);
    if (isMine || (!wantLoud && !cfg.pushBacklog)) l.tgSentAt = BASELINE;   // quiet: queue only
    else loudN++;
    fresh.push(l);
  }
  if (fresh.length) await recordLeads(fresh);
  for (const { old, r } of rearm) {
    await updateLead(old.threadId, { bump: true, bumpedAt: r.lastActivityAt, tgSentAt: '', status: 'SENT', lastActivityAt: r.lastActivityAt });
    loudN++;
  }
  await markSeen(rows.filter((r) => r && r.threadId).map((r) => r.threadId));
  return { queued: fresh.length - mine, loud: loudN, mine };
}

/**
 * One watched forum page per check, in turn. What's new only shows the last
 * twenty things on the whole site; a forum's own page shows its bumps for
 * days back. Thirteen forums, one per check, is each forum every ~80 minutes.
 */
async function pollForumTurn(cfg, { all = false } = {}) {
  const forums = sourcesOf(cfg).filter((s) => s.kind === 'forum' && s.enabled);
  if (!forums.length || await walled()) return [];
  const { forumTurn = 0 } = await chrome.storage.local.get('forumTurn');
  const list = all ? forums : [forums[forumTurn % forums.length]];
  if (!all) await chrome.storage.local.set({ forumTurn: (forumTurn + 1) % forums.length });
  const results = [];
  for (const src of list) {
    await new Promise((r) => setTimeout(r, 5000 + Math.random() * 6000));   // a breath between pages
    const one = await readForumPage(cfg, src);
    results.push(one);
    if (one.blocked) break;
  }
  return results;
}

/** One forum's own page: index it, queue what is recent, note what you already answered. */
async function readForumPage(cfg, src) {
  let page;
  try { page = await readListingTab(src.url); }
  catch (e) {
    if (/blocked/i.test(e.message)) { await wall(e.message); return { forum: src.label, error: e.message, blocked: true }; }
    await log(`${src.label} page: ${e.message}`, 'error');
    return { forum: src.label, error: e.message };
  }
  const me = await whoAmI(cfg, page);
  const rows = page.rows.filter((r) => !r.sticky).map((r) => ({ ...r, forumNode: r.forumNode || src.node, forum: r.forum || src.label }));
  const { bumped } = await upsertIndex(rows.map((r) => rowItem(r, src.key)), src.key, { days: cfg.indexDays });
  const bumpedIds = new Set(bumped.map((b) => String(b.threadId)));
  const n = await queueRecent(cfg, rows, () => src, { me, loud: (r) => src.bumpAlerts && bumpedIds.has(String(r.threadId)) });
  await log(`${src.label} page: ${rows.length} row(s), ${n.queued} recent thread(s) queued${n.loud ? `, ${n.loud} announced` : ''}${n.mine ? `, ${n.mine} already answered by you` : ''}`);
  return { forum: src.label, rows: rows.length, ...n };
}


/**
 * Tabs mode. One page - What's new - carries every forum's new and bumped
 * threads with the forum name on each row, so one background tab per check
 * covers all thirteen forums and the watch words at once. HAF rows are left to
 * the HAF poll. Reads are the only other requests, a few per check.
 */
async function pollWhatsNew(cfg) {
  const out = { sources: 0, indexed: 0, leads: 0, bumps: 0, errors: [] };
  const forums = sourcesOf(cfg).filter((s) => s.kind === 'forum' && s.enabled);
  const byNode = new Map(forums.map((f) => [String(f.node), f]));
  const words = watchWordsOf(cfg).filter((w) => w.enabled);
  const siteOn = cfg.siteWideEnabled !== false && words.length > 0;
  const siteSrc = sourcesOf(cfg).find((s) => s.kind === 'site');
  if (!forums.length && !siteOn) return out;
  const until = await walled();
  if (until) return { ...out, skipped: 'backoff', until };

  const seen = await getSeen();
  let rows = [];
  let lastPage = null;
  const pages = Math.max(1, Number(cfg.whatsNewPages) || 1);
  for (let p = 1; p <= pages; p++) {
    let page;
    try { page = await readListingTab(p === 1 ? WHATS_NEW : `${WHATS_NEW}?page=${p}`); }
    catch (e) {
      out.errors.push(e.message);
      if (/blocked/i.test(e.message)) await wall(e.message);
      else await log(`What's new: ${e.message}`, 'error');
      break;
    }
    out.sources = 1;
    lastPage = page;
    if (!page.loggedIn) await logOnce('bhwLogin', 'BlackHatWorld shows you as logged OUT in this Chrome profile - open blackhatworld.com and sign in, or threads cannot be read or posted', 'error');
    else await clearLogOnce('bhwLogin');
    rows = rows.concat(page.rows);
    if (!page.next) break;
    if (p < pages) await new Promise((r) => setTimeout(r, 4000 + Math.random() * 6000));
  }
  if (!rows.length) return out;

  const items = rows.filter((r) => !r.sticky).map((r) => ({
    threadId: r.threadId, url: r.url, title: r.title, author: r.author, snippet: '',
    postedAt: r.startedAt || r.lastActivityAt, startedAt: r.startedAt, lastActivityAt: r.lastActivityAt,
    postedAtSource: r.startedAt ? 'listing' : 'unknown', replyCount: r.replyCount,
    forum: r.forum, forumNode: r.forumNode,
    source: byNode.has(String(r.forumNode)) ? byNode.get(String(r.forumNode)).key : SITE_KEY
  }));
  const { fresh, bumped } = await upsertIndex(items, SITE_KEY, { days: cfg.indexDays });
  out.indexed = items.length;

  // First look at What's new: remember what is there, alert on nothing.
  const { whatsNewSeenAt } = await chrome.storage.local.get('whatsNewSeenAt');
  await chrome.storage.local.set({ whatsNewSeenAt: Date.now() });
  if (!whatsNewSeenAt) {
    const me = await whoAmI(cfg, lastPage);
    const srcOf = (r) => byNode.get(String(r.forumNode)) || ((siteOn && wordHits(r.title, words).length) ? siteSrc : null);
    const n = await queueRecent(cfg, rows.filter((r) => !r.sticky), srcOf, { me });
    await log(`What's new: first look, ${items.length} thread(s) indexed, ${n.queued} recent one(s) queued for "next" and the dashboard${n.mine ? `, ${n.mine} already answered by you` : ''} - alerts from now on`);
    return { ...out, queued: n.queued };
  }

  const bumpedIds = new Set(bumped.map((b) => String(b.threadId)));
  const picked = [];
  for (const it of items) {
    if (String(it.forumNode) === HAF_NODE) continue;                    // the HAF poll's job
    const isBump = bumpedIds.has(String(it.threadId))
      || (!!it.startedAt && Date.now() - new Date(it.startedAt).getTime() > 24 * 3600000);
    if (seen[it.threadId] && !isBump) continue;                          // known, and nothing new on it
    if (isExcludedThread(it, cfg) || isSalesThread(it.title)) continue;
    const f = byNode.get(String(it.forumNode));
    const hits = f ? [] : (siteOn ? wordHits(it.title, words) : []);
    if (!f && !hits.length) continue;
    const bumpWanted = f ? f.bumpAlerts : hits.some((w) => w.bumpAlerts);
    if (isBump && !bumpWanted) continue;
    if (isBump && !bumpedIds.has(String(it.threadId)) && seen[it.threadId]) continue;   // old, known, not newly active
    picked.push(enrichThread(it, cfg, { source: f || siteSrc, words: hits, bump: isBump, bumpedAt: isBump ? it.lastActivityAt : null, bumpWanted }));
  }
  if (!picked.length) return out;
  await markSeen(picked.map((l) => l.threadId));

  const full = await withThreads(picked, cfg);
  const before = new Map((await getLeads()).map((l) => [String(l.threadId), l]));
  const kept = [];
  for (const l of full) {
    if (l.replies?.length && !isMarketForum(l.section || l.forum, l.forum)) await addToBank(l);
    if (l.startedAt || l.forum) await patchIndex(l.threadId, { startedAt: l.startedAt || null, forum: l.forum || '', forumNode: l.forumNode || '', section: l.section || '' });
    if (String(l.forumNode) === HAF_NODE) continue;
    if (isMarketForum(l.section || l.forum, l.forum)) continue;
    if (l.startedAt) { l.postedAt = l.startedAt; l.postedAtSource = 'listing'; }
    const old = before.get(String(l.threadId));
    if (l.bump && old && (SILENT_STATUSES.includes(old.status) || old.pmSent)) continue;
    l.card = buildThreadCard(l);
    kept.push(l);
  }
  if (!kept.length) return out;
  await recordLeads(kept);
  for (const l of kept) {
    if (l.bump && before.has(String(l.threadId))) {
      await updateLead(l.threadId, { bump: true, bumpedAt: l.bumpedAt, tgSentAt: '', status: 'SENT', card: l.card });
    }
  }
  out.leads = kept.filter((l) => !l.bump).length;
  out.bumps = kept.filter((l) => l.bump).length;
  await log(`What's new: ${out.leads} new thread(s), ${out.bumps} bump(s) from ${rows.length} row(s)`);
  if (cfg.telegramOtherSources) {
    await playSound(cfg, cfg.sound);
    await notify(`${kept.length} thread(s) to answer · ${kept[0].sourceLabel}`, kept[0].title);
  }
  return out;
}

/** Feeds mode: RSS per forum, a few forums per check. The old way. */
async function pollSourcesFeeds(cfg) {
  const sources = sourcesOf(cfg).filter((s) => s.enabled);
  const words = watchWordsOf(cfg).filter((w) => w.enabled);
  const seen = await getSeen();
  const out = { sources: 0, indexed: 0, leads: 0, bumps: 0, errors: [] };
  const picked = [];

  { const until = await walled(); if (until) return { ...out, skipped: 'backoff', until }; }

  // Round robin: the site-wide feed every check (it holds only 20 items), and
  // a few forums per check in turn. Thirteen forums back to back is what got
  // the 429 in the first place; a forum feed holds hours of activity, so
  // reading each one every ten minutes loses nothing.
  const forums = sources.filter((s) => s.kind === 'forum');
  const per = Math.max(1, Number(cfg.sourcesPerPoll) || 4);
  const { sourceCursor = 0 } = await chrome.storage.local.get('sourceCursor');
  const turn = [];
  for (let i = 0; i < Math.min(per, forums.length); i++) turn.push(forums[(sourceCursor + i) % forums.length]);
  if (forums.length) await chrome.storage.local.set({ sourceCursor: (sourceCursor + turn.length) % forums.length });
  const site = sources.find((s) => s.kind === 'site');
  const round = [...(site && words.length ? [site] : []), ...turn];
  const gap = Math.max(0, Number(cfg.secondsBetweenSourceFetches ?? 2) * 1000);

  for (const src of round) {
    if (out.sources) await new Promise((r) => setTimeout(r, gap + Math.random() * 1000));
    let items;
    try { items = await fetchFeed(src.feedUrl); }
    catch (e) {
      out.errors.push(`${src.label}: ${e.message}`);
      if (/\b429\b/.test(e.message)) { await wall(`${src.label} feed: BHW asked us to slow down (429)`); break; }
      await log(`${src.label} feed: ${e.message}`, 'error');
      continue;
    }
    out.sources++;
    // No listing-page request per forum any more: the feed carries the title,
    // author, snippet and last activity, and reading the thread gives the
    // real start time. Half the requests, same information.
    const rows = items;

    const first = !(await hasIndexed(src.key));
    const { fresh, bumped } = await upsertIndex(rows, src.key, { days: cfg.indexDays });
    out.indexed += rows.length;
    if (first) {
      // First look at a source: remember what is there, alert on nothing.
      await markSeen(rows.map((r) => r.threadId));
      await log(`${src.label}: first look, ${rows.length} thread(s) indexed quietly - new ones from now on`);
      continue;
    }
    for (const it of fresh) {
      if (seen[it.threadId]) continue;                          // HAF or another source has it
      if (isExcludedThread(it, cfg) || isSalesThread(it.title)) continue;
      const hits = src.kind === 'site' ? wordHits(`${it.title}\n${it.snippet || ''}`, words) : [];
      if (src.kind === 'site' && !hits.length) continue;
      const bumpWanted = src.kind === 'forum' ? src.bumpAlerts : hits.some((w) => w.bumpAlerts);
      picked.push({ it, src, hits, bump: false, bumpWanted });
    }
    for (const it of bumped) {
      const hits = src.kind === 'site' ? wordHits(`${it.title}\n${it.snippet || ''}`, words) : [];
      const bumpWanted = src.kind === 'forum' ? src.bumpAlerts : hits.some((w) => w.bumpAlerts);
      if (!bumpWanted) continue;
      if (isExcludedThread(it, cfg) || isSalesThread(it.title)) continue;
      picked.push({ it, src, hits, bump: true, bumpWanted });
    }
  }
  if (!picked.length) return out;

  const leads = picked.map(({ it, src, hits, bump, bumpWanted }) =>
    enrichThread(it, cfg, { source: src, words: hits, bump, bumpedAt: bump ? it.lastActivityAt : null, bumpWanted }));
  await markSeen(leads.map((l) => l.threadId));

  // Read the thread itself: the question, the replies already on it (into
  // the bank), the real start time, and which forum it is actually in.
  const full = await withThreads(leads, cfg);
  const before = new Map((await getLeads()).map((l) => [String(l.threadId), l]));
  const kept = [];
  for (const l of full) {
    // Whatever else happens to it, a thread we read is bank material and the
    // index should know its real start date and forum.
    if (l.replies?.length && !isMarketForum(l.section || l.forum, l.forum)) await addToBank(l);
    if (l.startedAt || l.forum) await patchIndex(l.threadId, { startedAt: l.startedAt || null, forum: l.forum || '', forumNode: l.forumNode || '', section: l.section || '' });
    if (l.forumNode === HAF_NODE) continue;                     // that forum has its own flow
    if (isMarketForum(l.section || l.forum, l.forum)) continue;  // a shop window, not a conversation
    if (l.startedAt) { l.postedAt = l.startedAt; l.postedAtSource = 'thread'; }
    // "New to us" but started more than a day ago: that is a bump we are
    // seeing for the first time, and it only gets through where bumps do.
    if (!l.bump && l.startedAt && Date.now() - new Date(l.startedAt).getTime() > 24 * 3600000) {
      l.bump = true; l.bumpedAt = l.lastActivityAt || new Date().toISOString();
    }
    if (l.bump && !l.bumpWanted) continue;
    const old = before.get(String(l.threadId));
    if (l.bump && old && (SILENT_STATUSES.includes(old.status) || old.pmSent)) continue;   // answered already
    l.card = buildThreadCard(l);
    kept.push(l);
  }
  if (!kept.length) return out;

  await recordLeads(kept);
  // A bump of a thread already in the table must be announced again.
  for (const l of kept) {
    if (l.bump && before.has(String(l.threadId))) {
      await updateLead(l.threadId, { bump: true, bumpedAt: l.bumpedAt, tgSentAt: '', status: 'SENT', card: l.card });
    }
  }
  out.leads = kept.filter((l) => !l.bump).length;
  out.bumps = kept.filter((l) => l.bump).length;
  await log(`sources: ${out.leads} new thread(s), ${out.bumps} bump(s) from ${out.sources} source(s)`);
  await playSound(cfg, cfg.sound);
  const best = kept[0];
  await notify(`${kept.length} thread(s) to answer · ${best.sourceLabel}`, best.title);
  return out;
}

// ---------------------------------------------------------------- v1.1: hunting from Telegram

/**
 * The material pack to Telegram: read the thread first if it never was, bank
 * its replies, then send the question, the replies and the closest past answers.
 */
export async function sendMaterial(lead, cfg) {
  let l = lead;
  if (!l.body && !(l.replies || []).length) {
    const got = cfg.readMode === 'feeds' ? await fetchThread(l.url) : await readThreadTab(l.url).catch(async (e) => { await wall(e.message); return { body: '', replies: [] }; });
    if (got.body || got.replies.length) {
      const patch = { body: got.body, replies: got.replies, startedAt: got.startedAt || l.startedAt, forum: got.forum || l.forum, forumNode: got.forumNode || l.forumNode, section: got.section || l.section };
      await updateLead(l.threadId, patch);
      l = { ...l, ...patch };
      if (got.replies.length && !isMarketForum(l.section || l.forum, l.forum)) await addToBank(l);
    }
  }
  const matches = await bankMatches(`${l.title}\n${l.body || l.snippet || ''}`, { exclude: l.threadId });
  const n = await telegram.sendMany(cfg.telegramChatId, materialMessages({ ...l, tagLabel: l.bump ? 'BUMP' : 'NEW' }, matches));
  await log(`material for "${l.title}": ${n} message(s), ${(l.replies || []).length} reply/replies, ${matches.length} bank match(es)`);
  return { ok: true, sent: n, replies: (l.replies || []).length, matches: matches.length, lead: l };
}

/** Which lead a Telegram message carries, and which half (PM or reply). */
function cardOwner(leads, messageId) {
  const want = Number(messageId);
  if (!want) return null;
  for (const l of leads) {
    for (const [kind, id] of Object.entries(l.tgCards || {})) if (Number(id) === want) return { lead: l, kind };
    for (const h of l.tgHistory || []) if (Number(h.id) === want) return { lead: l, kind: h.kind };
  }
  return null;
}

/** Remember which messages carry this lead's cards, old and new. */
async function stampCards(threadId, cards, patch = {}) {
  const l = (await getLeads()).find((x) => String(x.threadId) === String(threadId));
  const hist = [...(l?.tgHistory || [])];
  const seenId = (mid) => hist.some((h) => Number(h.id) === Number(mid));
  for (const [kind, mid] of Object.entries(l?.tgCards || {})) if (!seenId(mid)) hist.push({ kind, id: mid });
  for (const [kind, mid] of Object.entries(cards || {})) if (!seenId(mid)) hist.push({ kind, id: mid });
  await updateLead(threadId, { tgCards: cards || l?.tgCards, tgHistory: hist.slice(-12), ...patch });
}

/** Put the card back with its buttons and say something underneath, instead of settling (which strips them). */
async function keepCard(tap, lead, cfg, msg) {
  await telegram.editIntoCard(cfg.telegramChatId, tap.messageId, lead, 'reply', cfg).catch(() => {});
  if (msg) await telegram.say(cfg.telegramChatId, msg);
  return '';
}

/**
 * Your own answer. Reply (swipe) to a card with text and that text becomes
 * the post for that thread - or the PM, if the card you replied to was the PM.
 * Then the card shows it, with the Post button.
 */
async function takeAnswerReply(ev, cfg) {
  const own = cardOwner(await getLeads(), ev.replyTo);
  if (!own) return false;
  const { lead, kind } = own;
  let body = String(ev.body || '').trim();
  if (!body) return false;
  const cleaned = stripBotText(body);
  if (!cleaned.text) { await telegram.say(cfg.telegramChatId, '⚠️ That was only my own instructions - nothing was changed.'); return true; }
  body = cleaned.text;
  await setEdit(String(ev.replyTo), null);              // this answers any editor open on that card
  const field = kind === 'PM' ? 'dm' : 'draft';
  const patch = field === 'dm'
    ? { dm: body, dmApproved: body, dmLint: lintDraft(body, cfg.compliance) }
    : { draft: body, draftApproved: body, draftEdited: true, lint: lintDraft(body, cfg.compliance) };
  if (lead.autoPostAt) { patch.autoPostAt = 0; patch.autoBlocked = 'you answered it yourself'; }
  if (lead.autoSendAt) { patch.autoSendAt = 0; patch.autoSendBlocked = 'you answered it yourself'; }
  const fresh = { ...lead, ...patch };
  fresh.card = fresh.kind === 'thread' ? buildThreadCard(fresh) : buildCard(fresh);
  await updateLead(lead.threadId, { ...patch, card: fresh.card });
  const back = await telegram.editIntoCard(cfg.telegramChatId, ev.replyTo, fresh, kind === 'PM' ? 'PM' : 'reply', cfg);
  if (!back) await telegram.resend(fresh, cfg, kind === 'PM' ? 'PM' : 'reply');
  await log(`took your answer for "${lead.title}" from Telegram (${field === 'dm' ? 'PM' : 'public reply'})`);
  return true;
}

/** 1.28.1: the short guide - sent and pinned once after the update, and again on "guide". */
export const GUIDE = [
  '📌 <b>HAF Watcher - shortcuts</b>',
  '',
  '📡 <b>Ping</b> (🎰 casino · 🧪 peptides · 🔎 SEO buyers · 💳 payments · 👀 watch: cloak, replica) - new + bumped, list only',
  '<b>ping</b> - fresh read (if none in 10 min), last 1 hour',
  '<b>ping casino</b> · <b>ping peptide</b> · <b>ping seo</b> · <b>ping payment</b> · <b>ping replica</b> - one topic or word, fresh, last 24 h',
  '<b>ping today</b> · <b>ping yesterday</b> · <b>ping 6h</b> · <b>ping casino today</b> - saved list, no BHW page',
  '🔔 Auto ping every 15 min · ✗ on a ping hides that thread',
  '',
  '📋 <b>Boards</b> - first page of a board, only threads you have not replied to, with posts in each',
  '<b>boards</b> - pick a board · <b>boards google</b> · <b>boards facebook</b> · <b>boards cloaking</b>',
  '',
  '🆕 <b>New threads</b> (saved every 15 min, kept 7 days)',
  '<b>new</b> · <b>new 1 hour</b> · <b>new 12 hours</b> · <b>new today</b> · <b>new yesterday</b> · <b>new 3d</b>',
  '<b>new casino</b> · <b>new peptide today</b> - one topic',
  'Buttons: 🛒 Buyers · 💬 Generic · All · topics',
  '🔔 <b>new words</b> · <b>new add &lt;word&gt;</b> · <b>new drop &lt;word&gt;</b> - instant alert words',
  '🎯 <b>buyers today</b> · <b>buyers yesterday</b> - hidden buyers outside HAF (list only) · <b>buyers off</b> / <b>buyers on</b>',

  '',
  '🔎 <b>Search a word</b>',
  '<b>peptide</b> - last 30 days',
  '<b>peptide today</b> · <b>peptide yesterday</b> · <b>peptide 3d</b> · <b>peptide 20 dec</b> · <b>peptide 18-21 dec</b>',
  'Buttons: 🆕 New · 💼 HAF · All · Buyers · Services · Questions',
  '',
  '💼 <b>HAF</b>',
  '<b>haf</b> · <b>next</b> · <b>pending</b> · <b>auto on</b> / <b>auto off</b>',
  '✉️ PMs only when you tap <b>Post DM Now</b> on a HAF / Want to Buy card',
  '🧊 <b>cool</b> - hold everything · <b>cool off</b> - end the hold, auto stays off · <b>auto on</b> - end the hold + auto PMs',
  '',
  '⚙️ <b>status</b> · <b>resume</b> (after you solve a BHW check) · <b>help</b> (everything) · <b>guide</b> (pin this again)'
].join('\n');

async function pinGuide(cfg) {
  if (!cfg.telegramChatId || !(await telegram.hasToken())) return false;
  const id = await telegram.sayPinned(cfg.telegramChatId, GUIDE);
  if (id) await chrome.storage.local.set({ guidePinnedAt: Date.now(), guideMsgId: id });
  return !!id;
}
/** 1.32.1: the code words go out (and get pinned) only when their TEXT changed - never on a restart or an update that left them alone. */
const guideHash = (t) => { let x = 0; for (const ch of String(t)) x = (Math.imul(x, 31) + ch.codePointAt(0)) | 0; return String(x); };
export async function guideOnce() {
  const want = guideHash(GUIDE);
  const { guideTextHash } = await chrome.storage.local.get('guideTextHash');
  if (guideTextHash === want) return { skipped: 'same text' };
  const cfg = await getConfig();
  if (await pinGuide(cfg)) { await chrome.storage.local.set({ guideTextHash: want }); return { sent: true }; }
  return { skipped: 'telegram not ready' };
}

const HELP = [
  '🧭 <b>Every keyword this bot understands</b>',
  '',
  '<b>Status</b>',
  '<b>status</b> - everything: sent, skipped, waiting, auto mode, caps, Claude, connection',
  '<b>sent</b> - what went out today, who sent it (you or auto), with links',
  '<b>skipped</b> - what was passed over today, by whom and why',
  '<b>today</b> - today\'s posts and PMs · <b>digest</b> / <b>digest 14</b> - per day, last N days',
  '<b>stats</b> - the other-forums numbers · <b>log</b> / <b>log 30</b> - the dashboard log lines',
  '<b>test claude</b> - one real question to Claude, and the reason if it fails',
  '<b>credits</b> - Claude spend today, daily limit, credits left · <b>credits 20</b> - tell it you topped up $20',
  '',
  '<b>Auto mode</b> (private message only, never a public post)',
  '<b>auto on</b> - switch it on · <b>auto off</b> - switch it off and stop any countdown',
  '<b>auto</b> - auto mode in numbers: sent, counting down, held, left for you and why',
  '<b>blocks</b> - the deal-breaker phrases auto mode refuses · <b>block payment after posting</b> · <b>unblock …</b>',
  '<b>retry &lt;thread url&gt;</b> - run auto mode on one thread it left for you, by link or number',
  '<b>auto test</b> - try it on the newest HAF thread ONLY: Claude screens it, the PM counts down, nothing else is touched',
  '',
  '<b>Working the queue</b>',
  '<b>next</b> / <b>next 5</b> - the next unanswered thread(s) · <b>next reset</b> - start over',
  '<b>haf</b> / <b>haf 24</b> - Hire a Freelancer threads with no DM and no reply yet',
  '<b>pending</b> / <b>pending 48</b> - everything not yet dealt with, as cards',
  '<b>others off</b> / <b>others on</b> - mute or unmute the other forums on Telegram (off = Hire a Freelancer only)',
  '<b>push on</b> / <b>push off</b> - also send the swept backlog as cards, or keep it for next',
  '<b>pm cap 30</b> / <b>pm cap off</b> - the daily limit on private messages ("pm cap" shows it)',
  '<b>radar help</b> - Reply Radar: public-reply threads by the hour, and <b>next casino</b> for a live search',
  '<b>online</b> - how many are on BHW right now and today so far · <b>online now</b> - read it this minute · <b>online quiet</b> / <b>online every</b> - the half-hour message off / on · <b>online on</b> / <b>online off</b>',
  '',
  '<b>Search</b>',
  '<b>new</b> · <b>new 12 hours</b> · <b>new today</b> · <b>new yesterday</b> · <b>new 3d</b> · <b>new casino today</b> - new threads from the 7-day database (BHW read every 15 min, plus a quick top-up when you ask): 🛒 Buyers / 💬 Generic / All and topic buttons',
  '<b>ping</b> · <b>ping casino</b> · <b>ping today</b> · <b>ping 6h</b> · <b>ping seo yesterday</b> - casino / peptides / SEO buyers / 💳 payments (high risk) / 👀 watch (cloak, replica), new + bumped; plain ping and ping &lt;topic&gt; read BHW fresh if the last read is over 10 min old, with a time it is the saved list only',
  '<b>new words</b> · <b>new add &lt;word&gt;</b> · <b>new drop &lt;word&gt;</b> - alert words (a ping as soon as a new thread has one) · <b>new off</b> / <b>new on</b> - the 3-hour reads',
  '<b>casino</b> (any word) - one BHW search for that word: newest threads of the last 30 days, up to 5 pages, duplicates removed. Counts first (🆕 New = not shown to you before / 💼 HAF = Hire a Freelancer + Want to Buy / All), then tap New / HAF / All / Buyers / Services / Questions / Low replies for the list (title = link, replies, NEW or (n) shown before, +k replies since)',
  '<b>casino today</b> / <b>casino yesterday</b> / <b>casino friday</b> / <b>casino 3d</b> / <b>casino 20 dec</b> / <b>casino 18-21 dec</b> / <b>casino since 19 dec</b> - the same search, only threads started on those days (last 30 days at most)',
  '<b>casino new</b> · <b>casino bump</b> · <b>casino done</b> - only fresh, only bumped, only answered',
  '',
  '<b>What is watched</b>',
  '<b>watching</b> - the forums and words being watched',
  '<b>watch casino</b> / <b>watch casino bump</b> / <b>watch &lt;forum url&gt;</b> - add one',
  '<b>unwatch casino</b> / <b>unwatch Google Ads</b> - remove one',
  '<b>load Google Ads 2</b> - put that forum\'s last 2 days into the queue',
  '<b>seed Google Ads</b> - read that forum\'s replies into the answer bank',
  '<b>exclude &lt;thread url&gt;</b> - never show that thread again',
  '',
  '<b>Your own service threads</b>',
  '<b>track &lt;url&gt; &lt;label&gt;</b> · <b>untrack &lt;label&gt;</b> · <b>services</b> · <b>bumped &lt;label&gt;</b> · <b>idea &lt;label&gt;</b> · <b>traffic</b>',
  '',
  '<b>This list</b>: <b>keywords</b>, <b>commands</b> or <b>help</b>',
  '',
  'On any card: 📋 <b>Material</b> sends the question, the replies already there and similar past answers. '
  + 'Write your answer, then <b>reply to the card</b> with it - Chrome posts it when you tap 🚀.'
].join('\n');

async function takeHuntCommand(ev, cfg) {
  const body = String(ev.body || '').trim();
  let m;
  { const q = hb.parseAsk(body); if (q) { await buyersAsk(q, cfg); return true; } }   // 1.35.0: "buyers today"
  { const q = ndb.parseNew(body, { tz: zoneOf(cfg), parseWhen: kws.parseWhen }); if (q) { await newAsk(q, cfg); return true; } }   // 1.33.0
  // 1.29.1: "limit 2" - Claude's daily spend limit in dollars, from the phone.
  { const lm = body.match(/^\/?(?:claude\s+)?(?:limit|budget)\s+\$?(\d{1,3}(?:\.\d{1,2})?)\s*[.!]?$/i);
    if (lm) { const v = Number(lm[1]); await setBudget(v); await telegram.say(cfg.telegramChatId, v > 0 ? `💵 Claude's daily limit is now $${v.toFixed(2)}. At the limit Claude stops for the day and the built-in templates take over.` : '💵 Claude\'s daily limit is off (no cap).'); return true; } }
  // 1.29.1: you cleared BHW's check yourself in the server's Chrome - start reading again now, slowly.
  if (/^\/?(resume|unpause|captcha (cleared|done|ok)|cleared)\s*[.!]?$/i.test(body)) {
    const was = await radarPaused();
    await chrome.storage.local.remove([WALL_KEY, RADAR_WALL_KEY, WALL_STRIKES_KEY, 'bhwCheckTab']);
    await chrome.storage.local.set({ hafSlowUntil: Date.now() + 2 * 3600000 });
    await chrome.storage.local.remove('watch_bhwWall');
    await log(`resume: you said the BHW check is cleared${was ? '' : ' (nothing was paused)'} - reading again, HAF at the slow pace for 2 h`);
    await telegram.say(cfg.telegramChatId, was
      ? '▶️ Resumed. HAF reads every 10 min for 2 hours, then every 6 min. If BHW shows its check again, I pause 15 min, then 30, 60, 120, and re-check by myself.'
      : '▶️ Nothing was paused - everything is already reading.');
    return true;
  }
  if (/^\/?(guide|pin guide|code ?words)\s*[.!]?$/i.test(body)) { if (!(await pinGuide(cfg))) await telegram.say(cfg.telegramChatId, GUIDE, { html: true }); return true; }
  if ((m = body.match(/^\/?next\b\s*(\d+|reset)?\s*$/i))) { await sendNext(cfg, m[1]); return true; }
  if ((m = body.match(/^\/?haf\b\s*(\d+)?\s*$/i))) {
    await sendPending(cfg, m[1] ? Number(m[1]) : (Number(cfg.threadMaxAgeHours) || 48), { only: 'haf' });
    return true;
  }
  if ((m = body.match(/^\/?(?:others?|other\s+(?:sources?|forums?|threads?|posts?)|forums?)\s*(on|off)?[.!]?\s*$/i))) {
    if (m[1]) {
      const on = m[1].toLowerCase() === 'on';
      await setConfig({ telegramOtherSources: on });
      await telegram.say(cfg.telegramChatId, on
        ? '📣 Other sources are ON - threads from the watched forums and your watch words come here as cards again. "others off" to mute them.'
        : '🔕 Other sources are OFF - only Hire a Freelancer reaches this chat. The rest stays on the dashboard, Other sources tab. "others on" to bring them back.');
    } else {
      await telegram.say(cfg.telegramChatId, `Other sources on Telegram: ${cfg.telegramOtherSources ? 'ON' : 'OFF (Hire a Freelancer only)'}. Send "others on" or "others off".`);
    }
    return true;
  }
  if (/^\/?(?:test\s+claude|claude\s+test|check\s+claude)[.!]?\s*$/i.test(body)) {
    await telegram.say(cfg.telegramChatId, '🤖 Asking Claude one real question - up to 45 seconds…');
    const r = await testCall(cfg).catch((e) => ({ ok: false, error: e.message }));
    const tips = Array.isArray(r?.bullets?.tips) ? r.bullets.tips : Array.isArray(r?.bullets) ? r.bullets : [];
    await telegram.say(cfg.telegramChatId, r?.ok
      ? `✅ Claude is working (${r.model}, ${(r.ms / 1000).toFixed(1)}s, $${Number(r.cost || 0).toFixed(4)}).\n\nIt wrote:\n${tips.map((t) => `• ${t}`).join('\n')}`
        + (r.bullets?.pm ? `\n\nScreen verdict: ${r.bullets.pm}${r.bullets.why ? ` - ${r.bullets.why}` : ''}` : '')
      : `❌ Claude is NOT working.\nReason: ${r?.error || r?.note || 'it answered, but with nothing usable'}\n\n`
        + 'Usual causes: the key was pasted wrong, the account has no credits (console.anthropic.com → Billing), or the daily limit in Settings is used up.');
    return true;
  }
  if (/^\/?(?:blocks|blocked|deal-?breakers?)\s*$/i.test(body)) {
    const list = cfg.autoSkipPhrases || [];
    await telegram.say(cfg.telegramChatId, `🚫 <b>Deal-breakers</b> - auto mode never messages a thread containing one (${list.length}):\n`
      + list.map((p) => `• <code>${escHtml(p)}</code>`).join('\n').slice(0, 3300)
      + `\n\nOnly my services: ${cfg.autoRequireMatch !== false ? 'yes' : 'no'} · Minimum budget: ${Number(cfg.autoMinBudget) > 0 ? '$' + cfg.autoMinBudget : 'none'}`
      + '\n\n"block <phrase>" adds one, "unblock <phrase>" removes one.', { html: true });
    return true;
  }
  if ((m = body.match(/^\/?block\s+(.+)/i))) {
    const phrase = m[1].trim();
    try { new RegExp(phrase, 'i'); } catch (e) { await telegram.say(cfg.telegramChatId, `❌ That will not work as a pattern: ${e.message}`); return true; }
    const list = (cfg.autoSkipPhrases || []).filter((p) => String(p).toLowerCase() !== phrase.toLowerCase());
    list.push(phrase);
    await setConfig({ autoSkipPhrases: list });
    await telegram.say(cfg.telegramChatId, `🚫 Auto mode will not message any thread containing "${phrase}". It still reaches you as a card, for your own decision.`);
    return true;
  }
  if ((m = body.match(/^\/?unblock\s+(.+)/i))) {
    const phrase = m[1].trim().toLowerCase();
    const list = (cfg.autoSkipPhrases || []).filter((p) => String(p).toLowerCase() !== phrase);
    if (list.length === (cfg.autoSkipPhrases || []).length) { await telegram.say(cfg.telegramChatId, `❌ "${m[1].trim()}" is not on the list. Send "blocks" to see it.`); return true; }
    await setConfig({ autoSkipPhrases: list });
    await telegram.say(cfg.telegramChatId, `✅ Removed "${m[1].trim()}" from the deal-breakers.`);
    return true;
  }
  // "pm cap 30", "pm cap off", "pm cap" - the daily PM limit, from the phone.
  { const m = body.match(/^\/?(?:pm|dm)s?\s*(?:cap|limit)\s*(off|none|\d{1,4})?\s*$/i);
    if (m) {
      const r = await getRateState();
      if (m[1] != null) {
        const n = /off|none/i.test(m[1]) ? 0 : Math.min(500, Number(m[1]));
        await setConfig({ maxDmsPerDay: n });
        await log(`PM cap set to ${n || 'no cap'} from Telegram`);
        await telegram.say(cfg.telegramChatId, `📊 Daily PM limit is now ${n ? n : 'OFF (no limit)'}. Sent today: ${r.dmCount || 0}. Waiting PMs go out one at a time from the next minute.`);
      } else {
        await telegram.say(cfg.telegramChatId, `📊 Daily PM limit: ${Number(cfg.maxDmsPerDay) > 0 ? cfg.maxDmsPerDay : 'OFF (no limit)'} · sent today: ${r.dmCount || 0}. Change it with "pm cap 30" or "pm cap off".`);
      }
      return true;
    } }
  if (/^\/?stats\b/i.test(body)) { await sendStats(cfg); return true; }
  if (/^\/?(?:keywords?|commands?|menu)\b/i.test(body)) { await telegram.say(cfg.telegramChatId, HELP, { html: true }); return true; }
  if (/^\/?sent\b\s*$/i.test(body)) { await sendSentList(cfg); return true; }
  if ((m = body.match(/^\/?(?:credits?|claude|balance)\b\s*\$?\s*([\d.]+)?\s*$/i))) {
    let note = '';
    if (m[1]) {
      try { await addCredits(Number(m[1])); note = `✅ Added $${Number(m[1]).toFixed(2)} to the top-up total.\n\n`; }
      catch (e) { note = `❌ ${e.message}\n\n`; }
    }
    const ai = await aiStatus().catch(() => null);
    await telegram.say(cfg.telegramChatId, note + (ai ? claudeLines(ai, 0).join('\n') : 'Claude status unavailable.'));
    return true;
  }
  if (/^\/?skipped\b\s*$/i.test(body)) { await sendSkippedList(cfg); return true; }
  if ((m = body.match(/^\/?push\b\s*(on|off)?\s*$/i))) {
    if (m[1]) {
      const on = m[1].toLowerCase() === 'on';
      await setConfig({ pushBacklog: on });
      await telegram.say(cfg.telegramChatId, on
        ? '📨 Push is ON - every thread the sweeps find from the last 48h comes here as a card too, six per check. "push off" to go back to pull.'
        : '📭 Push is OFF - sweeps fill the queue quietly; new and bumped threads still come as cards. Send "next 5" to pull.');
    } else await telegram.say(cfg.telegramChatId, `📨 Push is ${cfg.pushBacklog ? 'ON' : 'OFF'}. Send "push on" or "push off".`);
    return true;
  }
  if ((m = body.match(/^\/?log\b\s*(\d+)?/i))) { await sendLog(cfg, m[1] ? Number(m[1]) : 15); return true; }
  if (/^\/?watching\b/i.test(body)) { await sendWatching(cfg); return true; }
  if ((m = body.match(/^\/?watch\s+(.+)/i))) { await telegram.say(cfg.telegramChatId, await watchCmd(cfg, m[1])); return true; }
  if ((m = body.match(/^\/?unwatch\s+(.+)/i))) { await telegram.say(cfg.telegramChatId, await unwatchCmd(cfg, m[1])); return true; }
  if ((m = body.match(/^\/?seed\s+(.+)/i))) { await seedForum(cfg, m[1]); return true; }
  if ((m = body.match(/^\/?load\s+(.+?)(?:\s+(\d+))?\s*$/i))) {
    const r = await loadForum(cfg, m[1], m[2] ? Number(m[2]) : 2);
    await telegram.say(cfg.telegramChatId, r.error ? `❌ ${r.error}`
      : `📥 ${r.label}: ${r.loaded} thread(s) from the last ${r.days} day(s) added to the queue (${r.scanned} looked at). Send "next" to work through them.`);
    return true;
  }
  if (/^\/?(?:help|commands|start)\b/i.test(body)) { await telegram.say(cfg.telegramChatId, HELP, { html: true }); return true; }
  return false;
}

const UNSTRUCK = (l) => !SILENT_STATUSES.includes(l.status) && !l.pmSent && String(l.threadId) !== 'sample';
const activityOf = (l) => new Date((l.bump && l.bumpedAt) || l.postedAt || l.foundAt || 0).getTime();

/** "next": the queue of unanswered threads, newest first, one page at a time. */
async function sendNext(cfg, arg) {
  if (!cfg.telegramChatId) return;
  const { nextCursor: cur0 } = await chrome.storage.local.get('nextCursor');
  let cur = cur0 && Date.now() - (cur0.at || 0) < 12 * 3600000 ? cur0 : { served: [], at: Date.now() };
  if (String(arg || '').toLowerCase() === 'reset') cur = { served: [], at: Date.now() };
  const n = Math.min(Math.max(1, Number(arg) || 1), 8);
  const hours = Number(cfg.threadMaxAgeHours) || 48;
  const cutoff = Date.now() - hours * 3600000;
  const queue = (await getLeads()).filter((l) => UNSTRUCK(l) && activityOf(l) >= cutoff
    && (cfg.telegramOtherSources || l.kind !== 'thread')).sort((a, b) => activityOf(b) - activityOf(a));
  if (!queue.length) { await telegram.say(cfg.telegramChatId, `✅ Queue empty - nothing unanswered from the last ${hours}h.`); return; }
  const todo = queue.filter((l) => !cur.served.includes(String(l.threadId)));
  if (!todo.length) {
    await chrome.storage.local.set({ nextCursor: { served: [], at: Date.now() } });
    await telegram.say(cfg.telegramChatId, `🔁 You have seen all ${queue.length} unanswered thread(s) from the last ${hours}h. `
      + 'Send "next" again to go round once more, or Skip the ones you will not answer.');
    return;
  }
  const batch = todo.slice(0, n);
  const t = await telegram.sendLeads(batch, cfg, { max: n });
  for (const id of t.sentIds || []) {
    const shown = t.approved?.[String(id)] || {};
    const l = batch.find((x) => String(x.threadId) === String(id)) || {};
    await stampCards(id, t.cards?.[String(id)], { tgSentAt: l.tgSentAt || new Date().toISOString(),
      dmApproved: shown.dm || '', draftApproved: shown.draft || '' });
  }
  cur.served.push(...(t.sentIds || []).map(String)); cur.at = Date.now();
  await chrome.storage.local.set({ nextCursor: cur });
  const left = Math.max(0, todo.length - (t.sent || 0));
  await telegram.say(cfg.telegramChatId, `▶️ ${t.sent || 0} sent · ${left} more unanswered in the last ${hours}h.`
    + (left ? ' Send "next" for the next one, "next 3" for three.' : ''));
}

const SEARCH_BATCH = 8;

/**
 * A word on its own is a search: "casino", "casino new", "casino bump",
 * "casino done". Results come as cards, newest activity first, a page at a
 * time - the same query again continues where it left off.
 */
async function takeSearch(ev, cfg) {
  const raw = String(ev.body || '').trim();
  if (!raw || raw.startsWith('/')) return false;
  const words = raw.split(/\s+/);
  if (words.length > 6 || raw.length > 80) {
    await telegram.say(cfg.telegramChatId, '✍️ To use that as an answer, reply to the thread card (swipe it, or tap ✍️ My answer first). '
      + 'To search, send a word or two: "casino", "casino bump". Send "help" for everything.');
    return true;
  }
  let mode = 'all';
  const last = words[words.length - 1].toLowerCase();
  if (words.length > 1 && ['new', 'bump', 'bumped', 'done'].includes(last)) { mode = last === 'bumped' ? 'bump' : last; words.pop(); }
  const query = words.join(' ');
  // 1.27.3: a plain word ("casino", "casino gambling") is a live BHW search, same as "next casino".
  // "casino new / bump / done" still looks only at what was already read. Chat words never search.
  if (mode === 'all') {
    if (/^(ok(ay)?|yes|yeah|no|nope|thanks?|thank you|thx|hi|hello|hey|good|great|nice|fine|cool|test|hmm+|k)$/i.test(query)) return false;
    await radarSearch(query, 0, cfg);
    return true;
  }
  const leads = await getLeads();
  const pool = Object.values((await chrome.storage.local.get(HUNT_POOL_KEY))[HUNT_POOL_KEY] || {});
  const found = await searchIndex(query, { mode, leads, limit: 200,
    extra: pool.map((h) => ({ threadId: String(h.id), url: h.url, title: h.title, author: h.author, snippet: '', source: 'hunt',
      forum: h.forum, startedAt: h.startedAt, lastActivityAt: h.lastActivityAt || h.startedAt, bumps: 0 })) });
  if (!found.length) {
    await telegram.say(cfg.telegramChatId, `🔎 Nothing for "${query}"${mode !== 'all' ? ` (${mode})` : ''} in the last ${cfg.indexDays || 7} days. `
      + `The index only holds threads seen since install. "watch ${query}" makes every new one come here.`);
    return true;
  }
  const { searchCursor: cur } = await chrome.storage.local.get('searchCursor');
  let offset = cur && cur.query === query && cur.mode === mode && Date.now() - cur.at < 3600000 ? cur.offset : 0;
  if (offset >= found.length) offset = 0;
  const page = found.slice(offset, offset + SEARCH_BATCH);
  await chrome.storage.local.set({ searchCursor: { query, mode, offset: offset + page.length, at: Date.now() } });

  const byId = new Map(leads.map((l) => [String(l.threadId), l]));
  const batch = [], made = [];
  for (const e of page) {
    let l = byId.get(String(e.threadId));
    if (!l) {
      const src = { key: e.source || SITE_KEY, label: sourceLabelOf(cfg, e.source), kind: String(e.source || '').startsWith('forum:') ? 'forum' : 'site' };
      l = enrichThread({ threadId: e.threadId, url: e.url, title: e.title, author: e.author, snippet: e.snippet,
                         postedAt: e.startedAt || e.lastActivityAt, lastActivityAt: e.lastActivityAt,
                         postedAtSource: e.startedAt ? 'listing' : 'feed', startedAt: e.startedAt, forum: e.forum, forumNode: e.forumNode },
                       cfg, { source: src, bump: e.tag === 'BUMP', bumpedAt: e.bumpedAt || null, bumpWanted: true });
      made.push(l);
    } else if (l.kind === 'thread') {
      l = { ...l, bump: e.tag === 'BUMP' || !!l.bump, bumpedAt: l.bumpedAt || e.bumpedAt || null };
    }
    l = { ...l, searchTag: e.tag };
    if (l.kind === 'thread') l.card = buildThreadCard(l);
    batch.push(l);
  }
  if (made.length) await recordLeads(made);
  const t = await telegram.sendLeads(batch, cfg, { max: SEARCH_BATCH });
  for (const id of t.sentIds || []) {
    const shown = t.approved?.[String(id)] || {};
    const l = batch.find((x) => String(x.threadId) === String(id)) || {};
    await stampCards(id, t.cards?.[String(id)], { tgSentAt: l.tgSentAt || new Date().toISOString(),
      dmApproved: shown.dm || '', draftApproved: shown.draft || '' });
  }
  const tally = (tag) => found.filter((e) => e.tag === tag).length;
  const left = found.length - offset - page.length;
  await telegram.say(cfg.telegramChatId, `🔎 "${query}"${mode !== 'all' ? ` · ${mode}` : ''}: ${t.sent || 0} of ${found.length} `
    + `(${tally('NEW')} new · ${tally('BUMP')} bump · ${tally('DONE')} done)`
    + (left > 0 ? ` - send it again for the next ${Math.min(SEARCH_BATCH, left)}.` : ' - that is all of them.'));
  return true;
}

/** When the last check ran, when the next is due, and whether BHW has us paused. */
async function checkLine(cfg) {
  const { lastPollAt = 0, whatsNewSeenAt = 0 } = await chrome.storage.local.get(['lastPollAt', 'whatsNewSeenAt']);
  const ago = (t) => (t ? `${Math.max(0, Math.round((Date.now() - t) / 60000))} min ago` : 'never');
  const until = await walled();
  let alarm = null;
  try { alarm = await chrome.alarms.get(FEED_ALARM); } catch { /* no alarms API */ }
  const next = alarm?.scheduledTime ? `${Math.max(0, Math.round((alarm.scheduledTime - Date.now()) / 60000))} min` : '?';
  return `Checks: last ${ago(lastPollAt)} · What's new ${ago(whatsNewSeenAt)} · next in ${next}`
    + (until ? ` · ⏸ paused by a BHW wall until ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '');
}

/** "sent": everything that went out today, who sent it, with links. */
async function sendSentList(cfg) {
  const leads = await getLeads();
  const day = new Date().toLocaleDateString('en-CA');
  const today = (t) => !!t && new Date(t).toLocaleDateString('en-CA') === day;
  const pms = leads.filter((l) => l.pmSent && today(l.pmSentAt));
  const replies = leads.filter((l) => l.status === 'POSTED' && today(l.decidedAt || l.foundAt));
  if (!pms.length && !replies.length) { await telegram.say(cfg.telegramChatId, '📭 Nothing sent yet today.'); return; }
  const t = (s) => escHtml(String(s || '').slice(0, 55));
  const lines = [`✉️ <b>Sent today</b> - ${pms.length} PM(s), ${replies.length} public repl${replies.length === 1 ? 'y' : 'ies'}`];
  if (pms.length) {
    lines.push('', '<b>PMs</b>');
    for (const l of pms.slice(0, 15)) lines.push(`• ${today(l.autoSentAt) ? '⚡ auto' : '👆 you'} → ${escHtml(l.author)} - <a href="${escHtml(l.pmUrl || l.url)}">${t(l.title)}</a>`);
    if (pms.length > 15) lines.push(`…and ${pms.length - 15} more`);
  }
  if (replies.length) {
    lines.push('', '<b>Public replies</b> (always your tap)');
    for (const l of replies.slice(0, 15)) lines.push(`• ${escHtml(l.sourceLabel || 'HAF')} - <a href="${escHtml(l.postUrl || l.url)}">${t(l.title)}</a>`);
    if (replies.length > 15) lines.push(`…and ${replies.length - 15} more`);
  }
  await telegram.say(cfg.telegramChatId, lines.join('\n').slice(0, 3900), { html: true });
}

/** "skipped": what was passed over today, by whom, and why. */
async function sendSkippedList(cfg) {
  const leads = await getLeads();
  const day = new Date().toLocaleDateString('en-CA');
  const today = (t) => !!t && new Date(t).toLocaleDateString('en-CA') === day;
  const byYou = leads.filter((l) => l.status === 'SKIPPED' && today(l.decidedAt));
  const byAuto = leads.filter((l) => l.kind !== 'thread' && l.autoSendBlocked && !l.pmSent && today(l.foundAt));
  const held = leads.filter((l) => l.kind !== 'thread' && l.autoSendHeld && !l.pmSent && today(l.foundAt));
  if (!byYou.length && !byAuto.length && !held.length) { await telegram.say(cfg.telegramChatId, '✅ Nothing skipped today.'); return; }
  const t = (s) => escHtml(String(s || '').slice(0, 50));
  const lines = [`⏭ <b>Skipped today</b> - ${byAuto.length} by auto mode, ${byYou.length} by you, ${held.length} held`];
  if (byAuto.length) {
    lines.push('', '<b>Auto mode left these for you</b> (send the PM yourself from its card, or "pending")');
    for (const l of byAuto.slice(0, 12)) lines.push(`• <a href="${escHtml(l.url)}">${t(l.title)}</a>\n   ${escHtml(String(l.autoSendBlocked).slice(0, 90))}`);
    if (byAuto.length > 12) lines.push(`…and ${byAuto.length - 12} more`);
  }
  if (held.length) {
    lines.push('', '<b>Held by you</b>');
    for (const l of held.slice(0, 8)) lines.push(`• <a href="${escHtml(l.url)}">${t(l.title)}</a>`);
  }
  if (byYou.length) {
    lines.push('', '<b>Skipped by you</b>');
    for (const l of byYou.slice(0, 12)) lines.push(`• <a href="${escHtml(l.url)}">${t(l.title)}</a>`);
    if (byYou.length > 12) lines.push(`…and ${byYou.length - 12} more`);
  }
  await telegram.say(cfg.telegramChatId, lines.join('\n').slice(0, 3900), { html: true });
}

/** The dashboard log, on your phone. */
async function sendLog(cfg, n = 15) {
  const lines = (await getLog()).slice(0, Math.min(40, Math.max(1, n)));
  if (!lines.length) { await telegram.say(cfg.telegramChatId, 'The log is empty.'); return; }
  const text = lines.map((e) => `${e.level === 'error' ? '❗' : '·'} ${String(e.t).slice(11, 16)} ${escHtml(e.msg)}`).join('\n');
  await telegram.say(cfg.telegramChatId, `🧾 <b>Last ${lines.length} log line(s)</b> (newest first, UTC)\n${text}`.slice(0, 3900), { html: true });
}

async function sendStats(cfg) {
  const leads = await getLeads();
  const day = new Date().toLocaleDateString('en-CA');
  const on = (t) => localDay(t) === day;   // 1.31: your local date, not UTC (00:00-07:00 Bangkok counted as yesterday)
  const today = leads.filter((l) => on(l.foundAt));
  const haf = today.filter((l) => l.kind !== 'thread').length;
  const forums = today.filter((l) => l.kind === 'thread' && String(l.source).startsWith('forum:')).length;
  const site = today.filter((l) => l.kind === 'thread' && l.source === SITE_KEY).length;
  const posted = leads.filter((l) => l.status === 'POSTED' && on(l.decidedAt || l.foundAt)).length;
  const pms = leads.filter((l) => l.pmSent && on(l.pmSentAt)).length;
  const hours = Number(cfg.threadMaxAgeHours) || 48;
  const cutoff = Date.now() - hours * 3600000;
  const waiting = leads.filter((l) => UNSTRUCK(l) && activityOf(l) >= cutoff).length;
  const idx = await indexStats();
  const bank = await bankStats();
  const r = await getRateState();
  const srcs = sourcesOf(cfg).filter((s) => s.enabled && s.kind === 'forum').map((s) => s.label);
  const words = watchWordsOf(cfg).filter((w) => w.enabled).map((w) => w.word);
  const cap = (used, max) => (Number(max) > 0 ? `${used}/${max}` : `${used}`);
  await telegram.say(cfg.telegramChatId, [
    '📊 <b>Hunt today</b>',
    `Found: ${haf} HAF · ${forums} forum · ${site} site-wide`,
    `Answered: ${posted} posted · ${pms} PM${pms === 1 ? '' : 's'}`,
    `Waiting: ${waiting} unanswered from the last ${hours}h - send "next"`,
    `Caps: ${cap(r.count || 0, cfg.maxPostsPerDay)} replies · ${cap(r.dmCount || 0, cfg.maxDmsPerDay)} PMs`,
    `Index: ${idx.size} threads (${idx.bumped} bumped) · Bank: ${bank.threads} threads / ${bank.replies} replies`,
    `Watching: ${escHtml(srcs.join(', ') || 'no forums')} · words: ${escHtml(words.join(', ') || 'none')}`,
    await checkLine(cfg)
  ].join('\n'), { html: true });
}

async function watchCmd(cfg, raw) {
  const arg = String(raw || '').trim();
  const bump = /\bbump\b/i.test(arg);
  const target = arg.replace(/\bbump\b/ig, '').trim();
  const url = normalizeForumUrl(target);
  if (url) {
    if (forumNodeOf(url) === HAF_NODE) return 'That is Hire a Freelancer - already watched, always.';
    const list = (cfg.watchForums || []).filter((f) => normalizeForumUrl(f.url) !== url);
    const label = labelFromUrl(url);
    list.push({ url, label, enabled: true, bumpAlerts: bump });
    await setConfig({ watchForums: list });
    return `👀 Watching forum "${label}"${bump ? ' with bump alerts' : ''}. Its first look indexes quietly; new threads after that come here. "seed ${label}" fills the answer bank from it.`;
  }
  if (!target) return '❌ Send a forum URL or a word: "watch casino", "watch casino bump", or "watch https://www.blackhatworld.com/forums/x.83/".';
  const list = (cfg.watchWords || []).filter((w) => String(w.word).toLowerCase() !== target.toLowerCase());
  list.push({ word: target, enabled: true, bumpAlerts: bump });
  await setConfig({ watchWords: list, siteWideEnabled: true });
  return `👀 Watching the whole site for "${target}"${bump ? ' with bump alerts' : ''}. Send "${target}" any time to search what is already indexed.`;
}

async function unwatchCmd(cfg, raw) {
  const t = String(raw || '').trim().toLowerCase();
  const url = normalizeForumUrl(t);
  const forums = (cfg.watchForums || []).filter((f) =>
    !(normalizeForumUrl(f.url) === url || String(f.label || '').toLowerCase() === t || labelFromUrl(f.url).toLowerCase() === t));
  const words = (cfg.watchWords || []).filter((w) => String(w.word).toLowerCase() !== t);
  const removed = ((cfg.watchForums || []).length - forums.length) + ((cfg.watchWords || []).length - words.length);
  if (!removed) return `❌ Nothing called "${raw}" is being watched. Send "watching" for the list.`;
  await setConfig({ watchForums: forums, watchWords: words });
  return `🗑️ Stopped watching "${String(raw).trim()}".`;
}

async function sendWatching(cfg) {
  const srcs = sourcesOf(cfg).filter((s) => s.kind === 'forum');
  const words = watchWordsOf(cfg);
  const lines = ['👀 <b>Watching</b>', '• Hire a Freelancer (always)'];
  for (const s of srcs) lines.push(`• ${escHtml(s.label)} - ${s.enabled ? 'on' : 'off'}${s.bumpAlerts ? ', bump alerts' : ''}\n  ${escHtml(s.url)}`);
  lines.push(`Site-wide feed: ${cfg.siteWideEnabled !== false ? 'on' : 'off'} - words: `
    + (words.length ? words.map((w) => `${escHtml(w.word)}${w.bumpAlerts ? ' (bump)' : ''}${w.enabled ? '' : ' (off)'}`).join(', ') : 'none yet - "watch casino"'));
  await telegram.say(cfg.telegramChatId, lines.join('\n'), { html: true });
}

/**
 * "load <forum> [days]": the last N days of a watched forum, straight into the
 * queue - not announced (that would be a flood), but "next" and search serve
 * them. For the first day, and for a forum you only just added.
 */
export async function loadForum(cfg, raw, days = 2) {
  const t = String(raw || '').trim().toLowerCase();
  const src = sourcesOf(cfg).find((s) => s.kind === 'forum' && (s.label.toLowerCase() === t || normalizeForumUrl(t) === s.url || s.node === t));
  if (!src) return { error: `No watched forum matches "${raw}". Send "watching" for the list.` };
  const span = Math.max(1, Number(days) || 2);
  const from = Date.now() - span * 86400000;
  let pages = 0, listing = {};
  for (const step of [2, 2, 3, 3]) {
    pages += step;
    listing = cfg.readMode === 'feeds' ? await fetchListingPages(src.url, pages, {}) : await readListingPages(src.url, pages);
    const times = Object.values(listing).map((r) => (r.startedAt ? new Date(r.startedAt).getTime() : NaN)).filter(isFinite);
    if (!times.length || Math.min(...times) <= from) break;
    if (Object.keys(listing).length < pages * 5) break;
  }
  const existing = new Set((await getLeads()).map((l) => String(l.threadId)));
  const rows = Object.values(listing).filter((r) => r.threadId && r.url && r.startedAt
    && new Date(r.startedAt).getTime() >= from && !existing.has(String(r.threadId))
    && !isSalesThread(r.title) && !isExcludedThread(r, cfg));
  const items = rows.map((r) => ({ threadId: r.threadId, url: r.url, title: r.title, author: r.author, snippet: '',
    postedAt: r.startedAt, startedAt: r.startedAt, lastActivityAt: r.lastActivityAt, postedAtSource: 'listing', replyCount: r.replyCount }));
  await upsertIndex(items, src.key, { days: cfg.indexDays });
  const leads = items.map((it) => enrichThread(it, cfg, { source: src, words: [] }));
  await markSeen(leads.map((l) => l.threadId));
  if (leads.length) {
    await recordLeads(leads);
    for (const l of leads) await updateLead(l.threadId, { tgSentAt: BASELINE });   // never auto-announced
  }
  await log(`${src.label}: loaded ${leads.length} thread(s) from the last ${span} day(s) (${pages} page(s) read)`);
  return { ok: true, loaded: leads.length, scanned: Object.keys(listing).length, pages, days: span, label: src.label };
}

/** "seed <forum>": read that forum's recent replied threads into the answer bank, at a human pace. */
async function seedForum(cfg, raw) {
  const t = String(raw || '').trim().toLowerCase();
  const src = sourcesOf(cfg).find((s) => s.kind === 'forum' && (s.label.toLowerCase() === t || normalizeForumUrl(t) === s.url || s.node === t));
  if (!src) { await telegram.say(cfg.telegramChatId, `❌ No watched forum matches "${raw}". Send "watching" for the list.`); return; }
  await telegram.say(cfg.telegramChatId, `🌱 Seeding the answer bank from "${src.label}" - reading up to 15 recent threads with replies, at a human pace…`);
  let listing = {};
  try { listing = cfg.readMode === 'feeds' ? await fetchListingPages(src.url, 2) : await readListingPages(src.url, 2); }
  catch (e) { await telegram.say(cfg.telegramChatId, `❌ Could not read the forum: ${e.message}`); return; }
  const rows = Object.values(listing).filter((r) => r.url && (r.replyCount || 0) > 0).slice(0, 15);
  const got = cfg.readMode === 'feeds' ? await fetchThreads(rows, { max: 15, delayMs: 2000 })
    : await readThreadsInTabs(rows, { max: 10, gapMs: Math.max(2, Number(cfg.threadReadGapSeconds) || 8) * 1000 });
  if (got.__blocked) { await wall(got.__blocked); delete got.__blocked; }
  let added = 0;
  for (const r of rows) {
    const th = got[r.threadId];
    if (!th?.replies?.length) continue;
    const a = await addToBank({ threadId: r.threadId, title: r.title, url: r.url, forum: th.forum || src.label, body: th.body, replies: th.replies });
    if (a.added) added++;
  }
  await upsertIndex(rows.map((r) => ({ threadId: r.threadId, url: r.url, title: r.title, author: r.author, snippet: '',
    postedAt: r.startedAt, lastActivityAt: r.lastActivityAt, startedAt: r.startedAt })), src.key, { days: cfg.indexDays });
  const b = await bankStats();
  await telegram.say(cfg.telegramChatId, `🌱 Done: ${added} thread(s) added. The bank now holds ${b.threads} threads / ${b.replies} replies.`);
}

/** The matcher again, this time with the post it has now read. Keeps the better of the two readings. */
export function rematch(m, cfg) {
  if (!String(m.body || '').trim()) return m;
  const again = matchLead({ ...m, snippet: `${m.snippet || ''}\n${m.body}`.slice(0, 2500) }, cfg);
  if (!again) return m;
  if (m.category && (m.score || 0) >= (again.score || 0)) return m;
  return { ...m, score: again.score, category: again.category, categoryLabel: again.categoryLabel,
           allCategories: again.allCategories, matched: again.matched, budget: again.budget, budgetAmount: again.budgetAmount };
}

const hafMin = (cfg) => Math.max(0, Number(cfg.hafMinThreads ?? 20) || 0);
const newestFirst = (a, b) => new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();

/** The recent ones, plus the newest others until there are at least hafMinThreads. */
export function newestAtLeast(recent, items, cfg) {
  const want = hafMin(cfg);
  if (recent.length >= want) return recent;
  const have = new Set(recent.map((i) => String(i.threadId)));
  const more = items.filter((i) => !have.has(String(i.threadId))).sort(newestFirst).slice(0, want - recent.length);
  return [...recent, ...more];
}

/**
 * The dashboard keeps at least the newest hafMinThreads HAF threads. A fresh
 * install (or a wiped list) starts with only the last 48h, which on a slow day
 * is three or four threads. The missing ones are recorded as History - no
 * Telegram card - and auto mode judges them like any other thread. Page 2 of
 * the forum is read only when page 1 is not enough, and at most twice a day.
 */
export async function topUpHaf(items, listing, cfg) {
  const want = hafMin(cfg);
  if (!want) return { added: 0 };
  const leads = await getLeads();
  const haf = leads.filter((l) => l.kind !== 'thread' && String(l.threadId) !== 'sample');
  if (haf.length >= want) return { added: 0 };
  const known = new Set(leads.map((l) => String(l.threadId)));
  let pool = items.filter((i) => !known.has(String(i.threadId)));
  if (haf.length + pool.length < want && cfg.readMode !== 'feeds') {
    const { hafPage2At = 0 } = await chrome.storage.local.get('hafPage2At');
    if (Date.now() - hafPage2At > 12 * 3600000 && !(await walled())) {
      await chrome.storage.local.set({ hafPage2At: Date.now() });
      const url = `${forumUrlFromFeed(cfg.feedUrl).replace(/\/?$/, '/')}page-2`;
      try {
        const page = await readListingTab(url);
        const seenIds = new Set(pool.map((i) => String(i.threadId)));
        for (const r of page.rows.filter((r) => !r.sticky)) {
          if (known.has(String(r.threadId)) || seenIds.has(String(r.threadId))) continue;
          pool.push({ threadId: r.threadId, url: r.url, title: r.title, author: r.author, snippet: '',
            postedAt: r.startedAt || r.lastActivityAt || new Date().toISOString(), lastActivityAt: r.lastActivityAt,
            postedAtSource: r.startedAt ? 'listing' : 'feed', replyCount: r.replyCount });
          listing = { ...(listing || {}), [r.threadId]: { replyCount: r.replyCount, startedAt: r.startedAt, lastActivityAt: r.lastActivityAt, sticky: r.sticky } };
        }
      } catch (e) { if (/blocked/i.test(e.message)) await wall(e.message); throw e; }
    }
  }
  const pick = pool.sort(newestFirst).slice(0, want - haf.length)
    .map((raw) => withListing(raw, (listing || {})[raw.threadId]))
    .filter((item) => !isExcludedThread(item, cfg))
    .map((item) => enrich(matchLead(item, cfg) || { ...item, score: 0, category: '', categoryLabel: '', matched: [], budget: '', budgetAmount: 0 }, cfg, 'BACKFILL'));
  if (!pick.length) return { added: 0 };
  await markSeen(pick.map((i) => i.threadId));
  await recordLeads(pick);
  await log(`HAF: ${pick.length} more recent thread(s) recorded so the dashboard shows at least ${want}`);
  return { added: pick.length };
}

// 1.34.0 (owner 22 Dec): the 1.26 'first to reply' alert with its public-post button is removed.
// Nothing public is ever written to a BHW thread any more.
export const __firstFiveForTest = async () => ({ sent: 0, removed: true });   // tests only
export async function hafQuickTick({ force = false, wait = true } = {}) {
  const cfg = await getConfig();
  if (!cfg.enabled || cfg.readMode === 'feeds' || (cfg.hafQuick === false && !force)) return { skipped: 'off' };
  if (cfg.sleepEnabled && night.inWindow(cfg, cfg.sleepStart, cfg.sleepEnd)) return { skipped: 'asleep' };
  if (await hafBusy()) return { skipped: 'haf' };
  if (await walled()) return { skipped: 'wall' };
  const { lastPollAt = 0, hafSlowUntil = 0 } = await chrome.storage.local.get(['lastPollAt', 'hafSlowUntil']);
  // 1.26.2: one IP, read like a person - every ~90-110 s by day, every ~5 min at night (quietStart-quietEnd) and for an
  // hour after BHW showed a wall. Never an even interval.
  const quiet = !!(cfg.quietStart && cfg.quietEnd && night.inWindow(cfg, cfg.quietStart, cfg.quietEnd));
  const slow = quiet || Date.now() < hafSlowUntil;
  // 1.32.5: every 6 min by day, 10 min at night / after a check (was 3 / 8).
  const every = (slow ? Math.max(600, Number(cfg.hafSlowSeconds) || 600) : Math.max(360, Number(cfg.hafQuickSeconds) || 360)) * 1000;
  if (!force && Date.now() - lastPollAt < every - 5000) return { skipped: 'not due', slow };
  if (!force && await pagesLeftThisHour() < 2) return { skipped: 'hour limit' };
  if (!force && wait) await new Promise((r) => setTimeout(r, Math.random() * 20000));
  const r = await pollFeed().catch((e) => ({ error: e.message }));
  if (r && r.new) await announceNew(await getConfig()).catch(() => {});
  mobileSoon();
  return r;
}

// One HAF read at a time (1.26): the quick read and the full check can land in the same minute, and two reads of
// the same page at once would each think a thread was new.
let feedRunning = 0;
export async function pollFeed() {
  if (feedRunning && Date.now() - feedRunning < 3 * 60000) return { skipped: 'already reading' };
  feedRunning = Date.now();
  try { return await pollFeedOnce(); } finally { feedRunning = 0; }
}
async function pollFeedOnce() {
  const cfg = await getConfig();
  if (!cfg.enabled) return { skipped: 'disabled' };
  await chrome.storage.local.set({ lastPollAt: Date.now() });

  // Tabs mode: the forum page itself, in a background tab, gives the rows AND
  // the reply counts and start dates in one go. Feeds mode: RSS, then the
  // listing page, as before.
  let items, preListing = null;
  if (cfg.readMode === 'feeds') items = (await fetchFeed(cfg.feedUrl)).map((i) => ({ ...i, forumNode: i.forumNode || HAF_NODE, boardFrom: 'HAF list' }));   // 1.34.0: listed on HAF; the PM check re-reads the page
  else {
    const until = await walled();
    if (until) return { skipped: 'backoff', until };
    let page;
    try { page = await readListingTab(forumUrlFromFeed(cfg.feedUrl)); }
    catch (e) { if (/blocked/i.test(e.message)) await wall(e.message); throw e; }
    await clearWallNotice(cfg);   // this read just succeeded - say so if a wall was announced
    if (!page.loggedIn) await logOnce('bhwLogin', 'BlackHatWorld shows you as logged OUT in this Chrome profile - open blackhatworld.com and sign in, or threads cannot be read or posted', 'error');
    else await clearLogOnce('bhwLogin');
    items = page.rows.filter((r) => !r.sticky).map((r) => ({
      threadId: r.threadId, url: r.url, title: r.title, author: r.author, snippet: '',
      postedAt: r.startedAt || r.lastActivityAt || new Date().toISOString(), lastActivityAt: r.lastActivityAt,
      postedAtSource: r.startedAt ? 'listing' : 'feed', replyCount: r.replyCount,
      forumNode: HAF_NODE, boardFrom: 'HAF list'   // 1.34.0: listed on the HAF board page itself; the PM check still re-reads the thread page
    }));
    preListing = Object.fromEntries(page.rows.map((r) => [r.threadId, { replyCount: r.replyCount, startedAt: r.startedAt, lastActivityAt: r.lastActivityAt, sticky: r.sticky }]));
  }
  const seen = await getSeen();
  const fresh = items.filter((i) => !seen[i.threadId]);

  // First run: nothing goes to Telegram, but the last backfillHours of threads
  // are recorded in the Sheet so the database starts with history, not empty.
  if (await isFirstRun()) {
    const cutoff = Date.now() - (cfg.backfillHours || 0) * 3600000;
    const recent = newestAtLeast(items.filter((i) => new Date(i.postedAt).getTime() >= cutoff), items, cfg);
    const listing = preListing || (recent.length ? await fetchListing(forumUrlFromFeed(cfg.feedUrl)) : {});
    const backfill = recent
      .map((raw) => withListing(raw, listing[raw.threadId]))
      .filter((item) => !isExcludedThread(item, cfg))
      .map((item) => {
        const m = matchLead(item, cfg) || { ...item, score: 0, category: '', categoryLabel: '', matched: [], budget: '', budgetAmount: 0 };
        return enrich(m, cfg, 'BACKFILL');
      });
    await markSeen(items.map((i) => i.threadId));
    if (backfill.length) {
      await recordLeads(backfill);
      try { await pushLeads(cfg, backfill, { backfill: true }); }
      catch (e) { await log(`backfill push failed: ${e.message}`, 'error'); }
    }
    await log(`first run: ${items.length} threads seen, ${backfill.length} recorded (the last ${cfg.backfillHours}h, and never fewer than the newest ${hafMin(cfg)})`);
    return { seeded: items.length, backfilled: backfill.length };
  }
  await topUpHaf(items, preListing, cfg).catch((e) => log(`HAF top-up: ${e.message}`, 'error'));
  // Reply counts move fast on a job board — refresh them for everything we
  // already know about on every poll, not just for new threads.
  const listing = preListing || await fetchListing(forumUrlFromFeed(cfg.feedUrl));
  await updateReplyCounts(Object.fromEntries(
    Object.entries(listing).map(([id, v]) => [id, v.replyCount]).filter(([, c]) => c != null)));

  if (!fresh.length) return { new: 0, matched: 0 };

  // Every new thread goes through. matchLead only decides category/score;
  // an unmatched thread still gets sent with score 0 and a generic draft. A
  // mod/rules/sticky thread never gets this far - see isExcludedThread - so
  // it never becomes a lead, never buzzes your phone, and never sits on the
  // dashboard looking like something you missed.
  const matched = fresh
    .map((raw) => withListing(raw, listing[raw.threadId]))
    .filter((item) => !isExcludedThread(item, cfg))
    .map((item) => matchLead(item, cfg) || { ...item, score: 0, category: '', categoryLabel: '', matched: [], budget: '', budgetAmount: 0 })
    .filter((m) => m.score >= cfg.notifyScore);

  // Read each thread before drafting, so the reply answers the post rather than
  // the title, and knows what the competition has already promised.
  // Match again once the post has been read. The listing page gives a title
  // and nothing else, so the first pass judged "Looking for Quality Links With
  // Traffic Proof" on seven words; the post itself says what the job is.
  const full = (await withThreads(matched, cfg)).map((m) => rematch(m, cfg));

  // One batched request for the whole poll, so the instructions are paid for
  // once rather than once per lead. Falls back to the built-in rules.
  const { specifics: ai, note: aiNote } = await specificsFor(full, cfg);
  // Claude failing never blocks a thread from reaching you (below, every lead
  // still gets a generic draft) - which is exactly why it used to go unnoticed
  // for days: nothing looked broken on the phone. Say so the first time it
  // happens in a poll, not only when someone reads a card closely enough to
  // notice the drafts have gone generic.
  if (cfg.aiSpecifics && full.length) {
    await watch(cfg, 'claudeDrafts', !!aiNote,
      `Claude isn't writing drafts right now (${aiNote}) - threads are still being found, just with generic drafts until this clears.`,
      'Claude is writing drafts normally again.');
  }
  const leads = full.map((m) => {
    const got = ai[m.threadId];
    // Claude was asked for this batch and this lead did not get an answer -
    // budget, a bad key, a network error. The built-in rules still write a
    // real draft so nothing is ever blank, but it is generic, and nothing
    // about the message itself says so - the card has to, which means this
    // has to reach enrich() BEFORE it builds the card, not be patched on after.
    const note = !got && cfg.aiSpecifics ? (aiNote || 'Claude did not write this one') : '';
    const lead = enrich(m, cfg, 'SENT', got, note);
    if (got) lead.aiFrom = sourceOf(m);
    return lead;
  });
  await markSeen(fresh.map((i) => i.threadId));

  if (!leads.length) return { new: fresh.length, matched: 0 };

  await recordLeads(leads);

  // Night mode: arm the countdown BEFORE Telegram, so the card that reaches
  // your phone already says when it will post and carries the Hold button.
  if (false && night.isNight(cfg)) {                 // night mode is retired: nothing public is armed, ever
    const armed = [];
    for (const l of leads) {
      const why = night.blockedReason(l, cfg);
      if (why) { l.autoBlocked = why; continue; }
      l.autoPostAt = night.postAt(cfg);
      armed.push(l);
    }
    if (armed.length) {
      for (const l of armed) await updateLead(l.threadId, { autoPostAt: l.autoPostAt, autoBlocked: '' });
      await log(`night mode: ${armed.length} reply/replies posting in ${cfg.nightVetoMinutes} min unless held`);
    }
    const held = leads.filter((l) => l.autoBlocked);
    for (const l of held) await updateLead(l.threadId, { autoBlocked: l.autoBlocked });
  }
  if (cfg.autoMode) {
    // Auto mode: the PRIVATE MESSAGE sends itself 1-3 minutes after a new HAF
    // thread is found, if Claude's screen passed - see src/auto.js. Nothing
    // public is armed here, ever. Independent of night mode: different message.
    const armed = [];
    for (const l of leads) {
      const why = auto.blockedReason(l, cfg);
      if (why) { l.autoSendBlocked = why; continue; }
      l.autoSendAt = auto.postAt(cfg);
      armed.push(l);
    }
    if (armed.length) {
      for (const l of armed) await updateLead(l.threadId, { autoSendAt: l.autoSendAt, autoSendBlocked: '' });
      await log(`auto mode: ${armed.length} PM(s) sending in 1-3 min unless held`);
    }
    const held = leads.filter((l) => l.autoSendBlocked);
    for (const l of held) await updateLead(l.threadId, { autoSendBlocked: l.autoSendBlocked });
    if (held.length) await log(`auto mode: ${held.length} thread(s) left for you - ${held.slice(0, 3).map((l) => l.autoSendBlocked).join('; ')}`);
  }

  // Announcing is runCheck's job now - it has to happen on the quiet polls too,
  // and doing it here as well would just read the table twice.

  if (cfg.webhookUrl) {
    try {
      const r = await pushLeads(cfg, leads);
      await log(`${fresh.length} new → ${r.sent ?? leads.length} sent, ${r.expired ?? 0} expired, ${r.held ?? 0} held`);
    } catch (e) {
      await log(`Sheet push failed, leads kept locally: ${e.message}`, 'error');
    }
  } else {
    await log(`${fresh.length} new thread(s), ${leads.length} drafted`);
  }

  const hot = leads.filter((l) => l.score >= cfg.stageScore).sort((a, b) => b.score - a.score);

  // One banner and one sound per check, not one per thread: five at once is a
  // single alert. A hot lead gets the louder sound and says so, so it is
  // distinguishable without looking at the screen.
  await playSound(cfg, hot.length ? cfg.soundHot : cfg.sound);

  const best = hot[0] || [...leads].sort((a, b) => (b.score || 0) - (a.score || 0))[0];
  const what = leads.length === 1 ? '1 new HAF thread' : `${leads.length} new HAF threads`;
  await notify(hot.length ? `🔥 ${what} · ${hot[0].score} pts` : what,
               best.title, { hot: hot.length > 0 });

  return { new: fresh.length, matched: leads.length, staged: hot.length };
}

/**
 * Walk the forum listing pages and record every thread in the window into the
 * database. Reaches threads the RSS feed has long dropped. Listing rows carry
 * no post body, so these are matched on the title alone and marked
 * bodyless — the score is a floor, not a verdict. Nothing is sent to Telegram.
 */
/**
 * Read back far enough to cover whole days, rather than a page count nobody
 * can translate into time. A busy day is 40 threads and a quiet one is 10, so
 * guessing "10 pages" gives an average computed over a day and a half - which
 * is the number that cannot mean anything.
 *
 * Pages are walked in widening steps until the oldest thread seen is older
 * than the window, or the forum runs out.
 */
export async function fillDays(days = 7) {
  const cfg = await getConfig();
  const from = Date.now() - days * 86400000;
  const url = forumUrlFromFeed(cfg.feedUrl);

  let pages = 0, oldest = Date.now(), listing = {};
  for (const step of [8, 8, 12, 12, 20, 20]) {
    pages += step;
    listing = await fetchListingPages(url, pages, {
      onPage: (page, found, total) => log(`  page ${page}: ${found} thread(s), ${total} so far`)
    });
    const times = Object.values(listing)
      .map((r) => (r.startedAt ? new Date(r.startedAt).getTime() : NaN)).filter(isFinite);
    if (!times.length) break;
    oldest = Math.min(...times);
    if (oldest <= from) break;                     // the window is covered
    if (Object.keys(listing).length < pages * 5) break;   // the forum ran out
  }

  const r = await deepBackfill({ pages, sinceDays: days });
  const covered = Math.max(1, Math.round((Date.now() - Math.max(oldest, from)) / 86400000));
  await log(`filled ${covered} day(s) from ${pages} page(s): ${r.backfilled} thread(s) recorded`);
  return { ...r, pages, days: covered, reachedBack: new Date(oldest).toISOString() };
}

export async function deepBackfill({ pages = 5, sinceDays = 0, fromDate = '', toDate = '' } = {}) {
  const cfg = await getConfig();
  const from = fromDate ? new Date(fromDate).getTime()
             : sinceDays ? Date.now() - sinceDays * 86400000 : -Infinity;
  const to = toDate ? new Date(toDate).getTime() + 86400000 : Infinity;   // inclusive day

  await log(`deep backfill: reading up to ${pages} listing page(s)…`);
  const listing = await fetchListingPages(forumUrlFromFeed(cfg.feedUrl), pages, {
    onPage: (page, found, total) => log(`  page ${page}: ${found} thread(s), ${total} so far`)
  });

  const seen = await getSeen();
  const rows = Object.values(listing).filter((r) => {
    if (!r.threadId || !r.url || seen[r.threadId]) return false;
    const t = r.startedAt ? new Date(r.startedAt).getTime() : NaN;
    return isFinite(t) ? t >= from && t <= to : from === -Infinity;
  }).filter((r) => !isExcludedThread(r, cfg));

  const leads = rows.map((r) => {
    const item = {
      threadId: r.threadId, url: r.url, title: r.title, author: r.author,
      // Never invent a start time. Stamping "now" on a thread whose date could
      // not be read put it on today at the current minute, which is how a
      // quiet forum came to look like 27 threads a day with a spike at 11pm.
      snippet: '', postedAt: r.startedAt || null,
      lastActivityAt: r.lastActivityAt, postedAtSource: r.startedAt ? 'listing' : 'unknown',
      replyCount: r.replyCount
    };
    const m = matchLead(item, cfg) || { ...item, score: 0, category: '', categoryLabel: '', matched: [], budget: '', budgetAmount: 0 };
    return { ...enrich(m, cfg, 'BACKFILL'), bodyless: true };
  });

  await markSeen(rows.map((r) => r.threadId));
  if (leads.length) {
    await recordLeads(leads);
    try { await pushLeads(cfg, leads, { backfill: true }); }
    catch (e) { await log(`deep backfill push failed, kept locally: ${e.message}`, 'error'); }
  }
  await log(`deep backfill: ${leads.length} thread(s) recorded of ${Object.keys(listing).length} seen`);
  return { ok: true, scanned: Object.keys(listing).length, backfilled: leads.length };
}

// ---------------------------------------------------------------- staging

// 1.34.0: stageLeads (typing a reply into a thread tab in the background) is removed.

export async function expireStaged() {
  const cfg = await getConfig();
  const staged = await getStaged();
  const cutoff = Date.now() - cfg.stageTtlMinutes * 60000;
  for (const [threadId, e] of Object.entries(staged)) {
    // A tab you opened with "Open filled" is yours until you close it. The
    // expiry is for tabs the watcher armed by itself in the background, which
    // is where stale tabs actually pile up.
    if (e.by === 'you') continue;
    if (e.at < cutoff) {
      chrome.tabs.remove(e.tabId).catch(() => {});
      await setStaged(threadId, null);
      await updateLead(threadId, { staged: false });
    }
  }
}

/**
 * Your taps on the Telegram buttons, acted on here.
 *
 * Tap "Send this PM" on your phone and Chrome opens the compose page, types it
 * in and sends it. Tap "Post this reply" and it posts. The message on your
 * phone is then edited to say what happened, buttons gone, so the same lead
 * cannot be fired twice from the same card.
 *
 * Two things this refuses to do:
 *
 *  - Act on a tap from anywhere but your own chat. The bot token is a bearer
 *    token; anyone who got hold of it could otherwise make your signed-in
 *    browser post to the forum under your name. A tap whose chat does not
 *    match the configured chat id is dropped and logged.
 *  - Skip the daily caps and spacing. An approval is permission, not an
 *    override: if you are at your own limit it says so on the message and
 *    posts nothing.
 *
 * Never throws: a poll must not die on a bad tap.
 */
/**
 * When the tap check last ran, and what it found.
 *
 * The single most useful fact when nothing is happening. If this is minutes or
 * hours old, the extension is not running at all - Chrome closed, the machine
 * asleep, the worker dead - and no amount of checking tokens will help. If it
 * is seconds old and still nothing arrives, the problem is at Telegram's end
 * or in the chat id. Those need different fixes, and this is what tells them
 * apart.
 */
const BEAT_KEY = 'tapsHeartbeat';
const beat = (r) => chrome.storage.local.set({ [BEAT_KEY]: { at: Date.now(), ...r } });
export const tapsHeartbeat = async () => (await chrome.storage.local.get(BEAT_KEY))[BEAT_KEY] || null;

/** What each button tap is actually doing, for the card's "in progress" state. */
const TAP_VERBS = {
  p: 'Posting', d: 'Sending the PM', f: 'Sending the PM',
  s: 'Skipping', h: 'Holding', e: 'Opening the editor', m: 'Opening the editor', o: 'Sending the material'
};

const CONFLICT_KEY = 'tgConflictAt';
const CONFLICT_MS = 5 * 60000;

/**
 * Telegram says someone else is reading this bot. That is a second copy of
 * this extension - or something else holding the token - and it will act on
 * your commands by ITS rules. Said loudly, and auto mode stops until it is gone.
 */
async function secondCopyAlarm(cfg) {
  const { [CONFLICT_KEY]: last = 0, conflictToldAt = 0 } = await chrome.storage.local.get([CONFLICT_KEY, 'conflictToldAt']);
  await chrome.storage.local.set({ [CONFLICT_KEY]: Date.now() });
  if (Date.now() - conflictToldAt < 3600000) return;
  await chrome.storage.local.set({ conflictToldAt: Date.now() });
  await log('ANOTHER PROGRAM IS READING THIS BOT. A second copy of HAF Watcher is running somewhere with the same token. '
    + 'Auto mode on this copy is paused until it stops.', 'error');
  if (cfg.telegramChatId) {
    await telegram.say(cfg.telegramChatId,
      '🚨 Another copy of HAF Watcher is reading this bot.\n\n'
      + 'It is on another machine (or another Chrome), it receives your commands too, and it acts on them by its own rules - '
      + 'an old copy posts PUBLIC replies in auto mode.\n\n'
      + 'Do this now:\n1. On that machine: chrome://extensions → remove HAF Watcher, or close Chrome.\n'
      + '2. If you cannot reach it: change your BHW password and log out other sessions.\n'
      + '3. Then @BotFather → /revoke → save the new token on this copy only.\n\n'
      + 'Auto mode on this copy is paused until the conflict stops.').catch(() => {});
  }
}

/** Minutes since Telegram last reported a second reader, or 0 when it is quiet. */
async function conflictMinutes() {
  const { [CONFLICT_KEY]: at = 0 } = await chrome.storage.local.get(CONFLICT_KEY);
  return at && Date.now() - at < CONFLICT_MS ? Math.max(1, Math.round((Date.now() - at) / 60000)) : 0;
}

export async function pollTaps() {
  const cfg = await getConfig();

  // Watch the FEED poll too, piggybacking on this alarm because it is the one
  // that has already proven itself to actually keep running every ~30s - the
  // feed poll itself cannot report on its own absence. A wall already says
  // why nothing NEW is being found; this catches the other way HAF goes
  // quiet, which a wall says nothing about: the poll not running at all
  // (Chrome asleep, closed, the VPS session logged off - see docs/ALWAYS_ON.md).
  if (cfg.enabled) {
    const { lastPollAt = 0 } = await chrome.storage.local.get('lastPollAt');
    const expectMs = Math.max(60000, (Number(cfg.pollMinutes) || 10) * 60000);
    await watch(cfg, 'feedStale', lastPollAt > 0 && Date.now() - lastPollAt > expectMs * 4,
      `HAF hasn't completed a check in over ${Math.round((Date.now() - lastPollAt) / 60000)} minutes `
      + `(it should run every ${cfg.pollMinutes || 10}). Chrome may be asleep, closed, or the VPS session logged off.`,
      'HAF is checking BlackHatWorld again.');
  }

  // The three ways this can be dead on arrival - all of which used to return
  // in silence. A fresh install on a new machine has an empty vault, so the
  // buttons on your phone go to a Chrome that is not listening: Telegram shows
  // no error (it delivered the tap and is waiting for an answer that never
  // comes) and Chrome does nothing. Now the log says which piece is missing.
  const missing = !cfg.telegramApprovals
    ? 'Telegram approvals are switched off in Settings, so your button taps are not being collected.'
    : !(await telegram.hasToken())
      ? 'No Telegram bot token is saved on this install, so your button taps cannot be collected. '
        + 'Settings → paste the token, or Restore from a file.'
      : !cfg.telegramChatId
        ? 'No Telegram chat id is saved on this install, so your button taps are being ignored. '
          + 'Settings → Find it for me, or Restore from a file.'
        : '';
  if (missing) {
    await beat({ ok: false, note: missing });
    await logOnce('tapsOff', `Telegram buttons will not work: ${missing}`, 'error');
    return { skipped: 'off', reason: missing };
  }
  await clearLogOnce('tapsOff');

  let events;
  try { events = await telegram.pendingTaps(); }
  catch (e) {
    await beat({ ok: false, note: e.message });
    await log(`Telegram taps could not be read: ${e.message}`, 'error');
    // A single conflict can be a request of ours still settling. Two within
    // five minutes, with ours queued one at a time, is another program.
    if (/conflict|other getUpdates/i.test(e.message)) {
      const { tgConflictFirst = 0 } = await chrome.storage.local.get('tgConflictFirst');
      if (tgConflictFirst && Date.now() - tgConflictFirst < 5 * 60000) await secondCopyAlarm(cfg);
      else await chrome.storage.local.set({ tgConflictFirst: Date.now() });
    }
    return { error: e.message };
  }
  await beat({ ok: true, note: events.length ? `${events.length} waiting` : 'nothing waiting' });
  if (!events.length) return { taps: 0 };

  let done = 0;
  // Lead-posting taps (post the reply, send the PM) are claimed and marked
  // "working" as soon as they are found, below, but the actual slow work is
  // deferred to here and run one at a time afterward - see the comment where
  // they are queued.
  const queued = [];
  for (const ev of events) {
    if (ev.chatId && String(ev.chatId) !== String(cfg.telegramChatId)) {
      await log(`ignored a Telegram ${ev.kind} from chat ${ev.chatId}, which is not yours`, 'error');
      if (ev.kind === 'tap') await telegram.ackTap(ev.id, 'Not your chat.');
      continue;
    }
    if (ev.kind === 'reply' && await takeCool(ev.body, cfg)) { done++; continue; }   // 1.33.2
    if (ev.kind === 'reply' && /^\/?auto\s+on\b/i.test(String(ev.body || '').trim()) && await cooling()) {
      await chrome.storage.local.remove(COOL_KEY);                  // "auto on" ends the hold, then switches auto mode on below
      await log('hold ended by "auto on"');
      await telegram.say(cfg.telegramChatId, '✅ Hold ended - reading at the normal slow pace again.').catch(() => {});
    }
    {
      const cu = await cooling();
      if (cu) {
        if (ev.kind === 'tap') { await telegram.ackTap(ev.id, 'On hold - send auto on first. Nothing touches BHW.').catch(() => {}); continue; }
        if (ev.kind === 'reply' && !/^\/?(status|help|guide|start)\b/i.test(String(ev.body || '').trim())) {
          await telegram.say(cfg.telegramChatId, `🧊 Everything is on hold until <b>${coolWhen(cu, cfg)}</b> - no BHW reading or sending. Send <b>auto on</b> to start again.`).catch(() => {});
          done++; continue;
        }
      }
    }

    // Reply Radar's own two buttons and its "radar ..." words: answered here, never reaching the lead code below.
    if (ev.kind === 'tap' && (ev.action === 'kc' || ev.action === 'ks')) {   // 1.32: keyword categories
      if (ev.action === 'kc') {
        const c = kwl.clusterOf(ev.threadId);
        if (c) await telegram.sendCard(cfg.telegramChatId, kwl.clusterText(c), kwl.clusterKeyboard(c));
        else await telegram.sendCard(cfg.telegramChatId, kwl.categoriesText(), kwl.categoriesKeyboard());
        await telegram.ackTap(ev.id, c ? c.label : 'Categories');
      } else {
        const w = kwl.wordOf(ev.threadId);
        await telegram.ackTap(ev.id, w ? `Searching "${w}"…` : 'That button is from an old list - send "keywords" again.');
        if (w) await kwRun(w, cfg).catch((e) => log(`keyword search: ${e.message}`, 'error'));
      }
      done++;
      continue;
    }
    if (ev.kind === 'tap' && ev.action === 'px') {   // 1.36.0 niche ping ✗
      await telegram.ackTap(ev.id, await pingTap(ev).catch((e) => `Could not do that: ${e.message}`));
      done++;
      continue;
    }
    if (ev.kind === 'tap' && ev.action === 'bd') {   // 1.37.0 boards
      await telegram.ackTap(ev.id, await boardTap(ev, cfg).catch((e) => `Could not do that: ${e.message}`));
      done++;
      continue;
    }
    if (ev.kind === 'tap' && ev.action === 'db') {   // 1.33.0 new-threads database buttons
      await telegram.ackTap(ev.id, await dbTap(ev, cfg).catch((e) => `Could not do that: ${e.message}`));
      done++;
      continue;
    }
    if (ev.kind === 'tap' && (ev.action === 'kw' || ev.action === 'nw')) {   // 1.30 keyword search / 1.31 new-thread topic buttons
      await telegram.ackTap(ev.id, await kwTap(ev, cfg).catch((e) => `Could not do that: ${e.message}`));
      done++;
      continue;
    }
    if (ev.kind === 'tap' && (ev.action === 'rr' || ev.action === 'rx')) {
      await telegram.ackTap(ev.id, await radarTap(ev, cfg).catch((e) => `Could not do that: ${e.message}`));
      done++;
      continue;
    }
    if (ev.kind === 'reply' && await boardsCommand(ev.body, cfg).catch(async (e) => { await telegram.say(cfg.telegramChatId, `📋 Boards did not work: ${e.message}`).catch(() => {}); return true; })) { done++; continue; }   // 1.37.0
    if (ev.kind === 'reply' && await pingCommand(ev.body, cfg).catch(async (e) => { await telegram.say(cfg.telegramChatId, `📡 Ping did not work: ${e.message}`).catch(() => {}); return true; })) { done++; continue; }   // 1.36.1
    if (ev.kind === 'reply' && await radarCommand(ev.body, cfg).catch(() => false)) { done++; continue; }
    if (ev.kind === 'reply' && await pulseCommand(ev.body, cfg).catch(() => false)) { done++; continue; }

    // Typed commands, answered before anything treats the message as a rewrite.
    if (ev.kind === 'reply' && /^\/?status\b/i.test(String(ev.body || '').trim())) {
      await telegram.say(cfg.telegramChatId, await statusReport(cfg), { html: true });
      done++;
      continue;
    }

    // "Show me what I haven't finished" - a manual audit, not another
    // automatic feed. Deliberately does not use announce.js's rules: those
    // exist to stop AUTOMATIC notifications repeating or reaching back
    // through history, which is the opposite of what asking for this on
    // purpose wants. It matches the dashboard's own "still struck-through or
    // not" test exactly, so what you see here is what you would see there -
    // including a History-labelled lead, since those are exactly the ones a
    // "did something get missed" audit exists to catch.
    //
    // Bare "pending" defaults to the last 24 hours - old leads from days ago
    // kept surfacing otherwise, which is the opposite of "what did I just
    // miss". "pending 6" or "pending 48" narrows or widens that window, and
    // "pending 0" is the explicit way back to the whole table, unfiltered.
    {
      const pm = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?(?:pending|todo|missed)\b\s*(\d+)?/i);
      if (pm) {
        await sendPending(cfg, pm[1] ? Number(pm[1]) : 24);
        done++;
        continue;
      }
    }

    // "catch up" / "catch up 3" - from your phone, no dashboard needed: walk
    // BHW's own listing pages for the last N days (2 default) for anything
    // never recorded, then resurface it the same way "pending" does. For
    // recovering from a stretch where reading was blocked or Chrome was not
    // running - see the "watch" alerts above (bhwWall / feedStale).
    {
      const cum = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?catch[\s-]?up\b\s*(\d+)?/i);
      if (cum) {
        const days = cum[1] ? Math.max(1, Number(cum[1])) : 2;
        const until = await walled();
        if (until) {
          await telegram.say(cfg.telegramChatId, `BlackHatWorld is currently blocking reads - it retries automatically, next by `
            + `${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Send "catch up ${days}" again after that.`);
        } else {
          await telegram.say(cfg.telegramChatId, `🔎 Reading the last ${days} day(s) of Hire a Freelancer for anything missed - this can take a minute…`);
          const r = await fillDays(days).catch((e) => ({ error: e.message }));
          if (r.error) await telegram.say(cfg.telegramChatId, `❌ Could not catch up: ${r.error}`);
          else {
            await telegram.say(cfg.telegramChatId, `✓ Read back ${r.days} day(s) over ${r.pages} page(s), ${r.backfilled} thread(s) recorded. Sending anything not yet actioned…`);
            await sendPending(cfg, days * 24);
          }
        }
        done++;
        continue;
      }
    }

    // "today" - the recap, with links, of what actually went out.
    if (ev.kind === 'reply' && /^\/?today\b/i.test(String(ev.body || '').trim())) {
      await sendToday(cfg);
      done++;
      continue;
    }

    // "digest" or "digest 14" - found/posted/PM'd per day, last N days (7 default).
    {
      const dm = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?digest\b\s*(\d+)?/i);
      if (dm) {
        await sendDigest(cfg, dm[1] ? Number(dm[1]) : 7);
        done++;
        continue;
      }
    }

    // "auto" / "auto on" / "auto off" - toggle unattended posting of public
    // replies. Same rule everywhere else in the extension: a PM is never
    // sent without a tap, whatever this is set to.
    {
      const atm = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?(?:auto[\s-]*(?:mode)?\s*test|test\s+auto(?:[\s-]*mode)?|retry)(?:\s+(\S+))?[.!]?\s*$/i);
      if (atm) {
        await autoTest(cfg, atm[1] || '').catch(async (e) => { await telegram.say(cfg.telegramChatId, `❌ Auto test stopped: ${e.message}. Nothing was sent.`); });
        done++;
        continue;
      }
      const am = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?(?:turn\s+|switch\s+)?auto[\s-]*(?:mode|pilot)?\s*(on|off)?[.!]?\s*$/i);
      if (am) {
        if (am[1]) {
          const on = am[1].toLowerCase() === 'on';
          // Night mode is the one other thing that can post without a tap, and what
          // it posts is the PUBLIC reply. Your rule is that nothing public is ever
          // automated, so switching auto mode on switches that off.
          const nightWasOn = on && !!cfg.nightMode;
          await setConfig(on ? { autoMode: true, autoModeSince: new Date().toISOString(), nightMode: false } : { autoMode: false });
          if (nightWasOn) {
            for (const l of (await getLeads()).filter((x) => x.autoPostAt)) await updateLead(l.threadId, { autoPostAt: 0, autoBlocked: 'night mode was switched off' });
            await log('night mode switched off with auto mode on: no public reply is posted automatically');
          }
          if (!on) {
            // Off means off: anything already counting down stops too.
            for (const l of auto.pending(await getLeads()).concat(auto.dueNow(await getLeads()))) {
              await updateLead(l.threadId, { autoSendAt: 0, autoSendBlocked: 'auto mode was switched off' });
            }
          }
          const ai = on ? await aiStatus().catch(() => null) : null;
          const noKey = on && !(ai && ai.configured && ai.enabled !== false);
          let back = null;
          if (on && !noKey) back = await armAutoBacklog(await getConfig(), { rescreen: true, max: 12 }).catch((e) => ({ error: e.message }));
          await telegram.say(cfg.telegramChatId, on
            ? `⚡ Auto mode is ON — for every Hire a Freelancer thread from the last ${cfg.autoBackfillHours || 72} hours and every new one, the private message sends itself `
              + '1-3 min after it is found, if Claude screened it as a real request. Tap ✋ Hold on a card to stop that one. '
              + 'Public replies are never posted automatically.'
              + (nightWasOn ? ' Night mode was on and has been switched off for that reason.' : '')
              + (noKey ? '\n\n⚠️ Claude is not available on this install (no key saved, or switched off), so NOTHING will send until you add the key in Settings. That is the rule working: no Claude screen, no PM.' : '')
              + (back && !back.error ? `\n\n📬 Pending from the last ${cfg.autoBackfillHours || 24}h: ${back.armed} PM(s) counting down now (cards above), ${back.left} left for you${back.more ? ', more on the next tick' : ''}.` : '')
              + (back?.error ? `\n\n⚠️ Could not go through the pending threads: ${back.error}` : '')
            : '⚡ Auto mode is OFF — nothing sends by itself, and any countdown in progress was stopped. Everything waits for your tap.');
        } else {
          await telegram.say(cfg.telegramChatId, await autoReport(cfg), { html: true });
        }
        done++;
        continue;
      }
    }

    // "exclude <thread url or id>" - never treat this thread as a lead again,
    // and clear out any copy already sitting in the table. For a mod/rules
    // thread a sticky check misses, or any other thread you never want to see.
    {
      const em = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?exclude\s+(\S+)/i);
      if (em) {
        const id = threadIdFromUrl(em[1]) || em[1].replace(/\D/g, '');
        if (!id) {
          await telegram.say(cfg.telegramChatId, '❌ Could not find a thread id in that - send a thread URL or its numeric id.');
        } else {
          const ids = new Set((cfg.excludeThreadIds || []).map(String));
          ids.add(String(id));
          const next = await setConfig({ excludeThreadIds: [...ids] });
          const swept = await settleExcludedLeads(next);
          await telegram.say(cfg.telegramChatId,
            `🚫 Thread ${id} will never be recorded as a lead again.`
            + (swept.settled ? ` Cleared ${swept.settled} copy already in the table.` : ''));
        }
        done++;
        continue;
      }
    }

    // "track <thread url> <label>" - add one of YOUR OWN service threads to
    // the bump tracker. "untrack <label>" removes it. "services" lists them
    // all with their bump-eligibility countdown. "bumped <label>" - you
    // posted the suggested update yourself; reset the clock.
    {
      const trm = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?track\s+(\S+)(?:\s+(.+))?/i);
      if (trm) {
        const r = await trackServiceThread(cfg, trm[1], trm[2]);
        await telegram.say(cfg.telegramChatId, r.ok
          ? `🧵 Tracking "${r.label}" — you'll hear about it here once it's due to bump.`
          : `❌ ${r.error}`);
        done++;
        continue;
      }
    }
    {
      const utm = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?untrack\s+(.+)/i);
      if (utm) {
        const r = await untrackServiceThread(cfg, utm[1]);
        await telegram.say(cfg.telegramChatId, r.removed
          ? `🗑️ Stopped tracking "${r.thread.label}".`
          : `❌ No tracked thread matches "${utm[1].trim()}".`);
        done++;
        continue;
      }
    }
    if (ev.kind === 'reply' && /^\/?services\b/i.test(String(ev.body || '').trim())) {
      await sendServicesStatus(cfg);
      done++;
      continue;
    }
    // "traffic" - the live BHW online count right now, and whether this hour
    // is actually busier than average once enough real data exists.
    if (ev.kind === 'reply' && /^\/?traffic\b/i.test(String(ev.body || '').trim())) {
      await sendTrafficStatus(cfg);
      done++;
      continue;
    }
    {
      const bm = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?bumped\s+(.+)/i);
      if (bm) {
        const r = await markBumped(cfg, bm[1]);
        await telegram.say(cfg.telegramChatId, r.marked
          ? `✅ "${r.thread.label}" marked bumped — eligible again in ${services.PROMO_BUMP_HOURS}h.`
          : `❌ No tracked thread matches "${bm[1].trim()}".`);
        done++;
        continue;
      }
    }
    // "idea <label>" - suggested bump wording for a tracked thread, on
    // request, at any time. Unlike the automatic due+peak-hour reminder,
    // this never touches bumpNotifiedAt or the eligibility clock.
    {
      const im = ev.kind === 'reply' && String(ev.body || '').trim().match(/^\/?idea\s+(.+)/i);
      if (im) {
        await sendBumpIdea(cfg, im[1]);
        done++;
        continue;
      }
    }

    // v1.1: hunting commands, then a reply to a card as your own answer, then
    // an open editor, then a bare word as a search.
    if (ev.kind === 'reply') {
      if (await takeHuntCommand(ev, cfg)) { done++; continue; }
      if (ev.replyTo && await takeAnswerReply(ev, cfg)) { done++; continue; }
      if (await takeRewrite(ev, cfg)) { done++; continue; }
      if (await takeAsk(ev, cfg).catch(async (e) => { await telegram.say(cfg.telegramChatId, `🤖 That did not work: ${e.message}`); return true; })) { done++; continue; }
      if (await takeSearch(ev, cfg)) done++;
      continue;
    }

    // The "in progress" placeholder itself. markWorking swaps the real
    // buttons for this one specifically so a second tap during the job lands
    // somewhere harmless instead of on a button that no longer means what it
    // says.
    if (ev.action === 'noop') {
      await telegram.ackTap(ev.id, 'Still working on it - this will update when it is done.');
      continue;
    }

    // The self-test button belongs to no lead. Answer it here, before anything
    // tries to look one up.
    if (ev.action === 't') {
      await telegram.ackTap(ev.id, 'Got it.');
      await chrome.storage.local.set({ tgSelfTestAt: Date.now() });
      await telegram.settleTap(ev, '✅ Your taps reach Chrome. Everything is connected - '
        + 'Post DM Now and Edit DM will both work.');
      await log('Telegram self-test passed: a tap reached Chrome');
      done++;
      continue;
    }

    const all = await getLeads();
    const lead = all.find((l) => String(l.threadId) === String(ev.threadId));
    if (!lead) {
      // An empty table means a different install answered this tap than the
      // one that sent it - moving Chrome to another machine does exactly this,
      // because the leads live in that machine's storage, not in the message.
      const why = all.length
        ? 'That lead is no longer in the table.'
        : 'This Chrome has no leads yet, so it cannot post that one. It is a fresh install - let it run one check first.';
      await telegram.ackTap(ev.id, why);
      if (!all.length) await logOnce('tapNoLeads', `a Telegram tap arrived for thread ${ev.threadId} but this install has no leads yet`, 'error');
      continue;
    }
    // Claim it before doing anything. If another copy of this extension got
    // there first, Telegram refuses this and we stand down - which is the only
    // thing that stops a Mac and a VPS both acting on one tap.
    const claim = await telegram.claimTap(ev.id, 'Working on it…');
    if (claim !== true) {
      // Telegram returns ONE error for two different things: "someone already
      // answered this" and "this is too old to answer". They are not the same
      // and the text cannot tell them apart, so standing down on both meant a
      // tap that had simply aged out - the only copy running, the server shut
      // down, a slow poll - did nothing at all, silently. That is a worse
      // failure than the one it was guarding against.
      //
      // So: pause, look again, and only stand down if the work is actually
      // done. If another copy claimed it, it will have finished in that time
      // and the lead will say so. If nothing has changed, this was an old tap
      // and it is honoured.
      await new Promise((r) => setTimeout(r, 3000 + Math.random() * 2000));
      const now = (await getLeads()).find((l) => String(l.threadId) === String(ev.threadId));
      const settled = (ev.action === 'd' || ev.action === 'f') ? now?.pmSent
                    : ev.action === 'p' ? now?.status === 'POSTED'
                    : false;
      if (settled) {
        await logOnce('twocopies',
          'Another copy of HAF Watcher took that tap. You have two running against the same bot - '
          + 'close one, or they will both act on everything you tap.', 'error');
        continue;
      }
      await log(`Telegram would not let me answer that tap (${claim.why || 'unknown'}), `
        + 'but nothing else had acted on it - carrying on');
    }
    // Logged before the work, not after. Posting opens a tab and waits on a
    // content script; if any of that stalls or the worker is killed, a line
    // written afterwards is never written at all - and "no log entry" then
    // looks identical to "the tap never arrived", which are opposite problems
    // with opposite fixes.
    const verb = TAP_VERBS[ev.action] || 'Working on it';
    // Visible on the card itself, not just in a log you are not looking at.
    // Posting or sending a PM opens a real tab and waits on a content script
    // - close to a minute, tab load and a human-length pause included. Tap
    // two different leads within that window and this loop used to reach the
    // second one only after the first fully finished, which meant its card
    // sat showing its ORIGINAL buttons, unchanged, for that whole minute -
    // indistinguishable from the tap never having arrived at all, and if the
    // second tap is still queued when you go looking, there is nothing that
    // looks like a failure to see. So every lead-posting tap is claimed and
    // marked "working" here, immediately, in the order taps were found - the
    // actual posting is still done one at a time below, never two tabs
    // racing BHW at once, but every card you tapped says so straight away.
    if (['p', 'd', 'f'].includes(ev.action)) {
      await telegram.markWorking(cfg.telegramChatId, ev.messageId, verb).catch(() => {});
      await log(`Telegram tap: ${ev.action} on "${lead.title}" - queued`);
      queued.push({ ev, lead });
      continue;
    }
    await log(`Telegram tap: ${ev.action} on "${lead.title}" - starting`);
    await telegram.markWorking(cfg.telegramChatId, ev.messageId, verb).catch(() => {});
    let line = await runTap(ev, lead, cfg);
    // Say where the day stands, on every outcome. "Posted." alone tells you the
    // tap worked and nothing about how far through you are.
    if (line) line += `\n\n${await todayLine(cfg)}`;
    await telegram.settleTap(ev, line);
    await log(`Telegram tap on "${lead.title}": ${line || 'card rewritten in place'}`);
    done++;
  }

  // The actual posting/sending, one at a time and in the order tapped - every
  // queued card already says "working" (above), so this is purely the slow
  // part happening in the background, not the first sign any of it is real.
  for (const { ev, lead } of queued) {
    await log(`Telegram tap: ${ev.action} on "${lead.title}" - starting`);
    let line = await runTap(ev, lead, cfg);
    if (line) line += `\n\n${await todayLine(cfg)}`;
    await telegram.settleTap(ev, line);
    await log(`Telegram tap on "${lead.title}": ${line || 'card rewritten in place'}`);
    done++;
  }
  if (done) mobileSoon();
  return { taps: events.length, done };
}

/**
 * Rewriting from the phone.
 *
 * Tap ✏️ Rewrite and the bot asks for the new wording with the reply box
 * already open; whatever is typed comes back as a reply pointing at that
 * prompt, which is how we know which lead and which half it belongs to.
 * The lead is updated and sent back with its buttons, so the next tap posts
 * what you wrote, not what Claude wrote.
 *
 * A reply that answers no prompt of ours is ignored: the bot is not a chat.
 */
const EDITS_KEY = 'tgEdits';
const getEdits = async () => (await chrome.storage.local.get(EDITS_KEY))[EDITS_KEY] || {};
async function setEdit(promptId, entry) {
  const all = await getEdits();
  if (entry) all[promptId] = entry; else delete all[promptId];
  // Only the last few matter; an abandoned prompt should not live forever.
  const keys = Object.keys(all);
  if (keys.length > 20) for (const k of keys.slice(0, keys.length - 20)) delete all[k];
  await chrome.storage.local.set({ [EDITS_KEY]: all });
}

/** Minutes an unanswered edit stays open before your messages are yours again. */
const EDIT_TTL_MS = 15 * 60000;

async function takeRewrite(ev, cfg) {
  const edits = await getEdits();

  // Either you replied to the prompt, or you just typed - both count. Typing
  // is the normal way now, because dropping force_reply is what got rid of the
  // quote; a reply still works when several things are in flight.
  let key = String(ev.replyTo || '');
  let want = edits[key];
  if (!want) {
    const open = Object.entries(edits)
      .filter(([, e]) => Date.now() - (e.at || 0) < EDIT_TTL_MS)
      .sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
    if (!open.length) return false;             // nothing is waiting; you are just chatting
    [key, want] = open[0];
  }

  // A way out that does not change anything.
  if (/^\/?cancel$/i.test(ev.body.trim())) {
    await setEdit(key, null);
    await telegram.say(cfg.telegramChatId, 'Left as it was.');
    return true;
  }
  await setEdit(key, null);

  const lead = (await getLeads()).find((l) => String(l.threadId) === String(want.threadId));
  if (!lead) { await telegram.say(cfg.telegramChatId, 'That lead is no longer in the table.'); return false; }

  let body = String(ev.body || '').trim();
  if (!body) { await telegram.say(cfg.telegramChatId, 'That came through empty, so nothing was changed.'); return false; }

  // Copying the whole editor message, rather than tapping the code block,
  // brings this extension's own instructions along with the draft. Pasted back
  // they became the draft, and a buyer got "Editing the DM - Tap the text to
  // copy it" above the pitch. Taken out here, and said out loud: a silent
  // repair of something this wrong would hide it rather than surface it.
  const cleaned = stripBotText(body);
  if (cleaned.removed.length) {
    await log(`removed ${cleaned.removed.length} line(s) of the bot's own text from your rewrite`, 'error');
    if (!cleaned.text) {
      await telegram.say(cfg.telegramChatId,
        '⚠️ That was only the instructions, with none of the message - nothing was changed.\n\n'
        + 'Tap the grey block itself to copy just the draft, rather than copying the whole message.');
      return false;
    }
    await telegram.say(cfg.telegramChatId,
      `⚠️ Your text had ${cleaned.removed.length} line(s) of my own instructions in it. `
      + 'I took them out - check the draft below before sending.');
    body = cleaned.text;
  }

  // draftEdited matters: a staged tab still holds the OLD text, so postLead
  // has to type the new one in rather than just pressing Submit on the old.
  // Your version IS the approved text now - the card is rewritten to show it
  // below, so the two cannot drift apart.
  const patch = want.field === 'dm'
    ? { dm: body, dmApproved: body, dmLint: lintDraft(body, cfg.compliance) }
    : { draft: body, draftApproved: body, draftEdited: true, lint: lintDraft(body, cfg.compliance) };
  await updateLead(lead.threadId, patch);
  await log(`rewrote the ${want.field === 'dm' ? 'PM' : 'public reply'} for "${lead.title}" from Telegram`);
  // Editing is a decision about this lead, so a countdown on it stops: your
  // version should not go up seconds later because a timer was already running.
  if (lead.autoPostAt) await updateLead(lead.threadId, { autoPostAt: 0, autoBlocked: 'you edited it' });
  if (lead.autoSendAt && want.field === 'dm') await updateLead(lead.threadId, { autoSendAt: 0, autoSendBlocked: 'you edited the PM' });

  const fresh = { ...lead, ...patch };
  fresh.card = fresh.kind === 'thread' ? buildThreadCard(fresh) : buildCard(fresh);
  await updateLead(lead.threadId, { card: fresh.card });
  const kind = want.kind || (want.field === 'dm' ? 'PM' : 'reply');

  // Put the card back on the message that became the editor, so the chat ends
  // up exactly as it started. Only when there is no message to edit - an older
  // prompt, or Telegram refusing to edit something past its 48-hour window -
  // does a new card get sent.
  const back = want.messageId
    && await telegram.editIntoCard(cfg.telegramChatId, want.messageId, fresh, kind, cfg);
  if (!back) await telegram.resend(fresh, cfg, kind);
  return true;
}

/** One tap. Returns the line that goes back on the message. */
/**
 * Is this really a duplicate? Asked of BHW, now, not of a stored flag.
 *
 * The flag is written by an hourly job, so at the moment you tap it can be an
 * hour stale - and a flag written by the old loose rules could be simply
 * wrong. Since a refusal here means walking to the machine to override it, the
 * refusal has to be based on the current state of your message list rather
 * than on a cached guess.
 *
 * Costs one page fetch, about a second. A failure never blocks the send: not
 * being able to check is not evidence of a duplicate, and refusing on it would
 * make an unreachable BHW look exactly like an already-sent PM.
 */
async function duplicateCheck(lead, preloaded = null) {
  try {
    const told = (await getConfig()).bhwUsername || (await getConfig()).boundAccount || '';
    // A preloaded read lets the auto queue look at the inbox once per tick,
    // two pages deep, instead of once per PM.
    const { rows, me } = preloaded || await fetchConversations(1, { told });
    const hit = matchConversation(lead, rows, me);
    if (!hit) return { sent: false, maybe: false };
    if (hit.sent) {
      await updateLead(lead.threadId, {
        pmSent: true, pmSentAt: hit.at || new Date().toISOString(),
        pmFrom: FOUND_IN_LIST, pmUrl: hit.url || ''
      });
      return hit;
    }
    if (hit.maybe) return hit;
    return { sent: false, maybe: false };
  } catch (e) {
    await log(`could not check your message list before sending: ${e.message}`, 'error');
    return { sent: false, maybe: false, unchecked: e.message };
  }
}

// Names the authority, because "already sent" with no source is exactly what
// you cannot argue with. This came from your BHW message list, read seconds
// ago - not from anything the extension remembered.
const dupLine = (lead, dup) =>
  `✉️ Already sent — your BHW message list says ${dup.why}`
  + `${dup.at ? ` (${String(dup.at).slice(0, 10)})` : ''}.${dup.url ? `\n${dup.url}` : ''}`;

/**
 * A possible duplicate, put to you rather than decided for you.
 *
 * The evidence, a link to the conversation, and a Send anyway button - so the
 * call is made on your phone with the conversation one tap away, instead of
 * being refused flatly by a rule you cannot see or argue with.
 */
async function offerAnyway(lead, cfg, dup) {
  await updateLead(lead.threadId, { pmMaybe: dup.why || '', pmMaybeUrl: dup.url || '' });
  await telegram.askAnyway(cfg.telegramChatId, lead, dup);
}

async function runTap(tap, lead, cfg) {
  try {
    if (tap.action === 'c') {
      // Cancel: put the card back on the very message that became the editor.
      // Which card it was is remembered rather than guessed - the PM and the
      // reply are different messages and restoring the wrong one would lose
      // the buttons you actually wanted.
      const open = (await getEdits())[String(tap.messageId)];
      await setEdit(String(tap.messageId), null);
      const ok = await telegram.editIntoCard(cfg.telegramChatId, tap.messageId, lead,
                                             open?.kind || 'PM', cfg);
      return ok ? '' : '✖️ Left as it was.';
    }

    // The material pack: the question, the replies already there, similar
    // past answers. The card keeps its buttons - this is not an outcome.
    if (tap.action === 'o') {
      const r = await sendMaterial(lead, cfg);
      return keepCard(tap, r.lead, cfg, '');
    }
    if (lead.kind === 'thread' && ['d', 'f', 'm'].includes(tap.action)) {
      return keepCard(tap, lead, cfg, '🚫 Not a Hire a Freelancer / Want to Buy thread - no PM, and public replies are removed.');
    }
    // 1.34.0: the public post/edit buttons are gone - an old card's button only gets this answer.
    if (tap.action === 'p' || tap.action === 'e') return '🚫 Public replies are removed - only PMs to HAF and Want to Buy are sent.';

    if (tap.action === 'm') {
      const which = tap.action === 'm' ? 'DM' : 'post';
      const current = tap.action === 'm' ? lead.dm : lead.draft;

      // Edit the card you tapped, rather than sending a new one. Three fresh
      // messages for a two-line change buried the thing being edited; now one
      // message becomes the editor and becomes the card again afterwards.
      const inPlace = tap.messageId && await telegram.editIntoEditor(
        cfg.telegramChatId, tap.messageId, which, plain(current || ''), lead.title, lead.threadId);
      if (inPlace) {
        await setEdit(String(tap.messageId), {
          threadId: String(lead.threadId),
          field: tap.action === 'm' ? 'dm' : 'draft',
          messageId: tap.messageId,
          kind: tap.action === 'm' ? 'PM' : 'reply',
          at: Date.now()
        });
        return '';                                // the edited card says it all
      }
      // The text goes in a message of its own, so one tap copies exactly it
      // and nothing else. No force_reply, so you get the full-size box with no
      // quote above it - the next thing you send is taken as the new version.
      const promptId = await telegram.askFor(cfg.telegramChatId,
        `✏️ Editing the ${which} for "${String(lead.title).slice(0, 60)}".\n`
        + `Tap the text below to copy it, paste it here, change what you like and send. `
        + `Send /cancel to leave it as it is.`,
        plain(current || ''));
      if (!promptId) return '❌ Could not open the edit box.';
      await setEdit(String(promptId), {
        threadId: String(lead.threadId),
        field: tap.action === 'm' ? 'dm' : 'draft',
        at: Date.now()
      });
      return `✏️ Editing the ${which} - send me the version you want.`;
    }

    if (tap.action === 'h') {
      if (lead.autoPostAt) {
        await updateLead(lead.threadId, { autoPostAt: 0, autoHeld: true, autoBlocked: 'you held it' });
        return '✋ Held. It will not post by itself - it is waiting for you.';
      }
      if (lead.autoSendAt) {
        await updateLead(lead.threadId, { autoSendAt: 0, autoSendHeld: true, autoSendBlocked: 'you held it' });
        return '✋ Held. It will not post by itself - it is waiting for you.';
      }
      return '✋ Nothing was counting down on this one.';
    }

    if (tap.action === 's') {
      await updateLead(lead.threadId, { status: 'SKIPPED', decidedAt: new Date().toISOString() });
      return '⏭ Skipped.';
    }

    // Both of these go through the same functions the dashboard buttons use.
    // They already count the send against your daily cap and mark the row, so
    // doing it again here would charge you twice for one PM.
    // 'f' is Send anyway: the same as 'd' but past the duplicate check, because
    // you have seen the conversation it found and decided.
    if ((tap.action === 'd' || tap.action === 'f') && lead.clearedAt) return '🧹 This one was cleared in the fresh start - no PM.';
    if (tap.action === 'd' || tap.action === 'f') {
      const forced = tap.action === 'f';
      if (!forced) {
        const dup = await duplicateCheck(lead);
        if (dup.sent) return dupLine(lead, dup);
        if (dup.maybe) { await offerAnyway(lead, cfg, dup); return '❓ Might be a duplicate - have a look.'; }
      }
      const gate = await checkDmLimit(cfg);
      if (!gate.ok) return `✋ Held: ${gate.reason}`;
      const r = await sendDm(lead, cfg, { mode: 'send' });
      return r?.ok && r?.sent ? '✉️ PM sent.' : `❌ Could not send it: ${r?.error || 'unknown'}`;
    }

    return `Did not recognise that button (${tap.action}).`;
  } catch (e) {
    return `❌ ${e.message}`;
  }
}

/**
 * The unattended post.
 *
 * Runs on the minute alarm. Everything that decides whether a lead may go up
 * was settled when its countdown was armed; this re-checks it anyway, because
 * between then and now you may have edited the draft, the daily cap may have
 * filled, or the window may have closed - and a rule that is only enforced at
 * the moment of arming is not a rule.
 *
 * Never throws: whatever happens here, the next tick must still run.
 */
export async function runNightQueue() {
  // Retired. Night mode posted the PUBLIC reply on a timer, which is the one
  // thing this extension must never do. Anything still counting down is
  // stopped and left for you.
  const armed = (await getLeads()).filter((l) => l.autoPostAt);
  for (const l of armed) await updateLead(l.threadId, { autoPostAt: 0, autoBlocked: 'night mode is retired: public replies are never automatic' });
  return { skipped: 'retired', stopped: armed.length };
  // eslint-disable-next-line no-unreachable
  const cfg = await getConfig();
  if (!cfg.nightMode) return { skipped: 'off' };

  const leads = await getLeads();
  const due = night.dueNow(leads);
  if (!due.length) return { due: 0 };

  // Outside the window nothing posts itself, whatever is queued. A countdown
  // armed at 06:55 must not fire at 07:30 while you are reading email.
  if (!night.isNight(cfg)) {
    for (const l of due) await updateLead(l.threadId, { autoPostAt: 0, autoBlocked: 'the night window closed first' });
    await log(`night mode: ${due.length} left for you, the window closed before they were due`);
    return { due: due.length, posted: 0, closed: true };
  }

  const cap = Number(cfg.nightMaxPosts) || 0;
  let done = 0;
  for (const lead of due) {
    if (cap > 0 && night.nightCount(await getLeads(), cfg) >= cap) {
      await updateLead(lead.threadId, { autoPostAt: 0, autoBlocked: `your overnight cap of ${cap} is used up` });
      continue;
    }
    // Re-check: you may have edited it, or it may already be decided.
    const why = night.blockedReason(lead, cfg);
    if (why) { await updateLead(lead.threadId, { autoPostAt: 0, autoBlocked: why }); continue; }

    const gate = await checkRateLimit(cfg);
    if (!gate.ok) {
      // Not a refusal, just not yet: leave it due and try on the next tick.
      await log(`night mode: holding "${lead.title}" - ${gate.reason}`);
      continue;
    }

    const r = await postLead(lead, cfg, { edited: !!lead.draftEdited });
    await updateLead(lead.threadId, r?.ok
      ? { autoPostAt: 0, autoPostedAt: new Date().toISOString(), autoBlocked: '' }
      : { autoPostAt: 0, autoBlocked: `posting failed: ${r?.error || 'unknown'}` });
    await log(`night mode: ${r?.ok ? 'posted' : 'failed'} "${lead.title}"${r?.ok ? '' : ` - ${r?.error}`}`);
    if (r?.ok) {
      done++;
      await telegram.say(cfg.telegramChatId,
        `🌙 Posted while you were asleep: ${lead.title}${r.postUrl ? `\n${r.postUrl}` : ''}`).catch(() => {});
    }
  }
  return { due: due.length, posted: done };
}

/**
 * The unattended post, auto mode's version. Runs on the same minute alarm as
 * runNightQueue and follows the same shape: re-check everything at posting
 * time, never throw, only ever post the public reply.
 */
/**
 * Claude, in money. Spend is exact. The balance is this extension's own
 * count-down from the top-up you told it about - Anthropic offers no way to
 * read the real one - so it is labelled an estimate, and says how to set it.
 */
function claudeLines(ai, genericToday = 0) {
  const usd = (n, d = 2) => `$${Number(n || 0).toFixed(d)}`;
  if (!ai.configured) return ['🤖 Claude: no key saved - Settings → Anthropic API key. Auto mode sends nothing without it.'];
  const out = [`🤖 Claude${ai.enabled ? '' : ' (switched OFF)'} · ${ai.model}`];
  out.push(`   Today: ${usd(ai.spentToday, 3)} spent`
    + (ai.budget > 0 ? ` of ${usd(ai.budget)} daily limit · ${usd(ai.remaining, 3)} left today` : ' · no daily limit')
    + ` · ${ai.leadsToday || 0} thread(s) screened`
    + (ai.overBudget ? ' - OVER the daily limit: nothing more is screened, so nothing more auto-sends today' : '')
    + (genericToday ? ` (${genericToday} generic today)` : ''));
  out.push(ai.credits > 0
    ? `   Credits: about ${usd(ai.balance)} left of ${usd(ai.credits)} topped up (${usd(ai.spentTotal)} used) - an estimate`
      + (ai.balance <= 1 ? ' ⚠️ nearly out, top up at console.anthropic.com' : '')
    : `   Credits: ${usd(ai.spentTotal)} used so far. Balance unknown - send "credits 20" with what you topped up and I count down from it.`);
  if (ai.perLead) out.push(`   About ${usd(ai.perLead, 4)} per thread` + (ai.credits > 0 && ai.balance > 0 ? ` - roughly ${Math.floor(ai.balance / ai.perLead)} more thread(s) on this balance` : ''));
  return out;
}

/**
 * "auto test": the whole auto path, on one thread you can watch.
 *
 * Takes the newest Hire a Freelancer thread that has no PM yet, reads it, has
 * Claude screen it and write the lines, and - only if every rule passes - arms
 * that one PM with the usual countdown and Hold button. Auto mode itself is
 * not switched on, so no other thread is touched, and nothing public is posted.
 */
export async function autoTest(cfg, target = '') {
  await jobStart('auto test');
  try { return await autoTestRun(cfg, target); }
  finally { await jobEnd(); }
}

async function autoTestRun(cfg, target = '') {
  const say = (t) => telegram.say(cfg.telegramChatId, t);
  const at = (l) => new Date(l.postedAt || l.foundAt || 0).getTime();
  const open = (await getLeads())
    .filter((l) => l.kind !== 'thread' && String(l.threadId) !== 'sample' && !l.pmSent
                && !['SKIPPED', 'EXPIRED', 'FAILED'].includes(l.status))
    .sort((a, b) => at(b) - at(a));
  // A thread you name - its URL or its number - or the newest one.
  const wantId = target ? (threadIdFromUrl(target) || String(target).replace(/\D/g, '')) : '';
  const lead = wantId ? open.find((l) => String(l.threadId) === wantId) : open[0];
  if (wantId && !lead) { await say(`🧪 Thread ${wantId} is not waiting in the Hire a Freelancer table - it is not there, already has a PM, or was skipped.`); return { none: true }; }
  if (!lead) { await say('🧪 Auto test: there is no Hire a Freelancer thread without a PM in the table. Press "Check for new threads" first.'); return { none: true }; }

  await say(`🧪 Auto test - ONE thread only, ${wantId ? 'the one you named' : 'the newest on Hire a Freelancer'}:\n"${lead.title}" by ${lead.author}\n${lead.url}\n\n`
    + 'Reading it and asking Claude to screen it…'
    + (cfg.autoMode ? '\n\nNote: auto mode is ON, so new threads are also being handled. Send "auto off" first if you want this to be the only one.' : ''));

  let l = lead;
  if (!String(l.body || '').trim()) {
    const got = cfg.readMode === 'feeds' ? await fetchThread(l.url)
      : await readThreadTab(l.url).catch(async (e) => { await wall(e.message); return { body: '', replies: [] }; });
    if (got.body) { l = { ...l, body: got.body, replies: got.replies || [] }; await updateLead(l.threadId, { body: l.body, replies: l.replies }); }
  }

  // The post may say what the title did not: match it again now it is read.
  const re = rematch(l, cfg);
  if (re.category !== l.category || re.score !== l.score) {
    l = re;
    await updateLead(l.threadId, { score: l.score, category: l.category, categoryLabel: l.categoryLabel, allCategories: l.allCategories, matched: l.matched, budget: l.budget, budgetAmount: l.budgetAmount });
  }
  await say(String(l.body || '').trim()
    ? `📖 Read the post (${String(l.body).length} characters, ${(l.replies || []).length} repl${(l.replies || []).length === 1 ? 'y' : 'ies'} on it). Asking Claude now - up to 45 seconds…`
    : '📖 The post could not be read (BHW did not show it). Asking Claude anyway - without the post the screen will refuse, which is the rule.');
  const { specifics, note } = await specificsFor([l], { ...cfg, aiSpecifics: true }, { force: true });
  const got = specifics[String(l.threadId)];
  if (!got) {
    const why = `Claude did not screen this thread${note ? ` (${note})` : ''}`;
    await updateLead(l.threadId, { autoSendAt: 0, autoSendBlocked: why, draftedByNote: note || '' });
    await say(`⏭ Auto test: NOT sent.\nReason: ${why}.\n\nThat is the rule working - no Claude screen, no PM. Fix: Settings → Anthropic API key → Save key → Test Claude now, then send "auto test" again.`);
    return { blocked: why };
  }

  // Claude's lines go into the PM and the reply exactly as a new find would have them.
  const fresh = enrich({ ...l }, cfg, l.status || 'SENT', got, '');
  const patch = {
    aiSpecifics: got, aiFrom: sourceOf(l), draft: fresh.draft, dm: fresh.dm, dmTitle: fresh.dmTitle,
    lint: fresh.lint, dmLint: fresh.dmLint, draftedBy: 'claude', draftedByNote: '',
    dmApproved: plain(fresh.dm || ''), draftApproved: plain(fresh.draft || ''),
    autoTest: true, autoSendHeld: false, autoSendBlocked: ''
  };
  const candidate = { ...l, ...patch };
  const verdict = `Claude's screen: ${got.pm || 'no verdict'}${got.why ? ` - ${got.why}` : ''}`;
  const why = auto.blockedReason(candidate, cfg);
  if (why) {
    await updateLead(l.threadId, { ...patch, autoTest: false, autoSendAt: 0, autoSendBlocked: why });
    await say(`⏭ Auto test: NOT sent.\n${verdict}\nReason: ${why}.\n\nThe thread is on its card as usual if you want to send the PM yourself.`);
    return { blocked: why };
  }

  patch.autoSendAt = auto.postAt(cfg);
  const shown = { ...candidate, autoSendAt: patch.autoSendAt };
  shown.card = buildCard(shown);
  await updateLead(l.threadId, { ...patch, card: shown.card });
  const r = await telegram.sendLead(shown, { ...cfg, telegramEnabled: true, telegramSend: 'pm' }).catch((e) => ({ error: e.message }));
  if (r?.ids && Object.keys(r.ids).length) await stampCards(l.threadId, r.ids, { tgSentAt: lead.tgSentAt || new Date().toISOString() });
  const mins = Math.max(1, Math.round((patch.autoSendAt - Date.now()) / 60000));
  await say(`✅ ${verdict}\n\nThe PM on the card above sends itself in about ${mins} min. Tap ✋ Hold on that card to stop it.\n`
    + 'Only this one thread is armed. No public reply will be posted. When it goes you will get "Auto-sent the PM to…".');
  await log(`auto test: armed the PM for "${l.title}" - ${verdict}`);
  return { armed: l.threadId, at: patch.autoSendAt };
}

/**
 * Auto mode, in numbers: what it sent by itself today, what is counting
 * down, what it left for you and why. "auto" on its own, from the phone.
 */
export async function autoReport(cfg) {
  const leads = (await getLeads()).filter((l) => l.kind !== 'thread');
  const day = new Date().toLocaleDateString('en-CA');
  const on = (t) => !!t && new Date(t).toLocaleDateString('en-CA') === day;
  const sent = leads.filter((l) => on(l.autoSentAt));
  const counting = auto.pending(leads);
  const held = leads.filter((l) => l.autoSendHeld && !l.pmSent && on(l.foundAt));
  const skipped = leads.filter((l) => l.autoSendBlocked && !l.pmSent && on(l.foundAt));
  const since = cfg.autoModeSince ? new Date(cfg.autoModeSince) : null;
  const sinceOn = since ? leads.filter((l) => l.autoSentAt && new Date(l.autoSentAt) >= since).length : 0;
  const r = await getRateState();
  const ai = await aiStatus().catch(() => null);
  const claudeOk = !!(ai && ai.configured && ai.enabled !== false && !ai.overBudget);
  const mins = (at) => Math.max(1, Math.round((at - Date.now()) / 60000));
  // The reasons, most common first, so "why is nothing sending" answers itself.
  const why = {};
  for (const l of skipped) { const k = String(l.autoSendBlocked).replace(/\s*\(.*$/, '').replace(/:.*$/, ''); why[k] = (why[k] || 0) + 1; }
  const reasons = Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `   • ${n} × ${escHtml(k)}`);
  const lines = [
    `⚡ <b>Auto mode is ${cfg.autoMode ? 'ON' : 'OFF'}</b>` + (cfg.autoMode && since ? ` — since ${since.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''),
    `✉️ PMs sent by itself: <b>${sent.length} today</b>` + (cfg.autoMode && since ? ` · ${sinceOn} since it was switched on` : ''),
    `⏳ Counting down: ${counting.length}` + (counting.length ? ` (next in ~${mins(Math.min(...counting.map((l) => l.autoSendAt)))} min)` : ''),
    `✋ Held by you today: ${held.length}`,
    `⏭ Left for you today: ${skipped.length}`,
    ...reasons,
    `📊 PM cap: ${Number(cfg.maxDmsPerDay) > 0 ? `${r.dmCount || 0}/${cfg.maxDmsPerDay}` : `${r.dmCount || 0} (no cap)`} · public replies are never automatic`,
    `🧠 Claude screen: ${claudeOk ? 'available' : 'NOT available - nothing will send until the key works'}`,
    ...(ai ? claudeLines(ai, 0).slice(1) : [])
  ];
  if (sent.length) {
    lines.push('', '<b>Sent today</b>');
    for (const l of sent.slice(0, 8)) lines.push(`• ${escHtml(l.author)} — <a href="${escHtml(l.url)}">${escHtml(String(l.title).slice(0, 60))}</a>`);
    if (sent.length > 8) lines.push(`…and ${sent.length - 8} more`);
  }
  lines.push('', 'Send "auto on" or "auto off" to change it.');
  return lines.join('\n');
}

/**
 * Everything from the auto window (72h by default) that auto mode has not yet judged: screen it,
 * and either arm its PM or leave it for you with the reason. On "auto on"
 * (rescreen) earlier verdicts are thrown away and every pending thread in the
 * window is looked at again under the current rules; on the minute tick only
 * threads never judged are picked up.
 */
// ---- your inbox, read far enough back ------------------------------------
//
// A PM you sent yourself two days ago can be page 3 of your message list. A
// fixed two pages would miss it and message the buyer twice. So the list is
// read back to the oldest thread being checked (a PM about a thread cannot be
// older than the thread), up to INBOX_MAX_PAGES, and kept for a few minutes so
// one tick reads it once.
const INBOX_MAX_PAGES = 8;
let inboxCache = null;
async function inboxSince(sinceMs, cfg) {
  const since = Math.max(0, sinceMs - 3600000);
  if (inboxCache && Date.now() - inboxCache.at < 5 * 60000 && inboxCache.since <= since) return inboxCache.data;
  const data = await fetchConversations(INBOX_MAX_PAGES, { told: cfg.bhwUsername || cfg.boundAccount || '', since });
  inboxCache = { at: Date.now(), since, data };
  return data;
}
const threadAt = (l) => new Date(l.postedAt || l.foundAt || 0).getTime() || Date.now();

/**
 * The preliminary check, before a waiting thread is screened or armed: is it
 * already done? A PM you sent by hand, or one the list shows that was never
 * marked here, is marked done now - with the proof - and never screened,
 * charged or sent. A possible duplicate is left for you. Nothing unreadable is
 * guessed at: with the list unreadable, the backlog waits.
 */
export async function crossCheckDone(leads, cfg) {
  if (!leads.length) return { done: [], maybe: [], open: [], unread: '' };
  let inbox;
  try { inbox = await inboxSince(Math.min(...leads.map(threadAt)), cfg); }
  catch (e) { return { done: [], maybe: [], open: [], unread: e.message }; }
  const done = [], maybe = [], open = [];
  for (const l of leads) {
    const hit = await duplicateCheck(l, inbox);
    if (hit.sent) done.push(l);
    else if (hit.maybe) { maybe.push(l); await updateLead(l.threadId, { autoSendBlocked: `might be a duplicate: ${hit.why || 'a conversation with them exists'}`, autoRules: auto.AUTO_RULES }); }
    else open.push(l);
  }
  if (done.length) await log(`auto mode: ${done.length} waiting thread(s) were already messaged (found in your BHW message list) - marked done, not sent again: ${done.map((l) => `"${String(l.title).slice(0, 40)}"`).join(', ')}`);
  if (maybe.length) await log(`auto mode: ${maybe.length} waiting thread(s) may already have a PM - left for you`);
  return { done, maybe, open, unread: '' };
}

export async function armAutoBacklog(cfg, { rescreen = false, max = 8 } = {}) {
  const hours = Number(cfg.autoBackfillHours) || 24;
  const cutoff = Date.now() - hours * 3600000;
  const at = (l) => new Date(l.postedAt || l.foundAt || 0).getTime();
  const pool = (await getLeads()).filter((l) => l.kind !== 'thread' && String(l.threadId) !== 'sample'
    && !l.pmSent && !['POSTED', 'SKIPPED', 'EXPIRED'].includes(l.status) && !l.autoSendHeld && !l.autoSendAt && at(l) >= cutoff);
  // Unjudged, or judged under older rules: both are looked at again.
  // Only a refusal can be stale: the rules only ever got looser, so an old "yes" still stands.
  const stale = (l) => !!l.autoSendBlocked && Number(l.autoRules || 0) !== auto.AUTO_RULES;
  let pick = (rescreen ? pool : pool.filter((l) => !l.autoSendBlocked || stale(l))).sort((a, b) => at(b) - at(a)).slice(0, max);
  if (!pick.length) return { armed: 0, left: 0 };
  // Already done? Checked against your inbox BEFORE Claude is asked or anything is armed.
  const pre = await crossCheckDone(pick, cfg);
  if (pre.unread) {
    await logOnce('autoInbox', `auto mode: waiting to check ${pick.length} thread(s) - could not read your BHW message list (${pre.unread}), so whether they were already messaged cannot be ruled out`, 'error', 15);
    return { armed: 0, left: 0, waiting: pick.length };
  }
  pick = pre.open;
  if (!pick.length) return { armed: 0, left: 0, done: pre.done.length };

  // Claude's screen, for anything without a current "yes".
  let byId = new Map(pick.map((l) => [String(l.threadId), l]));
  const need = pick.filter((l) => !(l.aiSpecifics?.tips?.length) || String(l.aiSpecifics.pm || '').toLowerCase() !== 'yes' || rescreen || stale(l));
  if (need.length) {
    const unread = need.filter((l) => !String(l.body || '').trim());
    const read = unread.length ? await withThreads(unread, cfg) : [];
    for (const r of read) { byId.set(String(r.threadId), { ...byId.get(String(r.threadId)), ...r }); if (r.body) await updateLead(r.threadId, { body: r.body, replies: r.replies || [] }); }
    const asked = need.map((l) => byId.get(String(l.threadId)));
    const { specifics, note } = await specificsFor(asked, { ...cfg, aiSpecifics: true }, { force: true });
    // Nothing came back for anyone: say so on Telegram once an hour, because a
    // PM that waits for a screen that never comes looks exactly like silence.
    if (asked.length && !Object.keys(specifics).length && cfg.telegramChatId) {
      const key = `${new Date().toLocaleDateString('en-CA')} ${new Date().getHours()}`;
      const { claudeHoldNotice } = await chrome.storage.local.get('claudeHoldNotice');
      if (claudeHoldNotice !== key) {
        await chrome.storage.local.set({ claudeHoldNotice: key });
        await telegram.say(cfg.telegramChatId, `⚠️ Claude could not screen ${asked.length} HAF thread(s): ${note || 'no answer'}. Nothing is sent without the screen; they wait. Send "claude" to see today's spend and limit.`).catch(() => {});
      }
    }
    for (const l of asked) {
      const got = specifics[String(l.threadId)];
      // No fresh answer: an old verdict is never reused in its place.
      if (!got) { byId.set(String(l.threadId), { ...l, aiSpecifics: (rescreen || stale(l)) ? null : l.aiSpecifics, draftedByNote: note || 'Claude did not answer' }); continue; }
      const fresh = enrich({ ...l }, cfg, l.status || 'SENT', got, '');
      const patch = { aiSpecifics: got, aiFrom: sourceOf(l), draft: fresh.draft, dm: fresh.dm, dmTitle: fresh.dmTitle, lint: fresh.lint, dmLint: fresh.dmLint,
                      draftedBy: 'claude', draftedByNote: '', dmApproved: plain(fresh.dm || ''), draftApproved: plain(fresh.draft || ''), card: fresh.card };
      await updateLead(l.threadId, patch);
      byId.set(String(l.threadId), { ...l, ...patch });
    }
  }

  let armed = 0, left = 0, i = 0;
  const reasons = [];
  for (const l of pick) {
    const cand = byId.get(String(l.threadId));
    const why = auto.blockedReason(cand, cfg);
    if (why) { await updateLead(l.threadId, { autoSendAt: 0, autoSendBlocked: why, autoRules: auto.AUTO_RULES }); reasons.push(why); left++; continue; }
    // Staggered, so a day's worth does not all fire on one tick; the PM cap and spacing still apply at send time.
    const sendAt = auto.postAt(cfg) + i * 45000; i++;
    await updateLead(l.threadId, { autoSendAt: sendAt, autoSendBlocked: '', autoSendHeld: false, autoRules: auto.AUTO_RULES });
    armed++;
    // The card on your phone shows the countdown and the Hold button.
    const shown = { ...cand, autoSendAt: sendAt, autoSendBlocked: '', autoSendHeld: false };
    shown.card = buildCard(shown);
    const mid = cand.tgCards?.PM;
    let ok = false;
    if (mid && cfg.telegramChatId) ok = await telegram.refreshCard(cfg.telegramChatId, mid, shown, 'PM', cfg).catch(() => false);
    if (!ok && cfg.telegramChatId) {
      const r = await telegram.sendLead(shown, { ...cfg, telegramEnabled: true, telegramSend: 'pm' }).catch(() => null);
      if (r?.ids && Object.keys(r.ids).length) await stampCards(l.threadId, r.ids, { tgSentAt: cand.tgSentAt || new Date().toISOString() });
    }
  }
  if (armed || left) await log(`auto mode: ${armed} pending PM(s) from the last ${hours}h counting down, ${left} left for you${reasons.length ? ` (${reasons.slice(0, 3).join('; ')})` : ''}`);
  return { armed, left, reasons, more: pool.length > pick.length };
}

/**
 * How long a backlog PM still has to wait, in ms (0 = go). Threads under 6h
 * old keep the ordinary spacing; older ones need backlogGapMinutes since the
 * last PM, stretched by a per-thread 0-60% so the gaps are never regular.
 */
export function backlogWait(lead, lastDmAt, cfg, now = Date.now()) {
  if (!lastDmAt || now - threadAt(lead) < 6 * 3600000) return 0;
  const base = Math.max(0, Number(cfg.backlogGapMinutes ?? 6)) * 60000;
  const h = [...String(lead.threadId)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) / 997;
  const need = base * (1 + 0.6 * h);
  return Math.max(0, lastDmAt + need - now);
}

/** A hold that stops every PM is said on Telegram, once an hour per kind (1.19.4): it used to live only in the dashboard log. */
async function holdNotice(cfg, kind, text) {
  if (!cfg.telegramChatId) return;
  const key = `${kind}:${new Date().toLocaleDateString('en-CA')} ${new Date().getHours()}`;
  const { holdNotices = {} } = await chrome.storage.local.get('holdNotices');
  if (holdNotices[kind] === key) return;
  await chrome.storage.local.set({ holdNotices: { ...holdNotices, [kind]: key } });
  await telegram.say(cfg.telegramChatId, text).catch(() => {});
}

// 1.32.6: one run at a time. A send (PM + inbox proof) can take longer than the 1-minute tick; a second run
// started meanwhile found the PM "already sending" and reported it as a failure - two alarming alerts for a PM that went.
let autoQueueBusy = false;
export async function runAutoQueue() {
  if (autoQueueBusy) return { skipped: 'busy' };
  autoQueueBusy = true;
  try { return await runAutoQueueOnce(); } finally { autoQueueBusy = false; }
}
async function runAutoQueueOnce() {
  const cfg = await getConfig();
  // Anything from the last day that has not been judged yet - a thread found
  // while Claude was unavailable, or the backlog after Settings switched it on.
  if (cfg.autoMode) await armAutoBacklog(cfg, { rescreen: false, max: 4 }).catch((e) => log(`auto mode backlog: ${e.message}`, 'error'));
  const leads = await getLeads();
  // Auto mode off still honours the ONE thread you armed with "auto test".
  // 1.33.1: a PM already counting down for a thread that is not Hire a Freelancer (Want to Buy...) is cancelled, never sent.
  for (const l of auto.dueNow(leads).concat(auto.pending(leads)).filter((x) => auto.notHaf(x, cfg) || (cfg.strictScreen !== false && notAJob(x)))) {
    await updateLead(l.threadId, { autoSendAt: 0, autoSendBlocked: auto.notHaf(l, cfg) ? boardVerdict(l) : `not a paid job: ${notAJob(l)}` });
    l.autoSendAt = 0;
  }
  const due = auto.dueNow(leads).filter((l) => cfg.autoMode || l.autoTest);
  if (!cfg.autoMode && !due.length) return { skipped: 'off' };
  if (!due.length) return { due: 0 };
  if (await walled()) return { due: due.length, sent: 0, skipped: 'wall' };   // 1.29.3: PMs wait for BHW's check to clear

  // Nothing sends itself unless this copy is provably the only one acting.
  const own = await ownership({ fresh: true }).catch((e) => ({ active: false, known: false, reason: e.message }));
  const clash = await conflictMinutes();
  if (!own.active || clash) {
    const why = clash ? `another program was reading this bot ${clash} min ago` : describeOwner(own);
    await logOnce('autoPaused', `auto mode: holding ${due.length} PM(s) - ${why}`, 'error', 15);
    await holdNotice(cfg, 'owner', `⏸ HAF auto mode is holding ${due.length} PM(s): ${why}. On the machine that should send, open the dashboard and press "Keep THIS as the main system".`);
    // Held, not dropped - but a PM that would arrive half an hour late is left for you.
    for (const l of due) {
      if (Date.now() - l.autoSendAt > 30 * 60000) await updateLead(l.threadId, { autoSendAt: 0, autoTest: false, autoSendBlocked: `held too long: ${why}` });
    }
    return { due: due.length, sent: 0, held: why };
  }
  await clearLogOnce('autoPaused');
  const wrongLogin = await loginMismatch(cfg);
  if (wrongLogin) {
    await logOnce('wrongLogin', `auto mode: holding ${due.length} PM(s) - ${wrongLogin}`, 'error', 15);
    await holdNotice(cfg, 'login', `⏸ HAF auto mode is holding ${due.length} PM(s): ${wrongLogin}. Sign in to the right BHW account in that Chrome.`);
    return { due: due.length, sent: 0, held: wrongLogin };
  }
  await clearLogOnce('wrongLogin');

  let done = 0;
  let inbox = null, inboxErr = '';
  for (const lead of due) {
    // Re-check at the moment of sending: you may have edited it, Claude's
    // verdict may have been replaced, or it may have been sent some other way.
    // 1.27.1: a Want to Buy for a thing (accounts, proxies...) is never sent - we sell no goods.
    const why = lead.board === 'WTB' && hunt.wtbGoods(lead.title) ? 'Want to Buy for a thing (accounts, proxies...), not a service - not sent' : auto.blockedReason(lead, cfg);
    if (why) {
      await updateLead(lead.threadId, { autoSendAt: 0, autoSendBlocked: why });
      await log(`auto mode: not sending the PM for "${lead.title}" - ${why}`);
      await holdNotice(cfg, `lead-${lead.threadId}`, `⏸ Auto mode did NOT send the PM to ${lead.author} ("${lead.title}"): ${why}. It is waiting for you.`);
      continue;
    }

    const gate = await checkDmLimit(cfg);
    if (!gate.ok) {
      await log(`auto mode: holding the PM for "${lead.title}" - ${gate.reason}`);
      if (!/daily PM cap/.test(gate.reason)) await holdNotice(cfg, `gate-${lead.threadId}`, `⏳ Auto mode is holding the PM to ${lead.author} ("${lead.title}"): ${gate.reason}. It goes out when that clears.`);
      // A PM held by the daily cap looked sent on Telegram (the card said "sending in 1-3 min")
      // and was only explained in the dashboard log. Say it on Telegram, once a day.
      if (/daily PM cap/.test(gate.reason) && cfg.telegramChatId) {
        const key = `${new Date().toLocaleDateString('en-CA')}:${cfg.maxDmsPerDay}`;
        const { capNotice } = await chrome.storage.local.get('capNotice');
        if (capNotice !== key) {
          await chrome.storage.local.set({ capNotice: key });
          await telegram.say(cfg.telegramChatId, `⏸ Daily PM limit of ${cfg.maxDmsPerDay} reached - ${due.length} PM(s) are waiting and have NOT been sent. `
            + `Send "pm cap 30" (or "pm cap off") to raise it and they go out; otherwise they wait for tomorrow.`).catch(() => {});
        }
      }
      continue;      // not a refusal, just not yet - try again on the next tick
    }
    // A backlog is sent slowly: a thread older than 6h waits a longer, uneven gap after the last PM.
    const slow = backlogWait(lead, (await getRateState()).lastDmAt, cfg);
    if (slow) { await logOnce(`backlogGap`, `auto mode: backlog PMs go out slowly - next in about ${Math.ceil(slow / 60000)} min`, 'info', 10); continue; }

    // Your message list, read now: a PM you already sent this buyer is never sent twice.
    // Unattended, so "could not read it" is not "nothing there": with the inbox
    // unreadable nothing sends, and it waits for the next tick.
    if (!inbox && !inboxErr) {
      inboxCache = null;                      // at the moment of sending: always a fresh read
      try { inbox = await inboxSince(Math.min(...due.map(threadAt)), cfg); }
      catch (e) { inboxErr = e.message; }
    }
    if (!inbox) {
      await logOnce('autoInbox', `auto mode: holding ${due.length} PM(s) - could not read your BHW message list (${inboxErr}), so a duplicate cannot be ruled out`, 'error', 15);
      await holdNotice(cfg, 'inbox', `⏸ HAF auto mode is holding ${due.length} PM(s): your BHW message list could not be read (${inboxErr}), so a duplicate cannot be ruled out. It retries every minute.`);
      for (const l of due) {
        if (Date.now() - l.autoSendAt > 30 * 60000) await updateLead(l.threadId, { autoSendAt: 0, autoTest: false, autoSendBlocked: `held too long: could not read your BHW message list (${inboxErr})` });
      }
      break;
    }
    await clearLogOnce('autoInbox');
    const dup = await duplicateCheck(lead, inbox);
    if (dup.sent || dup.maybe) {
      const w = dup.sent ? 'your message list already has a PM to them' : `might be a duplicate: ${dup.why || 'a conversation exists'}`;
      await updateLead(lead.threadId, { autoSendAt: 0, autoSendBlocked: w });
      await log(`auto mode: not sending the PM for "${lead.title}" - ${w}`);
      await holdNotice(cfg, `dup-${lead.threadId}`, `⏸ Auto mode did NOT send the PM to ${lead.author} ("${lead.title}"): ${w}${dup.url ? `\n${dup.url}` : ''}\nIf that is wrong, tap "Send DM Now" on its card.`);
      continue;
    }

    const r = await sendDm(lead, cfg, { mode: 'send' });
    // 1.34.0: the thread page could not be checked - stop the whole run here (you have been told on Telegram).
    if (r?.held) { await log('auto mode: stopped - a thread page could not be checked before a PM'); break; }
    if (r?.blocked && /^blocked:/.test(r?.error || '')) continue;   // wrong board / wrong person - already marked and reported
    // Another path (a tap on the card) is sending this very PM right now: not a failure - it settles itself.
    if (r?.blocked && /^already sending/.test(r?.error || '')) { await log(`auto mode: "${lead.title}" is being sent by another path - leaving it to finish`); continue; }
    if (r?.blocked && /^already sent/.test(r?.error || '')) { await updateLead(lead.threadId, { autoSendAt: 0, autoSendBlocked: '' }); continue; }
    const sent = !!(r?.ok && r?.sent);
    await updateLead(lead.threadId, sent
      ? { autoSendAt: 0, autoSentAt: new Date().toISOString(), autoSendBlocked: '', autoTest: false }
      : { autoSendAt: 0, autoSendBlocked: `sending failed: ${r?.error || 'unknown'}`, autoTest: false });
    await log(`auto mode: ${sent ? 'sent the PM for' : 'failed to send the PM for'} "${lead.title}"${sent ? '' : ` - ${r?.error}`}`);
    if (sent) {
      done++;
      await telegram.say(cfg.telegramChatId,
        `⚡ Auto-sent the PM to ${lead.author}: ${lead.title}\n${lead.url}\n\n${await todayLine(cfg)}`).catch(() => {});
    } else {
      await telegram.say(cfg.telegramChatId,
        `⚠️ Auto mode could not send the PM to ${lead.author} (${r?.error || 'unknown'}). It is waiting for you: ${lead.title}`).catch(() => {});
    }
  }
  return { due: due.length, sent: done };
}

/**
 * What happened overnight, once, when the window closes. Sent even when
 * nothing went out: "nothing posted" is information at 7am, and silence from a
 * thing that posts on your behalf is not.
 */
export async function nightSummary() {
  const cfg = await getConfig();
  if (!cfg.nightMode || !cfg.nightSummary) return { skipped: 'off' };
  if (night.isNight(cfg)) return { skipped: 'still night' };

  const key = new Date().toISOString().slice(0, 10);
  const { nightSummaryOn } = await chrome.storage.local.get('nightSummaryOn');
  if (nightSummaryOn === key) return { skipped: 'already sent today' };
  await chrome.storage.local.set({ nightSummaryOn: key });

  const leads = await getLeads();
  const posted = leads.filter((l) => l.autoPostedAt && Date.now() - new Date(l.autoPostedAt).getTime() < 16 * 3600000);
  const held = leads.filter((l) => l.autoBlocked && !['POSTED', 'SKIPPED'].includes(l.status));
  const waiting = leads.filter((l) => ['SENT', 'NEW'].includes(l.status) && !l.autoBlocked && !l.autoPostedAt);
  if (!posted.length && !held.length && !waiting.length) return { skipped: 'nothing to report' };

  const lines = [`🌅 Overnight: ${posted.length} posted, ${held.length} held, ${waiting.length} waiting for you.`];
  // say() sends plain text, so no escaping is needed and none is invented.
  for (const l of posted.slice(0, 5)) lines.push(`🚀 ${l.title}`);
  for (const l of held.slice(0, 5)) lines.push(`✋ ${l.title} — ${l.autoBlocked}`);
  await telegram.say(cfg.telegramChatId, lines.join('\n').slice(0, 3500)).catch(() => {});
  return { posted: posted.length, held: held.length, waiting: waiting.length };
}

// -------------------------------------------------------------- approvals

export async function pollApprovals() {
  // Retired. This posted whatever a remote Google Sheet said was approved -
  // a public reply caused by something other than your tap on this copy. The
  // Telegram buttons replaced it; it no longer posts anything.
  return { skipped: 'retired' };
}

/**
 * Post one lead: fire the staged tab if there is one (and the text wasn't
 * edited since), otherwise open + type + post. Then record the outcome
 * locally, in the Sheet, and on Telegram.
 */
/** Who may cause a public reply: a tap on your phone, or a button on your dashboard. Nothing else. */
const HUMAN = ['tap', 'dashboard'];

export async function postLead(lead, cfg, { edited = false, by = '' } = {}) {
  // 1.34.0 (owner 22 Dec): public replies are REMOVED, not switched off. There is no code left that types
  // into a BHW thread's reply box, so nothing - a tap, the dashboard, a timer - can post or leave a draft.
  await log(`public reply to "${lead && lead.title}" refused - public replies are removed (only PMs to HAF + Want to Buy)`);
  return { ok: false, blocked: true, error: PUBLIC_GONE };
}
export const PUBLIC_GONE = 'public replies are removed - only PMs (HAF + Want to Buy) are sent';

/**
 * Open the DM compose page and fill it in. mode 'send' also submits.
 * Unsolicited PMs are the thing BHW moderators actually act on, so this is
 * capped and spaced separately from posting, and never runs unprompted.
 */
/**
 * How long a PM may be considered in flight before the lock is ignored.
 *
 * Longer than the worst realistic send (30s for the tab, a pause, 45s for the
 * content script) so a slow forum never looks like a stuck lock, and short
 * enough that a worker killed mid-send does not wedge the lead for ever.
 */
const PM_LOCK_MS = 3 * 60000;

/**
 * 1.34.0 (owner 22 Dec): the check every PM passes, whoever asked for it (auto mode, a tap, the dashboard).
 * The thread page is opened again, now, and must say:
 *   - the board is Hire a Freelancer or Want to Buy (from the page, not the link - every link starts /seo/)
 *   - the person who started the thread is the person the PM is addressed to
 * Page not opened / not readable = HOLD: nothing is sent, you are told on Telegram, auto mode stops there.
 * Wrong board / wrong person = BLOCK: never sent, you are told.
 */
let pmPageReader = null;                                   // tests only: a stand-in for the thread page
export const __setPmPageReaderForTest = (fn) => { pmPageReader = fn; };
export async function checkBeforePm(lead, cfg) {
  let page;
  try {
    page = pmPageReader ? await pmPageReader(lead) : cfg.readMode === 'feeds' ? await fetchThread(lead.url) : await readThreadTab(lead.url);
  } catch (e) { page = { error: e.message }; }
  const v = pmGateVerdict(lead, page);
  if (v.ok) { await log(`PM check passed for "${lead.title}": board ${v.board}, started by ${v.starter} = the PM recipient`); return { ok: true }; }
  const what = v.hold ? 'HELD' : 'BLOCKED';
  await updateLead(lead.threadId, { pmError: `${what}: ${v.why}`, autoSendAt: 0, autoSendBlocked: `${what.toLowerCase()}: ${v.why}`, pmHeld: !!v.hold }).catch(() => {});
  await log(`PM to ${lead.author} ${what} before sending - ${v.why} ("${lead.title}")`, 'error');
  if (v.hold && cfg.autoMode) { await setConfig({ autoMode: false }); await log('auto mode switched OFF - a PM could not be checked (send "auto on" to start again)'); }
  if (cfg.telegramChatId) {
    await telegram.say(cfg.telegramChatId, v.hold
      ? `⚠️ PM NOT sent - stopped here.
I could not check the thread page, so I cannot confirm it is Hire a Freelancer / Want to Buy and that ${lead.author} started it.
Why: ${v.why}
${lead.title}
${lead.url}

Auto mode has stopped for now. Open the link yourself, or send "auto on" later to try again.`
      : `🛑 PM blocked - not sent.
${v.why}
${lead.title}
${lead.url}`).catch(() => {});
  }
  return { ok: false, blocked: true, held: !!v.hold, error: `${what.toLowerCase()}: ${v.why}` };
}

export async function sendDm(lead, cfg, { mode = 'send' } = {}) {
  if (await cooling()) return { ok: false, error: 'cool-down: nothing is sent to BHW until it ends' };   // 1.33.2
  const stored = (await getLeads()).find((l) => String(l.threadId) === String(lead?.threadId));
  if (lead?.clearedAt || stored?.clearedAt) return { ok: false, blocked: true, error: 'blocked: cleared in the fresh start (old list) - not sent' };
  const gate = await checkBeforePm(lead, cfg);          // 1.34.0: right board + right person, read fresh, or nothing
  if (!gate.ok) return gate;
  await hafBusyOn();                                   // side readers wait while HAF sends (1.19)
  try { return await sendDmInner(lead, cfg, { mode }); } finally { await hafBusyOff(); }
}
async function sendDmInner(lead, cfg, { mode = 'send' } = {}) {
  if (mode === 'send') {
    const own = await ownership({ fresh: true }).catch(() => ({ active: true, known: false }));
    if (own.known && !own.active) {
      const why = `refused: ${describeOwner(own)}`;
      await log(`PM to ${lead.author} ${why}`, 'error');
      return { ok: false, blocked: true, error: why };
    }
    const wrongDm = await loginMismatch(cfg);
    if (wrongDm) {
      await log(`PM to ${lead.author} refused: ${wrongDm}`, 'error');
      return { ok: false, blocked: true, error: `refused: ${wrongDm}` };
    }
  }
  // The text you approved on the card, verbatim - not a fresh render of it.
  // Rendering again is how a card showing three Claude-written lines about
  // Facebook group posting became a generic two-line PM on the forum: the
  // lead had changed in between, and the send drew from the lead rather than
  // from what was shown. A render here is the last resort, and says so.
  let body = lead.dmApproved || lead.dm;
  if (!body) {
    body = renderDm(lead, cfg);
    await log(`no saved PM text for "${lead.title}" - writing a fresh one, which may `
      + 'not match what your phone showed', 'error');
  }
  const title = lead.dmTitle || renderDmTitle(lead, cfg);

  // The last gate, and the one that cannot be tapped through. Not part of the
  // configurable compliance rules on purpose: those are yours to tune and can
  // be switched off, and this must not be. It is not an opinion about wording,
  // it is a refusal to send this extension's own interface to a customer -
  // which happened, to a real buyer, because the editor's instructions and the
  // draft shared one Telegram message and a whole-message copy took both.
  // A second lock, inside this copy. The Telegram claim stops two installs
  // racing; this stops one install racing itself - a tap while a send is still
  // in flight, an alarm firing during a manual send, a retry on a slow forum.
  // Sending takes up to a minute, which is a wide window to land a second tap in.
  const fresh = (await getLeads()).find((l) => String(l.threadId) === String(lead.threadId)) || lead;
  if (fresh.pmSending && Date.now() - fresh.pmSending < PM_LOCK_MS) {
    const secs = Math.ceil((PM_LOCK_MS - (Date.now() - fresh.pmSending)) / 1000);
    const why = `already sending this PM - started ${Math.round((Date.now() - fresh.pmSending) / 1000)}s ago`;
    await log(`DM to ${lead.author} held: ${why}`, 'error');
    return { ok: false, blocked: true, error: `${why}. Give it ${secs}s.` };
  }
  if (fresh.pmSent) {
    // Settled between the tap and here - another path got there first.
    return { ok: false, blocked: true, error: 'already sent - not sending it twice' };
  }
  await updateLead(lead.threadId, { pmSending: Date.now() });

  const bot = botTextIn(body) || botTextIn(title);
  if (bot) {
    const why = `refusing to send: the draft still contains my own text ("${bot}"). `
      + 'Tap the grey block to copy just the draft, or press Rewrite drafts on the dashboard.';
    await updateLead(lead.threadId, { pmError: why, pmSending: 0 });
    await log(`DM to ${lead.author} BLOCKED - ${why}`, 'error');
    return { ok: false, blocked: true, error: why };
  }
  let tab;
  try {
    tab = await chrome.tabs.create({ url: dmUrl(lead.author, title), active: mode !== 'send' });
    await waitForTabLoad(tab.id);
    await new Promise((r) => setTimeout(r, 1200 + Math.random() * 2000));

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (dm, m, id) => { globalThis.__HAF_DM__ = dm; globalThis.__HAF_DM_MODE__ = m; globalThis.__HAF_THREAD_ID__ = id; },
      args: [{ author: lead.author, title, body }, mode, String(lead.threadId)]
    });

    const pending = new Promise((resolve) => {
      const timer = setTimeout(() => { done(); resolve({ ok: false, error: 'DM script timed out' }); }, 45000);
      const onMsg = (msg) => {
        if (msg?.type === 'haf-dm-result' && String(msg.threadId) === String(lead.threadId)) { done(); resolve(msg.result); }
      };
      const done = () => { clearTimeout(timer); chrome.runtime.onMessage.removeListener(onMsg); };
      chrome.runtime.onMessage.addListener(onMsg);
    });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/selectors.js', 'src/content-lib.js', 'src/content-dm.js'] });
    let result = await pending;

    // https://www.blackhatworld.com/direct-messages/ is the authority, and it is
    // asked on EVERY send, not only the ones the page failed to confirm. The
    // page can only report what it saw in a tab; the message list is the forum's
    // own record of what exists. Reading it here means "sent" on the dashboard
    // means the same thing as "sent" on BHW - which is the whole point, since
    // the strike-through on the row is what stops a second PM going out.
    let proof = await duplicateCheck(lead);
    // The page gave up (a slow BHW, a timeout) - but the PM may well have gone.
    // A new conversation can take a few seconds to show in the list, so look
    // again before calling it failed: a false "failed" is how a buyer gets two.
    for (let i = 0; !proof.sent && !result.sent && i < 3; i++) {
      await new Promise((r) => setTimeout(r, 8000 + i * 4000));
      proof = await duplicateCheck(lead);
    }
    if (proof.sent) {
      // The list has it. That settles it whatever the tab thought, and the
      // conversation URL comes along so the row can link to it.
      if (!result.sent) await log(`DM to ${lead.author} did go - the page never said so, your message list did`);
      result = { ...result, ok: true, sent: true, dmUrl: proof.url || result.dmUrl || result.movedTo || '' };
      result.provenBy = FOUND_IN_LIST;
    } else if (result.sent) {
      // The tab watched it send but the list has not caught up - a new
      // conversation can take a moment to appear. The tab is good enough
      // evidence on its own, and the hourly check will line the two up.
      result.provenBy = 'the page itself';
    } else if (result.unconfirmed) {
      await log(`DM to ${lead.author}: the page never confirmed it and it is not in your `
        + 'message list either - the tab is left open so you can finish it by hand', 'error');
    }

    if (result.ok && result.sent) {
      await recordDm();
      await updateLead(lead.threadId, {
        pmSent: true, pmSentAt: new Date().toISOString(), dm: body, pmError: '',
        // Records that WE sent it, never who confirmed it. The clearing pass
        // below only takes back flags it set itself (FOUND_IN_LIST), so
        // writing the confirming authority here would make a PM we really
        // sent eligible to be un-marked later if the subject ever drifted.
        pmFrom: 'sent from here', pmUrl: result.dmUrl || '',
        pmMaybe: '', pmMaybeUrl: '', pmSending: 0
      });
      await log(`DM sent → ${lead.author} (confirmed by ${result.provenBy || 'the page'})`);
      setTimeout(() => chrome.tabs.remove(tab.id).catch(() => {}), 3000);
    } else {
      // Every remaining case lands here, including {ok:true, sent:false}, which
      // used to match neither branch: no flag, no error, no log line, and a row
      // that looked untouched for a PM that may well have been sent.
      const why = result.error || 'it did not go through and did not say why';
      await updateLead(lead.threadId, { pmError: why, pmSending: 0 });
      if (result.ok !== false) await log(`DM not confirmed (${lead.author}): ${why}`, 'error');
      else await log(`DM failed (${lead.author}): ${why}`, 'error');
      // Leave the tab open on failure so it can be finished by hand.
      chrome.tabs.update(tab.id, { active: true }).catch(() => {});
    }
    return result;
  } catch (e) {
    // The lock must come off on the way out of every path, or a send that
    // threw leaves the lead unsendable for three minutes with no explanation.
    await updateLead(lead.threadId, { pmSending: 0, pmError: e.message }).catch(() => {});
    return { ok: false, error: e.message };
  }
}

// --------------------------------------------------------------- posting

function waitForTabLoad(tabId, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('tab load timeout')); }, timeoutMs);
    const onUpdated = (id, info) => { if (id === tabId && info.status === 'complete') { cleanup(); resolve(); } };
    const cleanup = () => { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(onUpdated); };
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

/** 1.34.0: the thread reply script is deleted. Kept only so old callers get a plain refusal. */
export async function runInThread(lead) {
  await log(`public reply blocked for "${lead && lead.title}" - public replies are removed`);
  return { ok: false, error: PUBLIC_GONE };
}

// ---------------------------------------------------------------- helpers

/**
 * A real macOS notification. Chrome hands chrome.notifications straight to the
 * system, so these are Notification Centre banners: they stack, they persist,
 * and they arrive over other apps and full screen.
 *
 * One caveat worth knowing, because it looks like a bug: macOS can silence
 * them entirely at System Settings > Notifications > Google Chrome, and while
 * Do Not Disturb or any Focus is on. Nothing in the extension can override
 * that, which is what the test button in Settings is for.
 *
 * `hot` keeps the banner on screen until it is dismissed, rather than letting
 * a good lead slide away after a few seconds.
 */
export async function notify(title, message, { hot = false, id = 'haf-leads' } = {}) {
  return new Promise((resolve) => {
    try {
      chrome.notifications.create(id, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('src/icons/icon128.png'),
        title,
        message: String(message || '').slice(0, 180),
        priority: hot ? 2 : 1,
        requireInteraction: hot,
        buttons: [{ title: 'Open the drafts' }]
      }, (created) => {
        const err = chrome.runtime.lastError;
        if (err) { log(`notification blocked: ${err.message}`, 'error'); resolve({ ok: false, error: err.message }); }
        else resolve({ ok: true, id: created });
      });
    } catch (e) { resolve({ ok: false, error: e.message }); }
  });
}

async function openDashboard() {
  const url = chrome.runtime.getURL('src/dashboard/dashboard.html');
  const [tab] = await chrome.tabs.query({ url });
  if (tab) { chrome.tabs.update(tab.id, { active: true }); chrome.windows.update(tab.windowId, { focused: true }); }
  else chrome.tabs.create({ url });
}

// The banner and its button both go to the drafts: that is the only thing
// anyone wants from it.
chrome.notifications.onClicked.addListener((id) => { chrome.notifications.clear(id); openDashboard(); });
chrome.notifications.onButtonClicked.addListener((id) => { chrome.notifications.clear(id); openDashboard(); });

const onExtMessage = (msg, _sender, sendResponse) => {
  if (!msg?.cmd) return;
  (async () => {
    switch (msg.cmd) {
      case 'poll-now':      sendResponse(await runCheck().catch((e) => ({ error: e.message }))); break;
      case 'sources-now':   sendResponse(await pollSources({ all: !!msg.all }).catch((e) => ({ error: e.message }))); break;
      case 'clear-wall':    await clearWall(); sendResponse({ ok: true }); break;
      case 'lab-run':       sendResponse(await startLab(msg.opts || {})); break;
      case 'studio-run':    sendResponse(await startStudio(msg.opts || {})); break;
      case 'radar-status':  sendResponse(await radarStatus()); break;
      case 'pulse-status': {                         // the Traffic page
        const { samples, cfg: pc, meta } = await getPulse();
        sendResponse({ samples, cfg: pc, meta, tz: zoneOf(await getConfig()) || Intl.DateTimeFormat().resolvedOptions().timeZone, thr: pulse.thresholds(samples), wallUntil: await walled() });
        break;
      }
      case 'pulse-read':    sendResponse(await pulseRead({ force: true })); break;
      case 'pulse-save': {
        const { cfg: pc } = await getPulse();
        await chrome.storage.local.set({ [PULSE_CFG]: { ...pc, ...(typeof msg.on === 'boolean' ? { on: msg.on } : {}), ...(msg.dailyAt != null ? { dailyAt: Math.min(23, Math.max(0, Number(msg.dailyAt) || 9)) } : {}) } });
        sendResponse({ ok: true });
        break;
      }
      case 'radar-run':     alive(() => (msg.family ? runFamily(msg.family, { force: true }) : msg.send ? runBlock(msg.block || 'ads', { force: true }) : runRadar({ send: false }))).catch(() => {}); sendResponse({ started: true }); break;
      case 'radar-send-held': {                      // the Radar page: send one held thread now
        const st = await getRadar(); const cfg = await getConfig(); const rc = await getRadarCfg();
        const c = Object.values(st.held || {}).flat().find((x) => String(x.threadId) === String(msg.threadId));
        if (!c || !cfg.telegramChatId) { sendResponse({ error: 'not found' }); break; }
        const mid = await telegram.sendCard(cfg.telegramChatId, `🔎 <b>Held thread, sent by you</b>\n\n1. <a href="${h(c.url)}">${h(c.title)}</a>\n   ${h(c.section)} · ${c.replyCount || 0} replies`, batchKeyboard([c]));
        const held = Object.fromEntries(Object.entries(st.held || {}).map(([k, v]) => [k, v.filter((x) => String(x.threadId) !== String(msg.threadId))]));
        await saveRadar({ ...markSent({ ...st, held, lastMessageId: mid, cards: { ...(st.cards || {}), ...(mid ? { [String(mid)]: { kind: 'batch', ids: [c.threadId], at: Date.now(), items: { [c.threadId]: c } } } : {}) } }, [c.threadId]) });
        sendResponse(await radarStatus());
        break;
      }
      case 'radar-save': {                           // the Radar page's settings: its own key, HAF settings untouched
        const { [RADAR_CFG]: c = {} } = await chrome.storage.local.get(RADAR_CFG);
        const p = msg.patch || {}, next = { ...c };
        if (typeof p.on === 'boolean') next.on = p.on;
        if (typeof p.briefs === 'boolean') next.briefs = p.briefs;
        if (typeof p.general === 'boolean') next.general = p.general;
        if (typeof p.newWatch === 'boolean') next.newWatch = p.newWatch;
        if (p.newEvery != null) next.newEvery = Math.min(120, Math.max(5, Number(p.newEvery) || 15));
        if (p.everyMinutes != null) next.everyMinutes = Math.min(720, Math.max(30, Number(p.everyMinutes) || 60));
        if (p.perBatch != null) next.perBatch = Math.min(5, Math.max(1, Number(p.perBatch) || 3));
        if (p.dailyTarget != null) next.dailyTarget = Math.min(50, Math.max(1, Number(p.dailyTarget) || 10));
        if (p.words && typeof p.words === 'object') next.words = Object.fromEntries(Object.keys(RADAR_WORDS).filter((k) => Array.isArray(p.words[k])).map((k) => [k, p.words[k].map((w) => String(w).trim().toLowerCase()).filter(Boolean).slice(0, 80)]));
        if (Array.isArray(p.muted)) next.muted = p.muted.map((w) => String(w).trim().toLowerCase()).filter(Boolean).slice(0, 200);
        if (p.families && typeof p.families === 'object') next.families = Object.fromEntries(Object.entries(p.families).filter(([k, v]) => k && Array.isArray(v)).map(([k, v]) => [String(k).toLowerCase().trim(), v.map((w) => String(w).trim().toLowerCase()).filter(Boolean).slice(0, 20)]));
        if (Array.isArray(p.blocks)) next.blocks = p.blocks.filter((b) => b && b.id && Array.isArray(b.boards)).map((b) => ({ id: String(b.id).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20), name: String(b.name || b.id).slice(0, 40), minute: Math.min(59, Math.max(0, Number(b.minute) || 0)), on: b.on !== false, boards: b.boards.filter((x) => x && (x.id || x.slug)).map((x) => ({ ...(x.id ? { id: Number(x.id) } : { slug: String(x.slug).toLowerCase() }), name: String(x.name || x.slug || x.id).slice(0, 40), ...(x.filter ? { filter: String(x.filter) } : {}) })).slice(0, 15) })).slice(0, 8);
        if (p.resetBlocks) delete next.blocks;
        if (Array.isArray(p.fams)) next.fams = p.fams.filter((f) => f && f.id).map((f) => ({ id: String(f.id).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20), ...(f.name ? { name: String(f.name).slice(0, 40) } : {}), ...(f.emoji ? { emoji: String(f.emoji).slice(0, 4) } : {}), ...(f.meaning != null ? { meaning: String(f.meaning).slice(0, 200) } : {}), ...(Array.isArray(f.terms) ? { terms: f.terms.map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 60) } : {}), ...(Array.isArray(f.boards) ? { boards: f.boards.filter((b) => b && b.id).map((b) => ({ id: Number(b.id), name: String(b.name || b.id).slice(0, 40), ...(b.filter ? { filter: 'family' } : {}) })).slice(0, 6) } : {}), pinned: !!f.pinned, on: f.on !== false })).slice(0, 30);
        if (p.resetFams) delete next.fams;
        if (p.familyEvery != null) next.familyEvery = Math.min(120, Math.max(10, Number(p.familyEvery) || 20));
        if (typeof p.familiesOn === 'boolean') next.familiesOn = p.familiesOn;
        if (typeof p.gate === 'boolean') next.gate = p.gate;
        if (p.resetWords) delete next.words;
        await chrome.storage.local.set({ [RADAR_CFG]: next });
        sendResponse(await radarStatus());
        break;
      }
      case 'radar-mark': {                           // the Radar page's row buttons
        let st = await getRadar();
        const id = String(msg.threadId || '');
        if (msg.what === 'replied') st = markReplied(st, id);
        else if (msg.what === 'hidden') st = markHidden(st, id);
        else if (msg.what === 'undo') { const { [id]: _r, ...replied } = st.replied || {}; const { [id]: _c, ...counted } = st.counted || {}; const { [id]: _h, ...hidden } = st.hidden || {}; st = { ...st, replied, counted, hidden }; }
        else if (msg.what === 'count') st = setCount(st, Number(msg.n));
        await setRadar(st);
        sendResponse(await radarStatus());
        break;
      }
      case 'lab-ideas': {                            // 20 long-tail title ideas for one main thread
        try {
          if (await walled()) { sendResponse({ error: 'BlackHatWorld showed a wall recently - try again in a few minutes.' }); break; }
          const url = String(msg.url || '');
          const t = await readThreadTab(url);
          if (!t.title && !t.body) { sendResponse({ error: 'That thread could not be read - check the link and that you are logged in.' }); break; }
          const user = ideasPrompt({ ...t, url }, msg);
          let a = await askClaude(IDEAS_SYSTEM, user, { maxTokens: 5000, timeoutMs: 120000 });
          let r = parseIdeas(a.text); let cost = a.cost || 0;
          if (r.ideas.length < 15) {                  // cut off or short: one tighter retry
            a = await askClaude(IDEAS_SYSTEM, `${user}\n\nReturn ONLY the JSON, all 20 ideas, intent under 10 words each.`, { maxTokens: 5000, timeoutMs: 120000 });
            cost += a.cost || 0;
            const r2 = parseIdeas(a.text); if (r2.ideas.length > r.ideas.length) r = r2;
          }
          if (!r.ideas.length) { sendResponse({ error: 'Claude answered but gave no usable titles. Try again.' }); break; }
          const entry = { at: new Date().toISOString(), url, title: t.title, ...r, cost };
          const { labIdeas = [] } = await chrome.storage.local.get('labIdeas');
          await chrome.storage.local.set({ labIdeas: [entry, ...labIdeas.filter((x) => x.url !== url)].slice(0, 20) });
          await log(`Thread Lab: ${r.ideas.length} long-tail title ideas for "${String(t.title).slice(0, 60)}" ($${cost.toFixed(3)})`);
          sendResponse({ ok: true, ...entry });
        } catch (e) { sendResponse({ error: e.message }); }
        break;
      }
      case 'lab-fill': {                             // read your thread, propose the form
        try {
          if (await walled()) { sendResponse({ error: 'BlackHatWorld showed a wall recently - try again in a few minutes.' }); break; }
          const t = await readThreadTab(String(msg.url || ''));
          if (!t.title && !t.body) { sendResponse({ error: 'Your thread could not be read - check the link and that you are logged in.' }); break; }
          const a = await askClaude(FILL_SYSTEM, `title: ${t.title}\n\npost:\n${String(t.body || '').slice(0, 4000)}`, { maxTokens: 900 });
          sendResponse({ ok: true, ...parseFill(a.text), cost: a.cost, title: t.title });
        } catch (e) { sendResponse({ error: e.message }); }
        break;
      }
      case 'keys-status': {                          // is everything here, and is it travelling?
        const [ai, tg, cfg] = await Promise.all([aiStatus().catch(() => ({})), telegram.status(await getConfig()).catch(() => ({})), getConfig()]);
        const sync = await syncStatus().catch(() => ({ available: false }));
        const synced = await readSynced().catch(() => null);
        sendResponse({ claude: !!ai.configured, claudeSynced: !!ai.mirrored, bot: !!tg.stored, botSynced: !!tg.mirrored,
                       chat: !!cfg.telegramChatId, chatSynced: !!synced?.cfg?.telegramChatId, syncOn: !!sync.available });
        break;
      }
      case 'owner-status':  sendResponse({ ...(await ownership({ fresh: !!msg.fresh }).catch((e) => ({ active: false, known: false, reason: e.message }))), conflictMinutes: await conflictMinutes(), loginMismatch: await loginMismatch(await getConfig()), bhwMe: (await chrome.storage.local.get('bhwMe')).bhwMe || '', boundAccount: (await getConfig()).boundAccount || '' }); break;
      case 'prompt-threads': {
        const list = (await getLeads()).filter((l) => l.kind !== 'thread' && String(l.threadId) !== 'sample')
          .sort((a, b) => new Date(b.postedAt || b.foundAt || 0) - new Date(a.postedAt || a.foundAt || 0)).slice(0, 25)
          .map((l) => ({ threadId: l.threadId, title: l.title, author: l.author, postedAt: l.postedAt || l.foundAt }));
        sendResponse({ list, angles: ANGLES.map(({ id, label, summary }) => ({ id, label, summary })) });
        break;
      }
      case 'prompt-preview':
        sendResponse(await previewPrompts(msg.threadId, msg.variants).catch((e) => ({ error: e.message })));
        break;
      case 'owner-take': {
        const o = await takeOver().catch((e) => ({ error: e.message }));
        if (!o.error) {
          await clearLogOnce('passive');
          const cfgT = await getConfig();
          if (o.inheritAuto != null && o.inheritAuto !== !!cfgT.autoMode) {
            await setConfig(o.inheritAuto ? { autoMode: true, autoModeSince: new Date().toISOString(), nightMode: false } : { autoMode: false });
            await log(`auto mode ${o.inheritAuto ? 'ON' : 'OFF'} - carried over from the previous main system`);
            if (o.inheritAuto) await armAutoBacklog(await getConfig(), { rescreen: false, max: 8 }).catch(() => {});
          }
          await log(`you chose this copy as the MAIN system (auto mode ${(await getConfig()).autoMode ? 'ON' : 'off'})`);
          if (cfgT.telegramChatId) await telegram.say(cfgT.telegramChatId, `🖥 This ${o.me?.os === 'win' ? 'Windows server' : o.me?.os === 'mac' ? 'MacBook' : 'machine'} is now the MAIN system. Auto mode: ${(await getConfig()).autoMode ? 'ON' : 'OFF'}${o.inheritAuto != null ? ' (carried over)' : ''}.`).catch(() => {});
        }
        sendResponse(o);
        break;
      }
      case 'sources-status': {                       // the dashboard's Other sources view
        const cfg = await getConfig();
        sendResponse({ sources: sourcesOf(cfg), words: watchWordsOf(cfg).map((w) => ({ word: w.word, enabled: w.enabled, bumpAlerts: w.bumpAlerts })),
                       index: await indexStats(), bank: await bankStats() });
        break;
      }
      case 'draft-reply':                            // ✍️ from the dashboard: Claude drafts the public reply, you post it
        sendResponse(await draftThreadReply(msg.threadId, { force: !!msg.force }).catch((e) => ({ error: e.message })));
        break;
      case 'save-answer': {                          // 💾 from the dashboard: your answer, kept on the lead and its card
        const cfg = await getConfig();
        const lead = (await getLeads()).find((l) => String(l.threadId) === String(msg.threadId));
        if (!lead) { sendResponse({ error: 'That lead is not in the table.' }); break; }
        const body = String(msg.draft || '').trim();
        const patch = { draft: body, draftApproved: body, draftEdited: true, lint: lintDraft(body, cfg.compliance) };
        const fresh = { ...lead, ...patch };
        fresh.card = fresh.kind === 'thread' ? buildThreadCard(fresh) : buildCard(fresh);
        await updateLead(lead.threadId, { ...patch, card: fresh.card });
        const mid = lead.tgCards?.['public reply'];
        const card = mid && cfg.telegramChatId ? await telegram.editIntoCard(cfg.telegramChatId, mid, fresh, 'reply', cfg).catch(() => false) : false;
        sendResponse({ ok: true, card });
        break;
      }
      case 'tg-material': {                          // 📋 from the dashboard
        const cfg = await getConfig();
        const lead = (await getLeads()).find((l) => String(l.threadId) === String(msg.threadId));
        if (!lead) { sendResponse({ error: 'That lead is not in the table.' }); break; }
        if (!cfg.telegramChatId) { sendResponse({ error: 'No Telegram chat id saved.' }); break; }
        sendResponse(await sendMaterial(lead, cfg).then((r) => ({ ok: true, sent: r.sent, replies: r.replies, matches: r.matches })).catch((e) => ({ error: e.message })));
        break;
      }
      case 'load-forum': {                           // the last N days of a watched forum into the queue
        sendResponse(await loadForum(await getConfig(), msg.label || '', msg.days || 2).catch((e) => ({ error: e.message })));
        break;
      }
      case 'seed-bank': {                            // fill the answer bank from a watched forum
        const cfg = await getConfig();
        await seedForum(cfg, msg.label || '').catch((e) => log(`seed: ${e.message}`, 'error'));
        sendResponse({ ok: true, ...(await bankStats()) });
        break;
      }
      case 'approvals-now': sendResponse(await pollApprovals().then(() => ({ ok: true })).catch((e) => ({ error: e.message }))); break;
      case 'reschedule':    await scheduleAlarms(await getConfig()); sendResponse({ ok: true }); break;
      case 'staged':        sendResponse(await getStaged()); break;
      // Deliberately pollFeed, not runCheck: re-finding two days of threads is
      // for the table, not for your phone. Anything genuinely new among them
      // still reaches Telegram on the next ordinary check.
      case 'backfill':      await clearSeen(); sendResponse(await pollFeed().catch((e) => ({ error: e.message }))); break;
      case 'post-direct': sendResponse({ ok: false, blocked: true, error: PUBLIC_GONE }); break;   // 1.34.0
      case 'mark': {                                 // ✅ posted by hand / ⏭ skip, from the dashboard
        const cfg = await getConfig();
        const was = (await getLeads()).find((l) => String(l.threadId) === String(msg.threadId));
        if (msg.status === 'POSTED' && was?.status !== 'POSTED') await recordPost();
        const staged = (await getStaged())[msg.threadId];
        // Drop the bookkeeping either way, but only close the tab if the
        // watcher opened it. Closing a tab you opened yourself, a second after
        // filling it, is what "Open filled" used to do to itself.
        if (staged) {
          if (staged.by !== 'you') chrome.tabs.remove(staged.tabId).catch(() => {});
          await setStaged(msg.threadId, null);
        }
        await updateLead(msg.threadId, { status: msg.status, staged: false, error: '' });
        if (cfg.webhookUrl) await reportResult(cfg, msg.threadId, msg.status, msg.detail || '').catch((e) => log(`sheet update failed: ${e.message}`, 'error'));
        sendResponse({ ok: true });
        break;
      }
      case 'deep-backfill': {                        // walk N listing pages into the database
        sendResponse(await deepBackfill(msg.opts || {}).catch((e) => ({ error: e.message })));
        break;
      }
      case 'reply-landed': {                         // the content script saw the post appear
        await replyLanded(msg.threadId, msg.postUrl, 'seen in the tab');
        sendResponse({ ok: true });
        break;
      }
      case 'fill-days': {                            // cover N whole days, however many pages that takes
        sendResponse(await fillDays(msg.days || 7).catch((e) => ({ error: e.message })));
        break;
      }
      case 'regen': sendResponse(await rebuildDrafts({ withAi: true })); break;
      case 'batch-track-services': {                // Settings / service-threads page: paste links, read titles live
        const cfg = await getConfig();
        sendResponse(await batchTrackServiceThreads(cfg, msg.text || '').catch((e) => ({ error: e.message })));
        break;
      }
      case 'bump-idea': {                            // service-threads page: "Get idea", no Telegram involved
        sendResponse(bumpIdeaFor(await getConfig(), msg.label));
        break;
      }
      case 'mark-bumped-thread': {                   // service-threads page: "Mark bumped"
        sendResponse(await markBumped(await getConfig(), msg.label));
        break;
      }
      case 'untrack-service-thread': {                // service-threads page: "Untrack"
        sendResponse(await untrackServiceThread(await getConfig(), msg.label));
        break;
      }
      case 'fill-thread': sendResponse({ ok: false, blocked: true, error: PUBLIC_GONE }); break;   // 1.34.0
      case 'send-dm': {                              // ✉️ Send PM now, or just fill the page
        const cfg = await getConfig();
        const mode = msg.mode || 'send';
        // Only an actual send is rate limited. Opening the page with the text
        // typed in sends nothing to the forum, so there is nothing to space
        // out, and blocking it only stops you preparing the next one.
        if (mode === 'send') {
          const gate = await checkDmLimit(cfg);
          if (!gate.ok) { sendResponse({ ok: false, error: gate.reason }); break; }
        }
        sendResponse(await sendDm(msg.lead, cfg, { mode }));
        break;
      }
      case 'mark-pm': {                              // ✅ sent, or copied to send by hand
        const lead = (await getLeads()).find((l) => String(l.threadId) === String(msg.threadId));
        await updateLead(msg.threadId, { pmSent: true, pmSentAt: new Date().toISOString() });
        // However it left, it counts against the daily cap. Marking one that
        // was already marked must not count it twice.
        if (!lead?.pmSent) await recordDm();
        sendResponse({ ok: true });
        break;
      }
      case 'unmark': {                               // ↩︎ a copy that was not meant as a post
        const lead = (await getLeads()).find((l) => String(l.threadId) === String(msg.threadId));
        await updateLead(msg.threadId, { status: 'SENT', error: '', postUrl: '' });
        if (lead?.status === 'POSTED') await unrecordPost();
        sendResponse({ ok: true });
        break;
      }
      case 'unmark-pm': {
        const lead = (await getLeads()).find((l) => String(l.threadId) === String(msg.threadId));
        await updateLead(msg.threadId, { pmSent: false, pmSentAt: '', pmError: '' });
        if (lead?.pmSent) await unrecordDm();
        sendResponse({ ok: true });
        break;
      }
      case 'sync': {                                 // pull the Sheet into the local database
        const cfg = await getConfig();
        sendResponse(await fetchRecent(cfg).then(async (rows) => ({ ok: true, merged: await mergeLeads(rows) }))
          .catch((e) => ({ error: /unknown action/.test(e.message) ? 'Update the Apps Script code to enable Sync (needs the "recent" action).' : e.message })));
        break;
      }
      case 'defaults':      sendResponse(DEFAULT_CONFIG); break;
      // Claude lives in the extension: key, spend and limits are all local.
      case 'ai-status':   sendResponse(await aiStatus()); break;
      case 'hunt-view':     sendResponse(await huntView()); break;
      case 'hunt-now':      alive(() => huntTick({ force: true })).catch(() => {}); sendResponse({ started: true }); break;
      case 'hunt-mark':     sendResponse(await huntMark(String(msg.id), msg.status)); break;
      case 'hunt-next':     sendResponse(await huntNextPicks()); break;
      case 'hunt-search':   sendResponse(await huntSearch(msg.q, msg.days)); break;
      case 'hunt-save': {                            // Hunt page settings: on/off, focus categories, gems, summary
        const patch = {};
        for (const k of ['huntOn', 'huntGems', 'huntSummary']) if (typeof msg[k] === 'boolean') patch[k] = msg[k];
        if (Array.isArray(msg.huntFocus)) patch.huntFocus = msg.huntFocus.filter((x) => hunt.ALL_CATEGORIES.some((c) => c.id === x));
        await setConfig(patch);
        sendResponse({ ok: true });
        break;
      }
      case 'mobile-status': sendResponse(await mobileStatus()); break;
      case 'mobile-save': {                          // on / off, or a new link (the old one stops working)
        if (typeof msg.on === 'boolean') await chrome.storage.local.set({ mobileOn: msg.on });
        if (msg.newKey) await chrome.storage.local.set({ mobileKey: newMobileKey() });
        if (msg.on !== false) await mobileTick({ force: true }).catch(() => {});
        sendResponse(await mobileStatus());
        break;
      }
      case 'mobile-now':    sendResponse(await mobileTick({ force: true }).catch((e) => ({ error: e.message }))); break;
      case 'ai-save-key': sendResponse(await saveKey(msg.key).catch((e) => ({ error: e.message }))); break;
      case 'ai-clear-key':sendResponse(await clearKey()); break;
      case 'ai-budget':   sendResponse(await setBudget(msg.budget).catch((e) => ({ error: e.message }))); break;
      case 'ai-model':    sendResponse(await setModel(msg.model).catch((e) => ({ error: e.message }))); break;
      case 'ai-enabled':  sendResponse(await setEnabled(msg.on)); break;
      case 'ai-test':     sendResponse(await testCall(await getConfig()).catch((e) => ({ ok: false, error: e.message }))); break;
      case 'ai-reveal':   sendResponse({ key: await revealKey() }); break;
      case 'ai-credits':  sendResponse(await addCredits(msg.amount).catch((e) => ({ error: e.message }))); break;
      case 'ai-reset-spend': sendResponse(await resetSpend()); break;
      case 'factory-reset': {
        const r = await factoryReset();
        await scheduleAlarms(await getConfig());
        await log(`settings and database cleared; Claude key ${r.keyKept ? 'kept' : 'not found'}`);
        sendResponse(r);
        break;
      }
      case 'tg-status':   sendResponse(await telegram.status(await getConfig())); break;
      case 'tg-save-token': {
        try {
          await telegram.setToken(msg.token);
          sendResponse(await telegram.status(await getConfig()));
        } catch (e) { sendResponse({ error: e.message }); }
        break;
      }
      case 'tg-clear-token': await telegram.clearToken(); sendResponse(await telegram.status(await getConfig())); break;
      case 'tg-test':     sendResponse(await telegram.test(await getConfig()).catch((e) => ({ error: e.message }))); break;
      case 'tg-sample': {                            // a full example, end to end
        const cfg = await getConfig();
        // Built through the real pipeline - the same matcher, templates,
        // closes, compliance linter and card a genuine thread goes through -
        // so what arrives is exactly what a real lead will look like, not a
        // hand-written mock that could look right while the real one is broken.
        const sample = sampleThread();
        const m = matchLead(sample, cfg) || unscored(sample);
        const { specifics: ai } = await specificsFor([m], cfg).catch(() => ({ specifics: {} }));
        const lead = enrich(m, cfg, 'SENT', ai[m.threadId]);

        const done = [];
        sendResponse(await telegram
          .sendLead(lead, { ...cfg, telegramEnabled: true }, { onPart: (n, e) => !e && done.push(n) })
          .then(() => ({ ok: true, sent: done, usedClaude: !!ai[m.threadId] }))
          .catch((e) => ({ error: e.message, sent: done, usedClaude: !!ai[m.threadId] })));
        break;
      }
      case 'tg-selftest': {                          // the whole chain, end to end
        const cfg = await getConfig();
        const out = await telegram.diagnose(cfg).catch((e) => ({ ok: false, checks: [['✗', e.message]] }));

        // What version is actually running, and whether a pull is waiting to
        // be picked up - "is it up to date" is half the question.
        const running = chrome.runtime.getManifest().version;
        let onDisk = running;
        try { onDisk = (await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json()).version; }
        catch { /* reported as unknown below */ }
        out.checks.unshift(onDisk === running
          ? ['✓', `Running v${running}, which is what is in the folder.`]
          : ['!', `Running v${running} but v${onDisk} is in the folder - it reloads within a minute, or press More → Install update.`]);

        // Is the tap poller actually armed?
        const alarm = await chrome.alarms.get('telegram-taps').catch(() => null);
        out.checks.push(cfg.telegramApprovals && alarm
          ? ['✓', `Checking for your taps every ${Math.max(30, Number(cfg.telegramPollSeconds) || 30)}s.`]
          : cfg.telegramApprovals
            ? ['✗', 'Approvals are on but the checker is not running. Press Save on this page to arm it.']
            : ['!', 'Approval buttons are off, so nothing will have buttons to tap.']);

        // Did the checker actually run recently? An armed alarm only means it
        // is scheduled; on a machine nobody touches, Chrome can be closed, the
        // session logged off or the worker killed mid-job, and the alarm looks
        // exactly the same. This is the fact that tells the difference.
        const hb = await tapsHeartbeat();
        const ageS = hb ? Math.round((Date.now() - hb.at) / 1000) : 0;
        const expect = Math.max(30, Number(cfg.telegramPollSeconds) || 30);
        out.checks.push(!hb
          ? ['✗', 'The tap checker has never run on this install. Chrome has to be open and this '
              + 'extension switched on for a tap to reach it.']
          : ageS <= expect * 3
            ? ['✓', `The tap checker last ran ${ageS}s ago (${hb.note || 'ok'}).`]
            : ['✗', `The tap checker last ran ${ageS >= 120 ? Math.round(ageS / 60) + ' minutes' : ageS + ' seconds'} ago, `
                + `but it should run every ${expect}s. Chrome was probably closed, the machine asleep, or the `
                + 'Windows session logged off. Taps only work while Chrome is actually running.']);

        if (out.ok) {
          try {
            await telegram.selfTest(cfg);
            out.checks.push(['✓', 'Test message sent. Tap the button on your phone to finish the test.']);
            out.awaitingTap = true;
          } catch (e) { out.ok = false; out.checks.push(['✗', `Could not send the test message: ${e.message}`]); }
        }
        const { tgSelfTestAt } = await chrome.storage.local.get('tgSelfTestAt');
        out.lastTapAt = tgSelfTestAt || 0;
        sendResponse(out);
        break;
      }
      case 'tg-selftest-seen': {                     // has the test button been tapped yet
        const { tgSelfTestAt } = await chrome.storage.local.get('tgSelfTestAt');
        sendResponse({ at: tgSelfTestAt || 0 });
        break;
      }
      case 'tg-unhook': {                            // hand the bot back from the webhook
        sendResponse(await telegram.removeWebhook()
          .then(async (r) => { if (r.gone) await log('removed the webhook from the Telegram bot'); return r; })
          .catch((e) => ({ error: e.message })));
        break;
      }
      case 'tg-findchat': {                          // read your own chat id off the bot
        sendResponse(await telegram.findChatId().catch((e) => ({ error: e.message })));
        break;
      }
      case 'tg-check': {                             // why is nothing arriving
        sendResponse(await telegram.diagnose(await getConfig()).catch((e) => ({ ok: false, checks: [['✗', e.message]] })));
        break;
      }
      case 'tg-taps': {                              // check for taps right now
        sendResponse(await pollTaps().catch((e) => ({ error: e.message })));
        break;
      }
      case 'tg-send': {                              // send one lead by hand
        const cfg = await getConfig();
        const lead = (await getLeads()).find((l) => String(l.threadId) === String(msg.threadId));
        if (!lead) { sendResponse({ error: 'lead not found' }); break; }
        const done = [];
        sendResponse(await telegram
          .sendLead(lead, { ...cfg, telegramEnabled: true }, { onPart: (n, e) => !e && done.push(n) })
          .then(async (r) => {
            // Remember the card, so replying to it on the phone finds this lead.
            if (r?.ids && Object.keys(r.ids).length) await stampCards(lead.threadId, r.ids, { tgSentAt: lead.tgSentAt || new Date().toISOString() });
            return { ok: true, sent: done };
          })
          .catch((e) => ({ error: e.message, sent: done })));
        break;
      }
      case 'test-alert': {                           // prove the banner and the sound work
        const cfg = await getConfig();
        const sound = await playSound({ ...cfg, soundEnabled: true }, cfg.soundHot);
        const banner = await notify('🔥 2 new HAF threads · 14 pts',
          'Looking for Bulk GMB Listings', { hot: true, id: 'haf-test' });
        sendResponse({ sound, banner });
        break;
      }
      case 'play-sound': {                           // the Play button in Settings
        const cfg = await getConfig();
        sendResponse(await playSound({ ...cfg, soundEnabled: true }, msg.sound));
        break;
      }
      case 'seed-status':   sendResponse(await seedStatus().catch((e) => ({ error: e.message }))); break;
      case 'sync-status':
        sendResponse(await syncStatus()
          .then((r) => ({ ...r, extensionId: chrome.runtime.id }))
          .catch((e) => ({ error: e.message })));
        break;
      case 'seed-apply':
        sendResponse(await applySeed({ force: msg.force !== false })
          .then((r) => ({ ...r, file: SEED_FILE }))
          .catch((e) => ({ error: e.message })));
        break;
      case 'sync-pms':      sendResponse(await syncSentPms({ pages: msg.pages || 1 }).catch((e) => ({ error: e.message }))); break;
      case 'next-check': {
        // chrome.alarms holds the real schedule, so ask it rather than adding
        // an interval to a remembered time and drifting away from the truth.
        const cfg = await getConfig();
        const alarm = await chrome.alarms.get(FEED_ALARM).catch(() => null);
        const { lastPollAt } = await chrome.storage.local.get('lastPollAt');
        sendResponse({
          enabled: !!cfg.enabled,
          at: alarm?.scheduledTime || 0,
          lastAt: lastPollAt || 0,
          everyMinutes: cfg.pollMinutes,
          jitterSeconds: cfg.jitterSeconds || 0
        });
        break;
      }
      case 'check-update':  sendResponse(await checkForUpdate()); break;
      case 'backup-status': {
        const synced = await readSynced();
        sendResponse({ at: synced?.at || 0, keys: synced ? Object.keys(synced.cfg).length : 0 });
        break;
      }
      case 'backup-now':    sendResponse(await pushConfig(await getConfig())); break;
      case 'backup-export': sendResponse(await exportAll({ secrets: !!msg.secrets })); break;
      case 'backup-import': {
        const r = await importAll(msg.data);
        if (r.ok) { await scheduleAlarms(await getConfig()); await log(`imported ${r.settings} setting(s) from a backup file`); }
        sendResponse(r);
        break;
      }
      default:
        // Almost always a version skew rather than a bug: the pages reload the
        // moment you open them, the service worker only reloads on its own
        // timer, so a button added in this update can reach a worker from the
        // last one. "unknown command" gave no way to work that out.
        sendResponse({ error: `this copy of the extension does not know "${msg.cmd}". `
          + `The background worker is still running v${chrome.runtime.getManifest().version} while this page `
          + `is newer. Press More → Install update on the dashboard, or give it a minute to reload itself, `
          + `then try again.` });
    }
  })();
  return true;
};
chrome.runtime.onMessage.addListener(onExtMessage);
globalThis.__onMessage = onExtMessage;
