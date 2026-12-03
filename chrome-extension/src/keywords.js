// 1.32: "keywords" - 10 niche categories + Buyer phrases, 10 keywords each. Categories first; tap one for its
// keywords; tap a keyword to run the normal search for it. Showing the buttons reads no BHW pages.
export const CLUSTERS = [
  { id: 'casino', label: '🎰 Casino / iGaming', words: ['casino', 'gambling', 'igaming', 'sportsbook', 'betting', 'slots', 'poker', 'sweepstakes', 'crypto casino', 'casino affiliate'] },
  { id: 'forex', label: '💱 Forex / Crypto', words: ['forex', 'trading signals', 'prop firm', 'crypto', 'bitcoin', 'airdrop', 'memecoin', 'defi', 'copy trading', 'crypto exchange'] },
  { id: 'pbn', label: '🔗 PBN / Links', words: ['pbn', 'backlinks', 'expired domains', 'link building', 'niche edits', 'tier 2', '301 redirect', 'aged domains', 'link insertion', 'high DA links'] },
  { id: 'guest', label: '✍️ Guest posts / Outreach', words: ['guest post', 'outreach', 'blogger outreach', 'sponsored post', 'press release', 'digital PR', 'HARO', 'link exchange', 'content placement', 'editorial links'] },
  { id: 'seo', label: '📈 SEO services', words: ['local seo', 'gmb', 'google maps ranking', 'technical seo', 'seo audit', 'keyword research', 'ai seo', 'aeo', 'indexing', 'core update'] },
  { id: 'ads', label: '📣 Ads / PPC', words: ['google ads', 'facebook ads', 'tiktok ads', 'media buying', 'ad account', 'agency account', 'native ads', 'push traffic', 'bing ads', 'ppc management'] },
  { id: 'cpa', label: '💰 Affiliate / CPA', words: ['cpa', 'affiliate marketing', 'nutra', 'dating offers', 'lead gen', 'pay per call', 'email marketing', 'smartlinks', 'offer wall', 'sweepstakes offers'] },
  { id: 'health', label: '💊 Health / Peptides', words: ['peptides', 'supplements', 'sarms', 'weight loss', 'glp-1', 'keto', 'cbd', 'nootropics', 'telehealth', 'skincare'] },
  { id: 'social', label: '📱 Social / Traffic', words: ['instagram growth', 'tiktok growth', 'youtube views', 'reddit marketing', 'telegram channel', 'twitter x', 'onlyfans marketing', 'ugc', 'influencer', 'pinterest traffic'] },
  { id: 'web', label: '🌐 Web / Content / AI', words: ['website development', 'wordpress', 'content writing', 'ai content', 'copywriting', 'landing page', 'shopify', 'app development', 'chatbot', 'automation'] },
  { id: 'buyer', label: '🛒 Buyer phrases', words: ['looking for', 'need help', 'hiring', 'wtb', 'who can', 'budget', 'paying', 'recommend', 'quote', 'urgent'] }
];
export const clusterOf = (id) => CLUSTERS.find((c) => c.id === id) || null;
const pairs = (btns) => { const rows = []; for (let i = 0; i < btns.length; i += 2) rows.push(btns.slice(i, i + 2)); return rows; };
export const categoriesText = () => '🗂 <b>Keywords</b> - pick a category. Showing these reads nothing from BHW; tapping a keyword runs the search (3 pages).';
export const categoriesKeyboard = () => ({ inline_keyboard: pairs(CLUSTERS.map((c) => ({ text: c.label, callback_data: `kc:${c.id}` }))) });
export const clusterText = (c) => `${c.label} - pick a keyword to search BHW for it:`;
export function clusterKeyboard(c) {
  const rows = pairs(c.words.map((w, i) => ({ text: w, callback_data: `ks:${c.id}.${i}` })));
  rows.push([{ text: '⬅️ All categories', callback_data: 'kc:all' }]);
  return { inline_keyboard: rows };
}
/** "ks:pbn.3" -> "niche edits" */
export function wordOf(ref) { const [id, i] = String(ref || '').split('.'); const c = clusterOf(id); return c ? c.words[Number(i)] || '' : ''; }
