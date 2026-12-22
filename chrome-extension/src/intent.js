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
