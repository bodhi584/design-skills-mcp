// Writing tools for the Design Skills MCP: writing_direction (plan before writing) and lint_article (check a draft).
// Plain JS, no dependencies. lint_article is a static check: it finds missing proof and weak habits, it cannot judge truth.

const CJK = /[一-鿿぀-ヿ가-힯]/;
const units = s => { const cjk = (s.match(/[一-鿿぀-ヿ가-힯]/g) || []).length; const words = (s.replace(/[一-鿿぀-ヿ가-힯]/g, " ").match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) || []).length; return words + Math.round(cjk / 1.7); };
const lc = s => String(s || "").toLowerCase();
const list = v => (Array.isArray(v) ? v : String(v || "").split(/[,\n;，；]/)).map(s => String(s).trim()).filter(Boolean);

// ---------- direction ----------
const TYPES = {
  "how-to": { re: /\bhow to\b|\binstall\b|\bset ?up\b|\bguide\b|\btutorial\b|\bworks?\b|怎么|如何|教程|安装/,
    titles: ["How to {k}: {result} in {n} steps", "{k}: what the button/step actually does", "{k} without {pain}"],
    hooks: ["question", "answer", "result"],
    outline: [["The short answer", "2-3 sentences a reader could copy: what to do and what they get.", "The finished result"], ["{k}: step by step", "Numbered steps. Say where to click, how long it takes and what you should see.", "One screenshot per step that matters"], ["What happens behind it", "The file, request or setting involved, shown not described.", "The real file or dialog"], ["When it goes wrong", "Failures you actually hit, with the message and the fix.", "The error as it appeared"], ["{k} compared with doing it by hand", "A table: time, steps, risk, what you control.", null]] },
  "case-study": { re: /\bwe\b|\bour\b|case study|redesign|rebuilt|rewrote|experiment|results?\b|实测|改版|复盘|我们/,
    titles: ["We {did} with {k}: what changed", "{k} on a real {thing}: before and after", "What {k} found that {other} missed"],
    hooks: ["result", "surprise", "problem"],
    outline: [["Before: what was wrong", "The starting state with a screenshot and one measurable fact.", "Before screenshot"], ["What we did with {k}", "Inputs exactly as used (prompt, settings, version) so a reader can repeat it.", "The tool's real output"], ["After: what changed", "Side by side, with numbers measured the same way both times.", "Before and after pair"], ["What did not work", "Advice we rejected, things the tool missed, what we did by hand.", "An example of the miss"], ["What you can copy", "A short checklist for the reader's own project.", null]] },
  comparison: { re: /\bvs\b|versus|compare|comparison|alternative|\bbest\b|对比|区别|哪个/,
    titles: ["{a} vs {b}: which one to use for {job}", "Best {k} in {year}: tested on {thing}", "{k} alternatives, by what you need"],
    hooks: ["answer", "surprise", "result"],
    outline: [["Which one to pick", "The verdict first, by reader type.", null], ["{k} comparison table", "Your own measured rows, with the test date.", null], ["How we tested", "Same input for each, versions, date.", "The test input"], ["Each option: output and limits", "The real output of each, one good and one bad point.", "One output per option"], ["Who should not use any of these", "Honest limits.", null]] },
  explainer: { re: /./,
    titles: ["What is {k}? Answer, example, limits", "{k} explained with a real example", "{k}: what it does and when to skip it"],
    hooks: ["answer", "question", "surprise"],
    outline: [["What {k} is", "One-sentence definition, then one concrete example.", "The thing itself"], ["{k} in use", "A real run with input and output.", "Screenshot of the run"], ["When to use it, when not", "A short table.", null], ["How to try it", "The shortest path, with a link to your tool.", "The first screen of your tool"]] },
};
const HOOKS = {
  question: ["Open on the pain-point question, then answer it", "Tired of [the specific chore or failure]? [The fix], and here is what we saw when we tried it."],
  result: ["Open on the outcome", "Our {thing} went from [before number] to [after number] after [one action]. Here is exactly what we changed."],
  problem: ["Open on the reader's moment", "You [did the obvious thing] and got [the specific bad result]. That is the step this article removes."],
  surprise: ["Open on what contradicts expectation", "[Tool or habit] said everything was fine: [score]. Then we found [the thing it missed]."],
  answer: ["Open on the answer", "{k} is [what it is or does], and it takes [time or cost]. The one catch: [catch]."],
};

