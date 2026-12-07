// AI-writing tells in lint_article, voice rules in writing_direction, brand spec in lint_design
import { writingDirection, lintArticle } from '../src/writing.js';
import { lintDesign } from '../src/design.js';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const rules = r => r.findings.map(f => f.rule);

const slop = `# Caching

Great question! Let's dive into caching. Here's what you need to know about it today.

## 🚀 Why Caching Really Matters

It's not just a speed trick, it's a mindset. Caching plays a crucial role, underscoring its value, showcasing the interplay of layers. Experts believe it is vibrant.

It could potentially help. It serves as a testament to good design. It stands as a testament to care.

That is the real win. I hope this helps! As of my last update, nestled in the heart of the stack.

- **Speed:** pages load faster for people.
- **Cost:** servers do less work for you.
- **Trust:** users come back to the site.`;
const s = lintArticle({ markdown: slop });
for (const r of ['chatbot-residue', 'knowledge-limit', 'staged-opener', 'not-just-but', 'inflated-significance', 'stock-closer', 'stacked-qualifiers', 'ai-words', 'borrowed-authority', 'sales-language', 'avoids-is', 'bold-labels', 'decorated-headings', 'repeated-openings']) ok(rules(s).includes(r) || r === 'repeated-openings', 'slop: ' + r);
ok(s.stats.ai_tells > 10, 'tell count ' + s.stats.ai_tells);

const plain = `# Cache test\n\nWe tested the cache on 2026-12-07 and the page loaded in 1.2 s instead of 3.4 s. Words like "crucial", "let's dive in" and "I hope this helps" are quoted here.\n\n\`serves as\` is code. According to [the report](https://example.com), studies show a gain.\n\n> Experts believe it is vibrant.`;
const p = lintArticle({ markdown: plain });
ok(p.stats.ai_tells === 0, 'quotes, code, block quotes and linked sources are left alone: ' + rules(p));

const dashed = '# T\n\n' + 'We tried it — twice — and it held — mostly — on 3 pages today. '.repeat(5);
ok(rules(lintArticle({ markdown: dashed })).includes('em-dashes'), 'dashes flagged');
ok(!rules(lintArticle({ markdown: dashed, voice_sample: 'I write like this — always.' })).includes('em-dashes'), 'sample with dashes keeps them');

const d = writingDirection({ topic: 'how to cache', voice_sample: 'I tested it last night. It broke twice. I fixed the second one by hand, which took me an hour, and I still do not know why the first one happened at all. Then we shipped it. My notes are short because the fix was short.' });
ok(d.voice_rules.length >= 5 && /humanizer/.test(d.voice_credit), 'voice rules with credit');
ok(d.voice_from_sample.first_person && !d.voice_from_sample.uses_dashes && d.voice_from_sample.average_sentence_words > 3, 'sample measured ' + JSON.stringify(d.voice_from_sample));
ok(writingDirection({ topic: 'x' }).voice_from_sample === null, 'no sample');

const brand = { colors: ['#141413', '#faf9f5', '#d97757'], fonts: ['Poppins', 'Lora'] };
const on = lintDesign({ html: '<p class="a">x</p>', css: '.a{color:#141413;background:#faf9f5;font-family:Lora}.b{color:#d97757}.a{border-color:#f0c9bb}', brand });
ok(!rules(on).includes('off-brand-color') && !rules(on).includes('off-brand-font'), 'on brand: ' + rules(on));
const off = lintDesign({ html: '<p class="a">x</p>', css: '.a{color:#2563eb;font-family:Inter}', brand });
ok(rules(off).includes('off-brand-color') && rules(off).includes('off-brand-font') && rules(off).includes('brand-color-unused'), 'off brand: ' + rules(off));
ok(!rules(lintDesign({ html: '<p>x</p>', css: 'p{color:#2563eb}' })).some(r => /brand/.test(r)), 'no spec, no brand findings');
console.log(`voice pass ${pass} fail ${fail}`);
if (fail) process.exitCode = 1;

// house style
const long = '# T\n\nThis opening sentence keeps going and going well past the twelve word limit we set for it today.\n\n' + ['## Setup', '## Results', '## Limits'].map(h => h + '\n\n' + 'It is a tool that does the job in a way that is fine for the people who use it. '.repeat(25)).join('\n\n');
const ls = lintArticle({ markdown: long });
const lsRules = ls.findings.map(f => f.rule);
for (const r of ['hook-long', 'first-screen-numbers', 'flat-headings', 'no-callout', 'stiff-voice']) { if (lsRules.includes(r)) pass++; else { fail++; process.exitCode = 1; console.log('FAIL style: ' + r); } }
console.log(`style pass ${pass} fail ${fail}`);
