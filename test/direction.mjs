// design_direction on real briefs: product type, variety, contrast, options; and the 2.3 craft rules in lint
import { designDirection, lintDesign } from '../src/design.js';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const cases = [
  ['antigravityskills.org homepage: directory of tested agent skills for Antigravity and Claude Code, developers', 'directory'],
  ['AI personalized song gift with the recipient name, wedding and birthday', 'gift-creative'],
  ['turn a still photo into a short video with AI', 'ai-tool'],
  ['free tool that converts a photo into an STL file for 3D printing', 'ai-tool'],
  ['invoice generator for freelancers, free', 'ai-tool'],
  ['Abitur Mathe exam practice with step by step solutions', 'education'],
  ['34a Sachkundepruefung practice questions for security guards', 'education'],
  ['freecell solitaire card game online', 'board-puzzle'],
  ['mahjong solitaire', 'board-puzzle'],
  ['bubble shooter', 'game'],
  ['library of real ad creatives for marketers', 'directory'],
  ['GTA 6 characters and voice actors fan site', 'fan-site'],
  ['Gutschein coupon deals site for German shoppers', 'deals'],
  ['VPN review affiliate comparison site', 'comparison-review'],
  ['landing page for a free remote MCP server for developers', 'developer-tool'],
  ['SaaS analytics dashboard for marketing teams', 'saas-dashboard'],
  ['在线数独游戏', 'board-puzzle'],
];
for (const [b, want] of cases) {
  const d = designDirection({ product: b });
  ok(d.preset === want && d.preset_matched, `${b} -> ${d.preset} (want ${want})`);
  for (let v = 1; v <= 3; v++) {
    const x = designDirection({ product: b, variant: v });
    for (const mode of ['light', 'dark']) for (const c of x.palette[mode].contrast_checks) if ('aa_text' in c) ok(c.aa_text, `${b} v${v} ${mode} ${c.fg}/${c.bg} ${c.ratio}`);
  }
}
// no substring accidents: "adexamples" is not an exam, "careers" is not care
ok(designDirection({ product: 'adexamples' }).preset === 'general', 'adexamples alone is not education');
const none = designDirection({ product: 'something new' });
ok(!none.preset_matched && none.preset === 'general' && /domain/.test(none.hint), 'unknown brief gets a neutral direction and a hint');
ok(designDirection({ product: 'something new', domain: 'directory' }).preset === 'directory', 'domain override');
const a = designDirection({ product: 'photo to video generator' }), b = designDirection({ product: 'photo to video generator', variant: 2 });
ok(a.palette.light.tokens.primary !== b.palette.light.tokens.primary && a.typography.display !== b.typography.display, 'variant changes colour and type');
ok(a.alternatives.length === 2 && a.alternatives.some(x => x.variant === 2 && x.primary === b.palette.light.tokens.primary), 'alternatives match the variants');
ok(designDirection({ product: 'photo to video generator' }).palette_name === a.palette_name, 'same brief, same answer');
const k = designDirection({ product: 'a blog', existing_fonts: 'Inter, Georgia' });
ok(k.typography.display === 'Inter' && k.typography.body === 'Georgia' && /--font-body:"Georgia"/.test(k.css_variables), 'existing fonts are kept');
ok(designDirection({ product: 'sudoku' }).typography.google_fonts_url === null && /--font-display:system-ui,sans-serif/.test(designDirection({ product: 'sudoku' }).css_variables), 'system fonts are not quoted or loaded');
ok(/PingFang/.test(designDirection({ product: '在线数独游戏' }).css_variables), 'CJK fallback stack');
ok(/German/.test(designDirection({ product: 'Gutschein deals' }).language_notes), 'German notes');
ok(designDirection({ product: 'pricing page for an invoicing app' }).page_type === 'pricing', 'page type from brief');
ok(designDirection({ product: 'x directory', page_type: 'detail' }).sections[0].startsWith('Name'), 'page type override');
// lint 2.3 craft rules: warnings and tips, never errors
const doc = (css, body = '<h1>x</h1>') => `<!doctype html><html lang="en"><head><title>t</title><meta name="viewport" content="width=device-width"><style>${css}</style></head><body><main>${body}</main></body></html>`;
const rules = r => r.findings.map(f => f.rule);
const bad = lintDesign({ html: doc('body{font-size:13px;line-height:1.1;letter-spacing:0.1em}.t{background:linear-gradient(90deg,#00f,#f0f);-webkit-background-clip:text}.c{border-left:4px solid #f60}.s{background:repeating-linear-gradient(45deg,#eee 0 2px,#fff 2px 4px)}.m{transition:transform .3s cubic-bezier(.68,-0.55,.27,1.55)}p{text-align:justify}', '<h1>x</h1><img alt="a" width="1" height="1">') });
for (const r of ['body-text-small', 'tight-leading', 'wide-tracking', 'tell-gradient-text', 'tell-side-stripe', 'tell-stripes', 'bounce-easing', 'justified-text', 'broken-image']) ok(rules(bad).includes(r), 'catches ' + r);
ok(bad.counts.error === 0, 'craft rules are not errors: ' + bad.counts.error);
const fine = lintDesign({ html: doc('body{font-size:16px;line-height:1.5}blockquote{border-left:4px solid #999}.label{letter-spacing:.1em;text-transform:uppercase}.d{border-left:1px solid #ddd}.m{transition:transform .2s cubic-bezier(.2,.7,.2,1)}', '<h1>x</h1><img src="a.png" alt="a" width="1" height="1"><img data-src="b.png" alt="b" width="1" height="1">') });
ok(!rules(fine).some(r => /body-text|leading|tracking|stripe|bounce|broken/.test(r)), 'no false alarms: ' + rules(fine));
// 2.3.1, from the homepage redesign: overridden fonts, small controls, color count
const over = lintDesign({ html: doc(':root{font-family:Inter,sans-serif}body{font-family:Georgia,serif}.btn{height:26px}') });
ok(rules(over).includes('font-overridden') && over.findings.find(f => f.rule === 'font-overridden').message.includes('inter'), 'overridden page font');
ok(rules(over).includes('tap-target'), 'small control');
const same = lintDesign({ html: doc('html{font-family:Inter}body{font-family:Inter}h1{font-family:Georgia}.btn{height:44px}') });
ok(!rules(same).some(r => r === 'font-overridden' || r === 'tap-target'), 'one page font is fine: ' + rules(same));
const kept = lintDesign({ html: doc('html{font-family:Inter}body{font-family:Georgia}.ui{font-family:Inter}') });
ok(!rules(kept).includes('font-overridden'), 'a font still used elsewhere is not lost');
const tokens = lintDesign({ html: doc(':root{' + Array.from({ length: 60 }, (_, i) => `--c${i}:#${(100000 + i * 997).toString(16).slice(0, 6).padStart(6, '0')}`).join(';') + '}body{color:#111}') });
ok(!rules(tokens).includes('too-many-colors'), 'unused tokens are not painted colors');
console.log(`direction pass ${pass} fail ${fail}`);
if (fail) process.exitCode = 1;