export function writingDirection(args = {}) {
  const topic = String(args.topic || "").trim();
  if (!topic) return { error: "Describe the article in `topic`, e.g. 'how our one-click skill install works'." };
  const keywords = list(args.keywords), k = keywords[0] || topic;
  const audience = String(args.audience || "").trim() || null;
  const type = TYPES[args.article_type] ? args.article_type : Object.keys(TYPES).find(t => TYPES[t].re.test(lc(topic)));
  const T = TYPES[type], year = new Date().getFullYear();
  const evidence = list(args.evidence);
  const links = (Array.isArray(args.internal_links) ? args.internal_links : list(args.internal_links)).map(l => typeof l === "string" ? { url: l } : l).filter(l => l && l.url).slice(0, 12);
  const fill = s => s.replace(/\{k\}/g, k).replace(/\{year\}/g, year);
  const outline = T.outline.map(([h2, put, image], i) => ({ h2: fill(h2), keyword: keywords.length > 1 ? keywords[(i % (keywords.length - 1)) + 1] : k, put_here: fill(put), image }));
  const missing = [];
  if (!evidence.length) missing.push("No first-hand material listed. Collect it before writing: a screenshot of your own run, one number you measured (with date and method), and one thing that failed or surprised you.");
  else {
    if (!evidence.some(e => /screenshot|image|photo|video|截图|图/i.test(e))) missing.push("A screenshot or output image of your own.");
    if (!evidence.some(e => /\d/.test(e))) missing.push("A number you measured, with how and when.");
    if (!evidence.some(e => /fail|wrong|miss|not |reject|error|bug|失败|没|错|坑/i.test(e))) missing.push("One thing that did not work. Readers trust the article that admits it.");
  }
  return {
    topic, article_type: type, audience, primary_keyword: k, ready_to_write: missing.length === 0, evidence_needed: missing,
    title_options: T.titles.map(fill),
    title_rules: "Under 60 characters, primary keyword near the start and in the H1. The first clause is the hook: a contrast, a number or a surprise. A concrete result or number only if you have it. Fill every {slot}; delete the option if you cannot.",
    hook_options: T.hooks.map(h => ({ style: HOOKS[h][0], pattern: fill(HOOKS[h][1]) })),
    first_screen: ["Set the headline heavy and large (uppercase with CSS text-transform suits a short one).", "First sentence: 12 words or fewer, readable on its own. Keep the next ones short.", "Show 3 or 4 big number blocks, using only numbers measured in this article.", "Hook in the first sentence: a result, a moment or the answer. No greeting, no 'in this article', no summary box before it.", "The answer within the first three sentences, with a specific fact.", "One image of the real thing before the first scroll ends.", args.product_url ? `A link to ${args.product_url} right after the first paragraph.` : "If you have a tool page for this, link it right after the first paragraph."],
    outline,
    faq: [`What does ${k} actually do?`, `Is ${k} free?`, `${k}: what can go wrong?`],
    image_plan: { minimum: 3, items: outline.filter(o => o.image).map(o => ({ under: o.h2, show: o.image })), rules: ["At least two are your own dated screenshots or results.", "Your own screenshots or outputs, not stock art or generated decoration.", "Crop to the thing being discussed so it is readable on a 390px screen.", "alt says what the image shows; a caption says what to notice."] },
    keyword_plan: { primary: k, secondary: keywords.slice(1), rules: ["Primary keyword in the title, the H1 and the first 100 words.", "Each secondary keyword gets the H2, FAQ question or paragraph that really answers it.", "No phrase more than about once per 150 words."] },
    internal_link_plan: links.length ? links.map((l, i) => ({ url: l.url, anchor: l.title || "(the page's main keyword)", place: i === 0 ? "after the first paragraph" : outline[Math.min(i, outline.length - 1)].h2 })) : "Link 3 or more related pages of your own from inside sentences, with the target's keyword as anchor text. Pass internal_links to get placements.",
    voice_rules: VOICE_RULES, voice_from_sample: voiceFromSample(args.voice_sample), voice_credit: VOICE_CREDIT,
    structure_rules: ["Every subheading pairs a search word with a hook: a number, a question or a twist.", "Every 2-3 screens, one large callout: a turn in the story or your own mistake, owned up to.", "One idea per sentence. Say we and you, use contractions, write the way you would tell a colleague: what you tried, what you got, what you made of it.", "Date every measurement and say plainly what you did not test.", "Short paragraphs (1-3 sentences). Something to look at (image, table, list, code) at least every 250 words.", "At least one table or numbered list.", "Show the update date and who tested it.", "Every number says where it comes from: how and when you measured it, or a linked source.", "Write like a friendly blogger, prove like a researcher: plain words, each term explained the first time.", "Show it (screenshot, real output, real file) instead of describing it.", "End on what the reader should do next, not on a summary."],
    avoid: ["Inventing numbers, users or quotes", "Claiming a test you did not run", "Opening with 'In today's fast-paced world' or 'In this article we will'", "Headings like 'Introduction', 'Conclusion', 'How it works'", "'It's not just X, it's Y', 'delve', 'seamless', 'game-changer'", "Announcing the point, forced groups of three, chat leftovers", "Rewriting other people's pages"],
    next_steps: ["Gather what evidence_needed lists, then write to the outline.", "Run lint_article on the draft (markdown or HTML, with the same keywords) and fix every error.", "Read it aloud once; cut every sentence a reader would skip."],
  };
}

