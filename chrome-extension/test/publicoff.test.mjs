// 1.33.1 (owner 22 Dec): only PMs (Hire a Freelancer + Want to Buy) - no public reply typed, posted or shown.
import * as auto from '../src/auto.js';
import { keyboard } from '../src/telegram.js';
import { DEFAULT_CONFIG } from '../src/config.js';
let fails = 0;
const ok = (name, cond, got) => { console.log(`${cond ? '  ok' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + JSON.stringify(got)}`); if (!cond) fails++; };
const cfg = { ...DEFAULT_CONFIG, telegramApprovals: true };
ok('1.34.0: no switch exists to turn public replies or the board check back on', !('publicOff' in cfg) && !('hafOnly' in cfg));
ok('Hire a Freelancer thread: PM allowed', !auto.notHaf({ forum: 'Hire a Freelancer' }, cfg));
ok('Want to Buy thread: PM allowed', !auto.notHaf({ forum: 'Want To Buy' }, cfg));
ok('Black Hat SEO thread: no PM', auto.notHaf({ forum: 'Black Hat SEO' }, cfg));
ok('Making Money thread: no PM', auto.notHaf({ forum: 'Making Money' }, cfg));
ok('a watched-forum thread: no PM', auto.notHaf({ kind: 'thread' }, cfg));
ok('auto mode refuses a non-HAF board', /only Hire a Freelancer/.test(auto.blockedReason({ forum: 'Black Hat SEO', author: 'x', dm: 'hi', body: 'b' }, cfg) || ''));
const kb = keyboard({ threadId: '123', author: 'a' }, 'PM', cfg);
const texts = kb.inline_keyboard.flat().map((b) => b.text);
ok('the card has no Post Public / Edit Post buttons', !texts.some((t) => /Public|Edit Post/.test(t)), texts);
ok('the card still has Post DM Now and Edit DM', texts.includes('✉️ Post DM Now') && texts.includes('✏️ Edit DM'), texts);

// 1.33.2 stricter screen
const { notAJob } = await import('../src/intent.js');
const job = (title, body = '') => !notAJob({ title, body });
ok('advice question: no PM', !job('What is currently working well for client acquisition', 'Can anyone tell me what is currently working well for client acquisition?'));
ok('"my interest have changed": no PM', !job('my interest have chnaged a lot now!', 'Over the years my interests changed.'));
ok('a title with no job in it: no PM', !job('The SEO Task Everyone Skips'));
ok('"How do I rank faster?": no PM', !job('How do I rank faster?'));
ok('"Need advice on backlinks?": no PM', !job('Need advice on backlinks?'));
ok('"Need SEO expert" + budget: PM', job('Need SEO expert for local business', 'Budget $500'));
ok('"Looking for a WordPress developer": PM', job('Looking for a WordPress developer'));
ok('"[Hiring] Content writers": PM', job('[Hiring] Content writers', '$10 per article'));
ok('"Trustpilot review removal" / who can do this: PM', job('Trustpilot review removal', 'Who can do this? Pay well'));
ok('Want to Buy: always a buyer', !notAJob({ title: 'anything', forum: 'Want To Buy' }));
ok('Claude said no: no PM', !!notAJob({ title: 'Need SEO expert', aiSpecifics: { pm: 'no' } }));
ok('auto mode refuses a question on HAF', /not a paid job/.test(auto.blockedReason({ forum: 'Hire a Freelancer', title: 'How do I rank faster?', author: 'x', dm: 'hi', body: 'b' }, cfg) || ''));
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(0);
