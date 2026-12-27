// 1.31.3: one line per version - sent to Telegram after an update lands ("✅ updated 1.31.2 -> 1.31.3").
// Add the new version's line here with every release.
export const CHANGES = {
  '1.36.6': '💳 New ping group: high-risk payment threads (payment processor / gateway, high risk, merchant account, prohibited) - new and bumped, list only. ping payment shows just these.',
  '1.36.5': 'Search finds more: besides threads STARTED in your days, it now also reads 2 pages of BHW\'s newest posts and adds older threads with the word in the title that got new replies (🔄 Active again). Example: iptv gave 1 thread, now also the older iptv threads with replies this week.',
  '1.36.4': 'new: button numbers no longer cut off - short names like Casino 1/3 (1 new for you / 3 in all); "next" read time shows the real 15 min.',
  '1.36.3': 'Cleaner lists: a thread you were already shown is not listed again - only a count ("5 already shown"); buttons show how many are new for you. new / topic lists no longer show Hire a Freelancer or Want to Buy threads - those come as their own cards.',
  '1.36.2': 'Pinned shortcuts updated: 📡 ping commands at the top, cool off added. Nothing else changed.',
  '1.36.1': '📡 ping: a fresh read of BHW\'s newest threads (if none in the last 10 min), then casino / peptides / SEO buyers / 👀 watch threads, new and bumped, from the last hour. ping casino (or peptide, seo, replica, any word) = that one only, last 24 h. ping today / yesterday / 6h = the saved list, no BHW page. New: 🔎 SEO buyers (need seo, looking for seo, seo service, hire seo...) and 👀 Watch (learning): cloak, replica - to see what others do, never a lead or PM. Shortcuts pinned again. List only - nothing is sent to anyone; HAF is unchanged.',
  '1.36.0': '🔔 Niche pings for NEW and BUMPED threads: casino, gambling, igaming, betting, sportsbook, peptide, sarms. The new-threads read is now every 15 min (one What\'s new page, which already shows bumped threads - no extra BHW page). One Telegram message per read, grouped like 🎰 Casino (2) · 🧪 Peptides (1). Each thread is pinged once, never again. Not pinged: a starter bumping their own thread, Hire a Freelancer / Want to Buy threads (they have their own cards), the same title twice. ✗ hides a thread for good. The 3-a-day keyword search is off. List only - nothing is sent to anyone. HAF reading and PMs are unchanged.',
  '1.35.1': 'Fix: new and new today now answer from the new-threads database (all threads saved in the last 24 h). Before, an older command caught them and read only 2 pages since your last new - so it showed far fewer threads than BHW really had.',
  '1.35.0': '🎯 Hidden buyers: people asking for a service, a price or a recommendation in ordinary threads (not Hire a Freelancer / Want to Buy). The new-threads database is now read every hour, and BHW is searched 3 times a day (9 AM, 2 PM, 8 PM, 4 pages each). A Telegram message each hour when new ones are found, and the top 10 at 9 PM. Send buyers today or buyers yesterday any time. List only - nothing is sent to them; you decide who to contact.',
  '1.34.0': 'Public replies are removed from the code (not just switched off): nothing can type into a BHW thread again. Before every PM the thread page is opened again and must say Hire a Freelancer or Want to Buy, started by the same person the PM goes to - and the PM page To box must hold exactly that one name. If the thread page cannot be opened: no PM, you are told on Telegram, and auto mode switches off until you send auto on. Fresh start: every old lead still waiting is cleared once on this update - none of them will ever get a PM, even from an old card. The hold from 1.33.2 stays on.',
  '1.33.2': '🧊 Everything is on hold now: no BHW reading, no PMs (HAF and Want to Buy too), no tabs, auto mode off - until you send auto on. Also a stricter screen: a PM (and its card) only when the post asks for paid work - need / looking for / hiring / budget / pay / PM me. Questions, advice and discussions posted on Hire a Freelancer are skipped quietly. Want to Buy posts count as buyers.',
  '1.33.1': 'Public replies are off: nothing is typed into BHW threads any more (BHW was keeping it as a saved draft on your account), and Telegram gets only the HAF DM - no public reply text, no Post Public buttons, no 🔥 public-reply alerts.',
  '1.33.0': 'New threads database: BHW\'s newest list is read every 3 hours (only what came in since the last read) and kept for 7 days. Send new, new 12 hours, new today, new yesterday or new casino today - a quick top-up, then Buyers / Generic / All and topic buttons (Casino, Peptides, PBN, SEO, Ads, Crypto). A ping comes at once for alert words (casino, peptide, gambling, igaming): new words, new add, new drop. If BHW\'s check stops a read, the next one continues from the page it stopped on. Pinned shortcuts: shorter, only what you use.',
  '1.32.10': 'Clearer buttons: 🆕 New (not shown to you before), 💼 HAF (Hire a Freelancer + Want to Buy), All - short enough to read in full. More pages: a search by day reads up to 10 pages (stops when those days run out), a plain word up to 5.',
  '1.32.9': 'Pinned code words updated: search by day (peptide today, yesterday, friday, 3d, 20 dec, 18-21 dec, since 19 dec) and the New / HAF / All buttons. The new list is sent and pinned once.',
  '1.32.8': 'Search by day: send a word with today, yesterday, a weekday, 3d, a date (20 dec, 20/12) or dates (18-21 dec) and only threads from those days come back. The summary now shows New to you / HAF / All counts, each a button for its list.',
  '1.32.7': 'One BHW tab: every page now opens inside one BHW tab that stays open, moving from page to page like a link click, instead of a new tab for every link. Fewer check pages, and lighter on the server.',
  '1.32.6': 'Search any time: your searches are never blocked (no more "send it again in 53 min"). PMs and the inbox check never wait, so no false "could not send" alerts. HAF and Want to Buy step back after you search.',
  '1.32.5': 'Fewer BHW checks: one limit of 24 pages an hour for everything, 40+ s between pages, HAF every 6 min, Want to Buy every 30 min, and after a check it waits 15/30/60/120 min instead of knocking every 10 min. Status shows checks today.',
  '1.32.4': 'Fewer captchas: the old question search is gone (sentences use the new search), old background readers off, inbox read as a real page.',
  '1.32.3': 'Links are back in every list (the new "<1/day" broke them).',
  '1.32.2': 'Search looks in thread titles, so every result has its reply count (no more "replies ?"); <1/day instead of 0/day.',
  '1.32.1': 'The code words are sent and pinned only when their text changes (they were re-sent on every restart).',
  '1.32.0': '"keywords": 10 niche categories + Buyer phrases, tap a category for its 10 keywords, tap a keyword to search it.',
  '1.31.3': 'Telegram tells you after every update: the version and what changed.',
  '1.31.2': 'Lists keep every link; pages, replies a day, growth since last look and 🔥 going hot; only the newest guide stays pinned.',
  '1.31.1': '"new" reads up to 10 pages and stops at what you already got; 15 request pages an hour.',
  '1.31.0': '"new" = newest threads counted by topic with buttons; today/stats use your local date.',
  '1.30.0': 'Keyword search: counts first, then Buyers / Services / Questions / Low replies lists with links and NEW / (n).',
  '1.29.3': 'BHW check: 10-minute re-checks, nothing reads during a pause, check tab kept for your tick.',
  '1.29.2': 'Much lighter background reading: HAF every 3 min and the WTB board; everything else on request.'
};
const parts = (v) => String(v || '0').split('.').map((n) => parseInt(n, 10) || 0);
export function newer(a, b) { const x = parts(a), y = parts(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; }
/** The Telegram text for an update from -> to (every version in between, newest first, max 5). */
export function updateText(from, to) {
  const lines = Object.keys(CHANGES).filter((v) => newer(v, from || '0') && !newer(v, to)).sort((a, b) => (newer(a, b) ? -1 : 1)).slice(0, 5).map((v) => `• ${v}: ${CHANGES[v]}`);
  return `✅ HAF Watcher updated${from ? ` ${from} →` : ' to'} ${to}${lines.length ? `\n\nWhat's new:\n${lines.join('\n')}` : ''}`;
}