// ---------- voice: structural AI-writing tells ----------
// Pattern list adapted from the "humanizer" agent skill (github.com/blader/humanizer, MIT, (c) 2025 Siqi Chen), which draws on
// Wikipedia's "Signs of AI writing". Rules and wording here are our own; see THIRD_PARTY_NOTICES.md.
const VOICE_CREDIT = "AI-writing patterns adapted from the MIT-licensed humanizer skill (github.com/blader/humanizer).";
const TELLS = [
  // [rule, severity, severity when seen once, regex, message, fix]
  ["chatbot-residue", "error", "error", /\b(i hope this helps|great question[!,.]|certainly!|of course!|you'?re absolutely right|would you like me to|let me know if you(?:'d| would) like|as an ai(?: language model)?)|希望(?:这)?对[你您]有(?:所)?帮助|如果[你您]需要我/gi, "Chat leftovers in the article", "Delete the greeting, praise or offer; keep only the content."],
  ["knowledge-limit", "error", "error", /\b(as of my (?:last|knowledge)|my (?:last )?training (?:data|update|cut-?off)|based on (?:the )?available information|not (?:widely|publicly) (?:documented|disclosed)|specific details (?:are|remain) (?:limited|scarce))\b|截至我的(?:知识|训练)/gi, "Disclaimer about what the writer does not know", "Find the fact and cite it, say the source does not give it, or cut the sentence."],
  ["staged-opener", "warn", "warn", /\b(let'?s (?:dive in(?:to)?|explore|break (?:this|it) down|take a (?:closer )?look)|here'?s what you need to know|without further ado|here'?s the thing|let'?s be honest|real talk|the real question is|at (?:its|the) core|what really matters)\b|话不多说|让我们(?:来)?看看|划重点|说白了/gi, "Announces the point instead of making it", "Delete the run-up and state the point."],
  ["inflated-significance", "warn", "warn", /\b(stands? as a testament|plays? an? (?:key|crucial|vital|pivotal) role|(?:pivotal|defining|watershed) moment|setting the stage for|indelible mark|enduring legacy|the future (?:looks|is) bright|exciting times (?:lie )?ahead|a step in the right direction)\b|具有(?:重要|里程碑)意义|未来可期|拭目以待/gi, "Ordinary facts dressed up as turning points", "Keep the fact, drop the claim about its importance."],
  ["stock-closer", "warn", "warn", /\b(that(?:'s| is) the (?:real )?(?:win|magic|difference|beauty of it)|that distinction matters|read that again|let that sink in)\b|这(?:才)?是(?:关键|重点)所在/gi, "A closing line that only asks the reader to pause", "Cut it, or replace it with a new fact."],
  ["stacked-qualifiers", "warn", "warn", /\b(could (?:potentially|possibly)|might (?:potentially|possibly|arguably)|may (?:potentially|possibly)|potentially possibly|it could be argued that)\b/gi, "Stacked hedges", "Keep one hedge, and only where there is real doubt."],
  ["ing-tail", "warn", "tip", /,\s+(?:highlighting|underscoring|emphasizing|showcasing|reflecting|symbolizing|fostering|cultivating|solidifying)\b/gi, "-ing tail bolted onto a fact to sound deeper", "End the sentence at the fact, or say what actually follows from it."],
  ["ai-words", "warn", "tip", /\b(crucial|pivotal|underscor(?:es?|ed|ing)|vibrant|showcas(?:es?|ed|ing)|meticulous(?:ly)?|intricate|intricacies|interplay|garner(?:s|ed)?|bolster(?:s|ed)?|additionally|(?:the|today'?s|evolving|competitive|digital) (?:[a-z]+ )?landscape)\b/gi, "Words models overuse", "Use the plain word, or drop it."],
  ["sales-language", "warn", "tip", /\b(nestled|breathtaking|in the heart of|must-(?:visit|have)|diverse array|rich (?:tapestry|heritage)|world-class|best-in-class)\b/gi, "Reads like an advertisement", "State what the thing is and one number about it."],
  ["avoids-is", "tip", "tip", /\b(serves as|stands as|functions as|boasts)\b/gi, "Long verbs where 'is' or 'has' would do", "Write 'is' or 'has'."],
];
const AUTHORITY = /\b(experts? (?:argue|believe|say|agree|suggest)|industry (?:reports|observers)|studies (?:show|suggest|have shown)|research (?:shows|suggests)|critics (?:argue|have noted))\b|有(?:专家|研究)(?:认为|表明|指出)|业内人士(?:认为|指出)/i;
const examples = m => [...new Set(m.map(x => x.replace(/^,\s*/, "").trim().toLowerCase()))].slice(0, 5).join(", ");

// body is article HTML without nav/footer; quoted words, code and block quotes are someone else's or the thing under discussion
function voiceChecks(body, add, { total, keepDashes }) {
  const prose = body.replace(/<(pre|code|blockquote|h1)\b[\s\S]*?<\/\1>/gi, " ");
  const clean = s => s.replace(/["“「][^"“”」]{0,200}["”」]/g, " ");
  const all = clean(text(prose));
  let found = 0;
  for (const [rule, sev, once, re, msg, fix] of TELLS) {
    const m = all.match(re); if (!m) continue;
    found += m.length; add(m.length > 1 ? sev : once, rule, `${msg}: ${examples(m)}.`, fix);
  }
  const paraHtml = [...prose.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => m[2]);
  const unnamed = paraHtml.filter(p => !/<a\b[^>]*href=/i.test(p) && AUTHORITY.test(clean(text(p))));
  if (unnamed.length) { found += unnamed.length; add("warn", "borrowed-authority", `Unnamed authority with no link: ${examples(unnamed.map(p => clean(text(p)).match(AUTHORITY)[0]))}.`, "Name the source and link it, or cut the claim."); }

  const contrast = all.match(/\b(?:it'?s|this is|that'?s|is|isn'?t|it isn'?t) (?:not )?(?:just|only|merely|simply)\b[^.!?]{0,60}[,;.]\s*(?:it'?s|but)\b|\b(?:it'?s|this is|that'?s|is) not (?:just|only|merely)\b[^.!?]{0,60}\b(?:it'?s|but)\b|\b(?:this|that) (?:does not|doesn'?t) mean [^.!?]{0,80}\. it means\b|不仅仅?是[^。]{0,30}更是|这不是[^。]{0,30}[，,]而是/gi);
  if (contrast) { found += contrast.length; add("warn", "not-just-but", "'Not X, but Y' contrast that argues with a claim nobody made.", "State Y directly."); }

  const dashes = (all.match(/—| – | -- /g) || []).length;
  if (!keepDashes && dashes > 3 && dashes / total > 1 / 150) { found++; add("tip", "em-dashes", `${dashes} dashes used as connectors.`, "Use full stops, commas, colons or brackets."); }

  const labels = [...body.matchAll(/<li\b[^>]*>\s*(?:<p>)?\s*<(strong|b)>[^<]{1,40}(?::\s*<\/\1>|<\/\1>\s*:)/gi)].length;
  if (labels >= 3) { found++; add("tip", "bold-labels", `${labels} list items with a bold label and a colon.`, "Drop the labels that repeat the sentence, or write it as prose."); }
  const heads = [...body.matchAll(/<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map(m => text(m[2])).filter(Boolean);
  if (heads.some(h => /\p{Extended_Pictographic}|→|⇒/u.test(h))) { found++; add("warn", "decorated-headings", "Emoji or arrows in headings.", "Name what the section holds in plain words."); }
  const titled = heads.filter(h => { const w = h.split(/\s+/).filter(x => /^[A-Za-z]{4,}$/.test(x)); return w.length >= 3 && w.every(x => /^[A-Z]/.test(x)); });
  if (titled.length >= 3) add("tip", "title-case-headings", `${titled.length} headings capitalise every word.`, "Use sentence case.");

  // paragraph by paragraph, so list items do not count as consecutive sentences
  let sentenceCount = 0, triads = 0, repeated = null;
  for (const p of [...prose.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m => clean(text(m[1])))) {
    const s = p.split(/(?<=[.!?])\s+/).filter(Boolean); sentenceCount += s.length;
    triads += s.filter(x => /\b[a-z-]+, [a-z-]+,? and [a-z-]+\b/i.test(x)).length;
    for (let i = 2; i < s.length && !repeated; i++) { const w = [s[i - 2], s[i - 1], s[i]].map(x => (x.match(/^[A-Za-z']+/) || [""])[0].toLowerCase()); if (w[0] && w[0] === w[1] && w[1] === w[2]) repeated = w[0]; }
  }
  if (repeated) add("tip", "repeated-openings", `Three sentences in a row start with "${repeated}".`, "Merge two of them or start with the action.");
  if (triads > 3 && triads * 5 > sentenceCount) add("tip", "forced-triads", `${triads} of ${sentenceCount} sentences list exactly three things.`, "Keep three only when there are three; otherwise cut to the strongest.");
  return found;
}

const VOICE_RULES = [
  "State the point directly. Skip 'not X but Y' contrasts, announcements ('let's dive in') and closing lines that repeat the paragraph.",
  "Use three items only when there are three. Vary sentence length and how sentences start.",
  "Plain words: 'is' and 'has' instead of 'serves as' and 'boasts'; no 'crucial', 'pivotal', 'showcase', 'seamless'.",
  "Facts without decoration: no claims of significance, no unnamed experts, no sales adjectives.",
  "Commas and full stops before dashes. No bold labels on every bullet, no emoji headings, sentence case.",
  "Nothing from the chat in the text: no 'great question', 'I hope this helps' or notes about what you do not know.",
  "Rewriting a draft: keep every fact, name, number, date and quote; if a detail is missing, ask or write the simpler sentence.",
];

function voiceFromSample(sample) {
  const s = String(sample || "").trim(); if (units(s) < 40) return null;
  const sentences = s.split(/(?<=[.!?。！？])\s*/).filter(x => units(x) > 0);
  const avg = Math.round(units(s) / sentences.length);
  return { average_sentence_words: avg, uses_dashes: /—| – | -- /.test(s), first_person: /\b(I|we|my|our)\b|我/.test(s), contractions: /\b\w+'(?:s|re|ve|ll|t|d|m)\b/i.test(s),
    instruction: `Match the sample: about ${avg} words a sentence, the same punctuation, openings and level of formality. Where the sample and the voice rules disagree, the sample wins.` };
}

// ---------- lint ----------
const SLOP_EN = /\b(delv(?:e|ing)|tapestry|ever[- ]evolving|fast[- ]paced|in today'?s (?:\w+ )?(?:world|landscape|era)|game[- ]?changer|seamless(?:ly)?|unlock(?:ing)? the (?:power|potential)|elevate your|unleash|supercharge|revolutioni[sz]e|cutting[- ]edge|harness the power|look no further|in conclusion|to sum up|moreover|furthermore|it'?s worth noting|it is important to note|navigat(?:e|ing) the (?:complex|world|landscape)|dive (?:deep )?into|a testament to|robust and)\b/gi;
const SLOP_ZH = /(在当今[^，。]{0,10}时代|随着[^，。]{0,16}的(?:不断|快速|飞速)发展|综上所述|总而言之|值得注意的是|不难发现|毋庸置疑|赋能|助力|一站式|全方位|深度解析|干货满满|让我们一起)/g;
const META_OPEN = /^\s*(in this (article|post|guide)|this (article|post|guide)|welcome|hello|today[, ]|have you ever wondered|if you(?:'| a)re (?:like|looking)|本文|大家好|今天(?:我们|给大家))/i;
const GENERIC_H = /^(introduction|overview|conclusion|summary|final thoughts|wrapping up|how it works|features|benefits|getting started|background|key points|key takeaways|引言|前言|总结|结语|概述)$/i;
const EVIDENCE = /\b(we|i|our|my)\b[^.!?]{0,60}\b(test(?:ed)?|ran|measured|tried|built|rewrote|redesigned|found|checked|counted|moved|rejected|used|called|opened|installed|compared|kept|changed|saw|scored)\b|(我们|我)[^。！？]{0,30}(实测|测了|试了|跑了|改了|发现|对比|量了|装了|用了)/i;

function decode(s) { return s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&rsquo;|&apos;/g, "'").replace(/&[a-z]+;|&#\d+;/gi, " "); }
const text = s => decode(s.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

export function markdownToHtml(md) {
  const inline = s => s.replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, '<img alt="$1" src="$2">').replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, '<a href="$2">$1</a>').replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  const out = []; let para = [], listTag = null, fence = false, table = false;
  const flush = () => { if (para.length) out.push("<p>" + inline(para.join(" ")) + "</p>"); para = []; if (listTag) out.push(`</${listTag}>`); listTag = null; if (table) out.push("</table>"); table = false; };
  for (const line of String(md).replace(/^---\n[\s\S]*?\n---\n/, "").split(/\r?\n/)) {
    if (/^\s*```/.test(line)) { if (!fence) { flush(); out.push("<pre>"); } else out.push("</pre>"); fence = !fence; continue; }
    if (fence) { out.push(line.replace(/</g, "&lt;")); continue; }
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { flush(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); }
    else if ((m = line.match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/))) { const tag = m[1] ? "ul" : "ol"; if (listTag !== tag) { flush(); out.push(`<${tag}>`); listTag = tag; } out.push("<li>" + inline(m[3]) + "</li>"); }
    else if (/^\s*\|.*\|\s*$/.test(line)) { if (!table) { flush(); out.push("<table>"); table = true; } if (!/^\s*\|[\s|:-]+\|\s*$/.test(line)) out.push("<tr>" + line.trim().slice(1, -1).split("|").map(c => "<td>" + inline(c.trim()) + "</td>").join("") + "</tr>"); }
    else if (!line.trim()) flush();
    else if ((m = line.match(/^\s*>\s?(.*)$/))) { flush(); out.push("<blockquote>" + inline(m[1]) + "</blockquote>"); }
    else if (/^\s*!\[[^\]]*\]\([^)]*\)\s*$/.test(line)) { flush(); out.push("<figure>" + inline(line.trim()) + "</figure>"); }
    else { if (listTag || table) flush(); para.push(line.trim()); }
  }
  flush();
  return out.join("\n");
}

export function lintArticle(args = {}) {
  const isMd = !args.html && args.markdown;
  let html = String(args.html || (args.markdown ? markdownToHtml(args.markdown) : ""));
  if (!html.trim()) return { error: "Pass `markdown` or `html` (or a public `url`)." };
  if (html.length > 800000) html = html.slice(0, 800000);
  const F = []; const add = (severity, rule, message, fix) => F.push({ severity, rule, message, fix });
  const head = (html.match(/<head\b[\s\S]*?<\/head>/i) || [""])[0];
  // several <article> elements are usually cards, so the page text is <main>
  const oneArticle = (html.match(/<article\b/gi) || []).length === 1;
  let body = ((oneArticle && html.match(/<article\b[\s\S]*<\/article>/i)) ||html.match(/<main\b[\s\S]*<\/main>/i) || [html.replace(head, "")])[0];
  body = body.replace(/<(script|style|nav|footer|aside|form)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
  const all = text(body), total = units(all);
  if (total < 50) return { error: "Found almost no article text. Pass the article itself as markdown or HTML." };

  const h1 = text((body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [, ""])[1]);
  const pageTitle = text((head.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ""])[1]);
  const title = String(args.title || pageTitle || h1);
  const isPage = !!head;
  const desc = decode((head.match(/<meta[^>]+name=["']description["'][^>]*content="([^"]*)"/i) || head.match(/<meta[^>]+content="([^"]*)"[^>]*name=["']description["']/i) || [, ""])[1]);

  // blocks after the H1, in reading order
  const after = h1 && /<h1\b/i.test(body) ? body.slice(body.search(/<\/h1>/i) + 5) : body;
  const blocks = [...after.matchAll(/<(h2|h3|p|ul|ol|table|pre|figure|blockquote)\b[^>]*>([\s\S]*?)<\/\1>|<(img|video)\b[^>]*>/gi)].map(m => {
    const tag = lc(m[1] || m[3]), raw = m[0];
    return { tag, raw, text: text(raw), visual: /^(img|video|figure|table|pre|ul|ol)$/.test(tag) || /<(img|video|table|pre)\b/i.test(raw), image: /<(img|video)\b/i.test(raw) };
  });
  const paras = blocks.filter(b => b.tag === "p" && units(b.text) >= 12);
  const opening = paras[0] ? paras[0].text : all.slice(0, 300);
  const lead = all.slice(Math.max(0, all.indexOf(h1) + h1.length)).slice(0, 900);
  const imgs = [...body.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]).filter(t => !/avatar|logo|icon|badge|emoji/i.test(t) && !/width=["']?([1-9]|[1-5]\d)["'\s>]/i.test(t));
  const media = imgs.length + (body.match(/<video\b/gi) || []).length;
  const h2s = blocks.filter(b => b.tag === "h2").map(b => b.text);
  const links = [...body.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["']/gi)].map(m => m[1]).filter(u => !/^(mailto|tel|javascript):/i.test(u));
  let host = ""; try { host = new URL(args.url || (head.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)/i) || [, ""])[1]).host.replace(/^www\./, ""); } catch (e) {}
  const internal = links.filter(u => !/^https?:/i.test(u) || (host && lc(u).includes(host)));
  const keywords = list(args.keywords).map(lc), k = keywords[0];

  // --- hook and first screen
  const preface = blocks.slice(0, blocks.findIndex(b => b === paras[0]) + 1 || 1);
  if (preface.some(b => /^(ul|ol)$/.test(b.tag)) || /^(key points|key takeaways|tl;?dr|in this article|table of contents)\b/i.test(lead.replace(/^[^A-Za-z]*(updated[^•|]*[•|])?\s*/i, "")) || /\b(Key points|Key takeaways|TL;DR)\b/.test(all.slice(0, 450))) add("warn", "hook-buried", "A summary box or list comes before the first real sentence, so the reader meets bullet points instead of a hook.", "Open with one sentence that carries the result, the moment or the answer; move the summary below it.");
  if (META_OPEN.test(opening)) add("error", "hook-meta", `The opening talks about the article: "${opening.slice(0, 70)}…".`, "Start with the result, the reader's moment, or the answer itself.");
  const first = (opening.match(/^[\s\S]*?[.!?。！？](?=\s|$|[^\d])/) || [opening])[0];
  if (units(first) > 12) add(units(first) > 25 ? "warn" : "tip", "hook-long", `The first sentence is ${units(first)} words.`, "Keep it to 12 words or fewer, readable on its own.");
  const two = opening.slice(0, 320);
  if (!/\d|[?？]|\b(you|your|we|our|i)\b|你|我/i.test(two)) add("warn", "hook-flat", "The first two sentences have no number, no question and nobody in them.", "Put a measured result, a concrete scene or a direct address in the opening.");
  if (units(opening) > 90) add("warn", "opening-wall", `The first paragraph is ${units(opening)} words.`, "Cut it to 1-3 sentences.");

  // --- proof
  if (media === 0) add("error", "no-images", "The article has no images or video.", "Add your own screenshots or outputs: at least one near the top and one per main step.");
  else if (media < 3 && total > 400) add("warn", "few-images", `Only ${media} image(s) in about ${total} words.`, "Aim for 3 or more of your own: before, the process, the result.");
  if (media) {
    if (imgs.some(t => !/\salt=["'][^"']+["']/i.test(t))) add("warn", "image-alt", "An image has no alt text.", "Describe what the image shows.");
    const firstImg = after.search(/<(img|video)\b/i); if (firstImg > 0 && units(text(after.slice(0, firstImg))) > 250) add("warn", "image-late", "The first image comes after more than 250 words.", "Move one image of the real thing up to the first screen.");
  }
  const evidenceHits = (all.match(new RegExp(EVIDENCE.source, "gi")) || []).length;
  if (!evidenceHits) add("error", "no-first-hand", "Nothing shows the author did or measured anything.", "Add what you ran, when, and what you saw. If you did not test it, do not publish it as a review.");
  const numbers = (all.match(/\b\d+(?:\.\d+)?(?:%|px|s\b|ms|x\b| of | to |:\d)?/g) || []).filter(n => !/^20\d\d$/.test(n.trim())).length;
  if (numbers < 3) add("warn", "few-numbers", "Almost no concrete numbers.", "Give the measured values: time, price, score, size, count.");
  const outside = links.filter(u => /^https?:/i.test(u) && !internal.includes(u)).length;
  if (numbers >= 5 && !outside && !/\b(measured|tested|counted|timed|source|according to|we (?:ran|checked))\b|实测|来源|据/i.test(all)) add("warn", "numbers-unsourced", "Numbers are given with no source and no word on how they were measured.", "Say how and when you measured each one, or link where it comes from.");
  if (!/\b20\d\d-\d\d-\d\d\b|\b(updated|published|tested)\b[^.]{0,30}\b20\d\d\b|20\d\d\s*年/i.test(all + " " + head)) add("warn", "no-date", "No visible date.", "Show when it was tested or updated.");

  // --- structure
  let run = 0, worst = 0;
  for (const b of blocks) { if (b.visual || /^h[23]$/.test(b.tag)) { worst = Math.max(worst, run); run = 0; } else run += units(b.text); }
  worst = Math.max(worst, run);
  if (worst > 280) add("warn", "wall-of-text", `A stretch of about ${worst} words has no heading, image, list or table.`, "Break it with a subheading, a screenshot or a table.");
  const long = paras.filter(p => units(p.text) > 90).length;
  if (long) add("warn", "long-paragraphs", `${long} paragraph(s) over 90 words.`, "Split into 1-3 sentence paragraphs.");
  if (total > 300 && h2s.length < 2) add("warn", "no-subheads", "Fewer than two subheadings.", "Add an H2 for each question the reader has.");
  const generic = h2s.filter(h => GENERIC_H.test(h.trim()));
  if (generic.length) add("warn", "generic-headings", `Headings that say nothing: ${generic.slice(0, 3).join(", ")}.`, "Name what the section answers, with the keyword.");
  if (total > 400 && !blocks.some(b => b.tag === "table" || b.tag === "ol" || /<(table|ol)\b/i.test(b.raw))) add("tip", "no-table", "No table or numbered list.", "Put the comparison or the steps in one.");
  if (total > 600 && !/\bFAQ\b|frequently asked|常见问题/i.test(all) && h2s.filter(h => /[?？]$/.test(h)).length < 2) add("tip", "no-faq", "No questions answered in the reader's words.", "Add 3 or more real questions with the answer in the first sentence.");
  if (total < 400) add("warn", "thin", `About ${total} words.`, "Either add the evidence and steps a reader needs, or merge it into a stronger page.");
  if ((isPage || args.url) && internal.length < 3) add("warn", "internal-links", `${internal.length} link(s) to your own pages inside the article.`, "Link 3 or more related pages from within sentences.");

  if (total > 600 && (lead.slice(0, 700).match(/\d+(?:\.\d+)?/g) || []).filter(n => !/^20\d\d$|^0?[1-9]$|^1[0-2]$/.test(n)).length < 3) add("tip", "first-screen-numbers", "The first screen shows fewer than three measured numbers.", "Put 3 or 4 numbers you measured up top, as large blocks.");
  const hooked = /\d|[?？]|b(why|how|what|which|when|neither|nobody|never|not|no|without|vs|but|wrong|fail\w*|broke\w*|missed|instead)b|为什么|怎么|不|没|吗/i;
  const flat = h2s.filter(h => !hooked.test(h));
  if (h2s.length >= 3 && flat.length * 3 > h2s.length * 2) add("tip", "flat-headings", `${flat.length} of ${h2s.length} subheadings are plain labels.`, "Add a hook to the search word: a number, a question or a twist.");
  if (total > 900 && !/<(blockquote|aside)b|class=["'][^"']*(callout|pullquote|highlight|note)/i.test(html)) add("tip", "no-callout", "A long article with no callout block to catch a skimming reader.", "Every 2-3 screens, set one surprise or admitted mistake large.");
  const bold = paras.reduce((n, p) => n + (p.raw.match(/<(strong|b)b/gi) || []).length, 0);
  if (bold >= 5 && bold / total > 1 / 120) add("tip", "decorative-bold", `${bold} bold phrases inside paragraphs.`, "Keep bold for the one thing a skimmer must not miss.");
  if (total > 300 && !CJK.test(all) && !/b\w+['’](?:s|re|ve|ll|t|d|m)b/i.test(all)) add("tip", "stiff-voice", "No contractions anywhere, so it reads like a manual.", "Write it the way you would say it.");

  // --- search terms
  let ruler = null;
  if (title.length > 65) add("warn", "title-long", `The title is ${title.length} characters.`, "Keep it under 60.");
  if (isPage && !desc) add("warn", "description", "No meta description.", "Write one sentence with the answer, under 155 characters.");
  else if (desc.length > 165) add("tip", "description", `Meta description is ${desc.length} characters.`, "Keep it under 155.");
  if (!h1 && !args.title) add("warn", "h1-missing", "No H1 / top heading.", "Give the article one headline.");
  const toks = s => lc(s).match(/[\p{L}\p{N}]+/gu) || [];
  const has = (hay, kw) => lc(hay).includes(kw) || (!CJK.test(kw) && toks(kw).every(t => toks(hay).some(w => w === t || w === t + "s" || w + "s" === t)));
  if (k) {
    if (!has(title, k)) add(toks(k).some(t => t.length > 2 && toks(title).includes(t)) ? "warn" : "error", "keyword-title", `The main keyword "${k}" is not in the title.`, "Put it near the start of the title.");
    if (h1 && !has(h1, k)) add("warn", "keyword-h1", `The main keyword "${k}" is not in the H1.`, "Use it in the headline, in natural word order.");
    if (!has(all.split(/\s+/).slice(0, 130).join(" "), k)) add("warn", "keyword-early", `"${k}" does not appear in the first 100 words.`, "Mention it in the opening.");
    const absent = keywords.slice(1).filter(w => !has(all, w));
    if (absent.length) add("warn", "keyword-missing", `Secondary keywords never used: ${absent.slice(0, 5).join(", ")}.`, "Give each a section or FAQ that really answers it, or drop it.");
    for (const w of keywords) { const n = lc(all).split(w).length - 1; if (n > 5 && n / total > 1 / 90) { add("warn", "keyword-stuffing", `"${w}" appears ${n} times in about ${total} words.`, "Use it where it reads naturally."); break; } }
    const hit = h2s.filter(h => keywords.some(w => has(h, w) || toks(w).filter(t => t.length > 3).some(t => toks(h).includes(t)))).length;
    if (h2s.length >= 3 && hit * 2 < h2s.length) add("warn", "headings-off-search", `${h2s.length - hit} of ${h2s.length} subheadings contain none of your search words.`, "Phrase subheadings the way people search.");
  }

  // --- value per section (R x V)
  const sections = []; for (const b of blocks) { if (b.tag === "h2") sections.push({ h: b.text, blocks: [] }); else if (sections.length) sections[sections.length - 1].blocks.push(b); }
  const own = s => s.blocks.some(b => b.image || b.tag === "table" || b.tag === "pre" || /<(table|pre)\b/i.test(b.raw)) || EVIDENCE.test(s.blocks.map(b => b.text).join(" "));
  if (sections.length) {
    const v = sections.filter(own).length;
    ruler = { sections: sections.length, with_own_material: v, matching_search_words: k ? sections.filter(s => keywords.some(w => toks(w).filter(t => t.length > 3 || CJK.test(t)).some(t => lc(s.h).includes(t)))).length : null, empty_sections: sections.filter(s => !own(s)).map(s => s.h).slice(0, 8) };
    if (sections.length >= 3 && v * 3 < sections.length * 2) add("warn", "sections-without-proof", `${sections.length - v} of ${sections.length} sections only explain: no screenshot, table, example or first-hand result.`, "Add your own material to each, or cut the section.");
  }

  // --- voice
  const slop = [...new Set([...(all.match(SLOP_EN) || []), ...(all.match(SLOP_ZH) || [])].map(lc))];
  if (slop.length) add(slop.length >= 3 ? "error" : "warn", "ai-phrases", `Stock AI phrasing: ${slop.slice(0, 6).join(", ")}.`, "Say the concrete thing instead.");
  const voiceTells = slop.length + voiceChecks(body, add, { total, keepDashes: /—| – | -- /.test(String(args.voice_sample || "")) });
  const sentences = all.split(/(?<=[.!?。！？])\s+|(?<=[。！？])/).filter(s => units(s) > 2);
  const longS = sentences.filter(s => units(s) > 35).length; if (longS > 2 && longS / sentences.length > 0.1) add("tip", "long-sentences", `${longS} sentences over 35 words.`, "One idea per sentence.");
  if (/lorem ipsum|\[(?:todo|tbd|待补|待确认|number|result|score)[^\]]*\]|\{(?:k|result|thing|n|did|other|a|b|job|pain)\}/i.test(all + " " + title)) add("error", "placeholder", "Unfilled placeholder left in the text.", "Fill it with a real fact or delete the sentence.");

  const order = { error: 0, warn: 1, tip: 2 }; F.sort((a, b) => order[a.severity] - order[b.severity]);
  const counts = { error: F.filter(f => f.severity === "error").length, warn: F.filter(f => f.severity === "warn").length, tip: F.filter(f => f.severity === "tip").length };
  return {
    score: Math.max(0, 100 - counts.error * 15 - counts.warn * 5 - counts.tip),
    counts, verdict: counts.error ? "Not ready: fix the errors." : counts.warn ? "Publishable after the warnings you agree with." : "Passes the checks. Now read it as a stranger would.",
    findings: F,
    stats: { words: total, images: media, subheadings: h2s.length, internal_links: internal.length, first_hand_statements: evidenceHits, ai_tells: voiceTells, opening: first.slice(0, 160), title, source: isMd ? "markdown" : "html" },
    ruler,
    limits: "Static text check. It cannot verify facts, judge whether a screenshot is yours or readable, or know search volume.",
  };
}
