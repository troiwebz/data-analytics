// 1.33.2 (owner 22 Dec): the stricter screen. A PM (and its Telegram card) only for a post that asks someone to DO
// paid work. Questions, advice requests and discussions posted on Hire a Freelancer are skipped quietly.
// Plain rules, no Claude call: the words a buyer uses, then the shapes a question/discussion has.

const HIRE = new RegExp([
  '\\[\\s*(?:hiring|wth|wtb|hire|paid|job)\\s*\\]', '\\bhiring\\b', '\\bto hire\\b', '\\bhire (?:a|an|someone|some|me|you|experienced|reliable|skilled)\\b',
  '\\bneed(?:ed|s|ing)?\\b(?! (?:advice|help understanding|your (?:opinion|advice|thoughts)|suggestions?|tips?|ideas?)\\b)',
  '\\blooking (?:for|to hire|to pay)\\b', '\\bseeking\\b', '\\brequired?\\b', '\\bwanted\\b', '\\bsearching for\\b',
  '\\bwant (?:someone|somebody|a|an) (?:to|who|that|for|expert|developer|writer|designer|freelancer|agency|provider|seo)',
  '\\bbudget\\b', '\\bwilling to pay\\b', '\\bwill pay\\b', '\\bpaying\\b', '\\bpaid (?:task|job|work|gig|project)\\b',
  '\\$\\s?\\d', '\\b\\d+\\s?(?:usd|dollars?|\\$)\\b', '\\bper (?:article|post|link|hour|month|day|video|word)\\b',
  '\\b(?:pm|dm|message|contact) me\\b', '\\bsend (?:me )?(?:your )?(?:offers?|quotes?|portfolio|samples?|rates?|prices?)\\b',
  '\\b(?:can|could) (?:someone|anyone|somebody|you) (?:do|make|build|create|write|set ?up|fix|design|develop|run|manage|handle|rank)\\b',
  '\\bwho can (?:do|make|build|create|write|set ?up|fix|design|develop|run|manage|handle|rank)\\b',
  '\\bquotes?\\b', '\\blong[- ]term\\b', '\\bongoing (?:work|project|job)\\b'
].join('|'), 'i');

// A role named as the subject of a job title: "SEO expert", "WordPress developer needed".
const ROLE = /\b(?:expert|developer|dev|writer|designer|editor|virtual assistant|\bva\b|specialist|freelancer|agency|coder|programmer|marketer|manager|consultant)s?\b/i;
// Advice / discussion shapes: these win when no hire words are present.
const ASK = /\b(?:what(?:'s| is| are)?|how (?:do|can|to|does|are|is)|why|which|is it|does (?:anyone|it)|anyone (?:know|tried|use|using|else)|any (?:tips|advice|ideas|suggestions)|thoughts on|opinions? on|share your|let'?s discuss|discussion|case study|my experience|i (?:made|earned|tried|learned))\b/i;

/** May this lead get a PM / a card? '' = yes, otherwise the reason it was skipped. */
export function notAJob(lead) {
  if (!lead) return 'no lead';
  if (/want to buy/i.test(String(lead.forum || lead.sourceLabel || '')) || lead.board === 'WTB') return '';   // a buying board: every post is a buyer
  if (lead.aiSpecifics && String(lead.aiSpecifics.pm || '').toLowerCase() === 'no') return `Claude screened it out${lead.aiSpecifics.why ? `: ${lead.aiSpecifics.why}` : ''}`;
  const title = String(lead.title || '');
  const body = String(lead.body || lead.snippet || '').slice(0, 1500);
  const text = `${title}\n${body}`;
  if (HIRE.test(text)) return '';
  if (ROLE.test(title) && !/\?/.test(title) && !ASK.test(title)) return '';
  if (ASK.test(text) || /\?/.test(title)) return 'a question or discussion, not a paid job';
  return 'no sign of a paid job in the post (no need / hiring / budget / pay)';
}

// ------------------------------------------------------------------ 1.34.0 (owner 22 Dec)
// Only two boards may ever lead to a PM: Hire a Freelancer (node 76) and Want to Buy (node 92).
// The board is read from the thread page (breadcrumb / node key) - every BHW link starts /seo/,
// so the address says nothing. A board we could not read is NOT allowed: it waits.
const OK_NODES = ['76', '92'];
const OK_FORUM = /hire a freelancer|want to buy/i;

/** '' when the lead's board is HAF or WTB, otherwise why not (including "unknown"). Pure. */
export function boardVerdict(lead) {
  if (!lead) return 'no thread';
  if (lead.kind === 'thread') return 'not a Hire a Freelancer / Want to Buy thread';
  const node = String(lead.forumNode || '').trim();
  const forum = String(lead.forum || '').trim();
  if (OK_NODES.includes(node) || OK_FORUM.test(forum)) return '';
  if (!node && !forum) return 'board unknown - the thread page was not opened';
  return `board is "${forum || `node ${node}`}" - only Hire a Freelancer and Want to Buy get a PM`;
}

const nameOf = (s) => String(s || '').trim().replace(/^@/, '').toLowerCase();

/**
 * The last check before a PM, on the thread page read fresh at that moment. Pure.
 *   { ok:true }                      - right board, right person: the PM may go
 *   { hold:true, why }               - the page could not be read / checked: wait and warn
 *   { block:true, why }              - wrong board or wrong person: never send
 */
export function pmGateVerdict(lead, page) {
  if (!lead || !String(lead.author || '').trim()) return { block: true, why: 'no PM recipient on this lead' };
  if (!page || page.error || page.blocked) return { hold: true, why: `could not open the thread page${page && (page.error || page.blocked) ? ` (${page.error || page.blocked})` : ''}` };
  const node = String(page.forumNode || '').trim();
  const forum = String(page.forum || '').trim();
  if (!node && !forum) return { hold: true, why: 'opened the thread page but could not see which board it is on' };
  if (!(OK_NODES.includes(node) || OK_FORUM.test(forum))) return { block: true, why: `the thread is on "${forum || `node ${node}`}", not Hire a Freelancer / Want to Buy` };
  const starter = nameOf(page.starter || page.firstAuthor);
  if (!starter) return { hold: true, why: 'opened the thread page but could not see who started the thread' };
  if (starter !== nameOf(lead.author)) return { block: true, why: `the thread was started by ${page.starter || page.firstAuthor}, but the PM is addressed to ${lead.author}` };
  return { ok: true, board: forum || node, starter: page.starter || page.firstAuthor };
}

/** The recipient box on the PM page must hold exactly this one person. Pure (used by content-dm.js's twin and tests). */
export function recipientIsExactly(value, author) {
  const names = String(value || '').split(/[,;\n]/).map(nameOf).filter(Boolean);
  return names.length === 1 && names[0] === nameOf(author);
}
