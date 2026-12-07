// writing_direction and lint_article
import { writingDirection, lintArticle, markdownToHtml } from '../src/writing.js';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const rules = r => r.findings.map(f => f.rule);

const d = writingDirection({ topic: 'how to install a skill in one click', keywords: ['install claude skills', 'cursor skills'] });
ok(d.article_type === 'how-to' && !d.ready_to_write && d.evidence_needed.length, 'how-to without evidence is not ready');
ok(d.outline.some(o => o.h2.includes('install claude skills')) && !JSON.stringify(d.outline).includes('{k}'), 'outline carries the keyword');
ok(d.image_plan.items.length >= 3 && d.hook_options.length === 3, 'images and hooks');
const e = writingDirection({ topic: 'We redesigned our homepage', evidence: ['before screenshot', 'score 95', 'the font advice was rejected'], internal_links: [{ url: '/a', title: 'A' }] });
ok(e.article_type === 'case-study' && e.ready_to_write && e.internal_link_plan[0].url === '/a', 'case study with evidence is ready');
ok(writingDirection({}).error, 'topic required');

const weak = `# Our new feature\n\n- point one\n- point two\n\nIn this article we will delve into the ever-evolving landscape of tools, which is a game-changer for everyone.\n\n## Introduction\n\n${'It is a thing that helps people do things in a nice way. '.repeat(30)}\n\n## Conclusion\n\nIn conclusion it is seamless. [TODO number]`;
const w = lintArticle({ markdown: weak, keywords: ['design mcp'] });
for (const r of ['hook-buried', 'hook-meta', 'no-images', 'no-first-hand', 'keyword-title', 'generic-headings', 'wall-of-text', 'ai-phrases', 'placeholder']) ok(rules(w).includes(r), 'weak draft: ' + r);
ok(w.score < 30, 'weak draft scores low: ' + w.score);

const para = 'We tested it on our own site and the score moved from 61 to 95 in 12 minutes. ';
const good = `# Design MCP test: our score went from 61 to 95\n\nOur homepage scored 61. One design MCP pass later it scored 95, and you can repeat it in 12 minutes.\n\n![homepage before the design MCP test](before.png)\n\nUpdated 2026-12-07. See the [tool](/mcp), the [skills](/skills) and the [guide](/guide).\n\n## Design MCP setup\n\n${para.repeat(4)}\n\n![settings](a.png)\n\n## Design MCP results\n\n| step | score |\n|---|---|\n| before | 61 |\n| after | 95 |\n\n${para.repeat(3)}\n\n![result](b.png)\n\n## What the design MCP missed\n\n1. We found the button 4200px down.\n2. We measured it in a browser.\n\n${para.repeat(3)}`;
const g = lintArticle({ markdown: good, keywords: ['design mcp'] });
ok(g.counts.error === 0 && g.counts.warn <= 1 && g.score >= 90, 'good draft passes: ' + g.score + ' ' + rules(g));
ok(g.ruler.sections === 3 && g.ruler.with_own_material === 3, 'ruler ' + JSON.stringify(g.ruler));

const zh = lintArticle({ markdown: '# 一键安装怎么做\n\n本文将深度解析在当今智能时代如何赋能开发者，值得注意的是它助力每个人。\n\n' + '这是一个很好的功能，可以帮助大家完成很多事情。'.repeat(20), keywords: ['一键安装'] });
ok(rules(zh).includes('ai-phrases') && rules(zh).includes('hook-meta') && !rules(zh).includes('keyword-title'), 'Chinese: ' + rules(zh));
ok(/<table>[\s\S]*<td>x<\/td>/.test(markdownToHtml('| x |\n|---|\n| y |')), 'markdown table');
// a page: navigation and footer are not the article, relative links count as internal
const page = `<html><head><title>Install guide</title><meta name="description" content="d"></head><body><nav><img src="logo.png">${'<a href="/n">n</a>'.repeat(9)}</nav><article><h1>Install guide</h1><p>We installed it in 3 seconds and it worked on 2026-12-07, here is what you will see.</p><p>${para.repeat(2)}</p></article></body></html>`;
const p = lintArticle({ html: page });
ok(p.stats.images === 0 && p.stats.internal_links === 0 && rules(p).includes('no-images'), 'page chrome ignored ' + JSON.stringify(p.stats));
ok(lintArticle({ markdown: 'hi' }).error && lintArticle({}).error, 'empty input rejected');
const claims = lintArticle({ markdown: '# Speed\n\n' + 'You save 40 minutes and 70% of the cost with 3 clicks on 12 pages and 9 sites. '.repeat(6) });
ok(rules(claims).includes('numbers-unsourced') && !rules(g).includes('numbers-unsourced'), 'unsourced numbers');
console.log(`writing pass ${pass} fail ${fail}`);
if (fail) process.exitCode = 1;
