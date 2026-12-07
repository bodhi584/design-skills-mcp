// Design Skills MCP — antigravityskills.org
// Stateless Streamable HTTP MCP server (JSON responses). Data = our own reviews; skill files stay in their source repos.
const SITE = "https://www.antigravityskills.org";
const FILES = "https://files.antigravityskills.org/install";
const DATA_UPDATED = "2026-11-26";
const SERVER = { name: "design-skills", title: "Design Skills MCP (antigravityskills.org)", version: "2.5.0" };
const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const DATA_URL = "https://raw.githubusercontent.com/bodhi584/design-skills-mcp/main/data/design-skills.json";
let SKILLS = [], BY = {}, LOADED_AT = 0;
async function loadSkills() {
  if (SKILLS.length && Date.now() - LOADED_AT < 3600e3) return;
  try {
    const r = await fetch(DATA_URL, { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (r.ok) { const j = await r.json(); if (Array.isArray(j) && j.length) { SKILLS = j; BY = Object.fromEntries(j.map(s => [s.slug, s])); LOADED_AT = Date.now(); } }
  } catch (e) {}
}
import { writingDirection, lintArticle } from "./writing.js";
// Design engine for the Design Skills MCP: color math, direction presets, HTML/CSS lint, checklists.
// Plain JS, no dependencies, runs in Cloudflare Workers and Node.

// ---------- color ----------
const NAMED = { black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", gray: "#808080", grey: "#808080", silver: "#c0c0c0", navy: "#000080", orange: "#ffa500", yellow: "#ffff00", purple: "#800080", teal: "#008080", transparent: null, currentcolor: null, inherit: null };

function parseColor(input) {
  if (input == null) return null;
  let s = String(input).trim().toLowerCase();
  if (s in NAMED) { if (!NAMED[s]) return null; s = NAMED[s]; }
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split("").map(c => c + c).join("");
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a };
  }
  m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] ? (m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4]) : 1 };
  m = s.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) {
    const [r, g, b] = hslToRgb(+m[1], +m[2] / 100, +m[3] / 100);
    return { r, g, b, a: m[4] ? (m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4]) : 1 };
  }
  m = s.match(/^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+%?))?\)$/);
  if (m) {
    const L = m[1].endsWith("%") ? parseFloat(m[1]) / 100 : +m[1];
    const [r, g, b] = oklchToRgb(L, +m[2], +m[3]);
    return { r, g, b, a: 1 };
  }
  return null;
}
function hslToRgb(h, s, l) {
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255].map(Math.round);
}
const toHex = c => "#" + [c.r, c.g, c.b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
function luminance(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
function blend(fg, bg) { const a = fg.a == null ? 1 : fg.a; return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 }; }
function contrast(fg, bg) {
  const f = fg.a < 1 ? blend(fg, bg) : fg;
  const L1 = luminance(f), L2 = luminance(bg);
  return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
}
// OKLab / OKLCH
function rgbToOklab(c) {
  const r = lin(c.r), g = lin(c.g), b = lin(c.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function rgbToOklch(c) { const [L, a, b] = rgbToOklab(c); let h = Math.atan2(b, a) * 180 / Math.PI; if (h < 0) h += 360; return { L, C: Math.hypot(a, b), h }; }
const gam = v => { const x = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(Math.max(0, Math.min(1, x)) * 255); };
function oklabToRgbRaw(L, a, b) {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
function oklchToRgb(L, C, h) {
  // reduce chroma until in gamut
  let c = C;
  for (let i = 0; i < 40; i++) {
    const rad = h * Math.PI / 180;
    const rgb = oklabToRgbRaw(L, c * Math.cos(rad), c * Math.sin(rad));
    if (rgb.every(v => v >= -0.001 && v <= 1.001)) return rgb.map(gam);
    c *= 0.9;
  }
  const rad = h * Math.PI / 180; return oklabToRgbRaw(L, 0, 0).map(gam);
}
const okl = (L, C, h) => { const [r, g, b] = oklchToRgb(L, C, h); return { r, g, b, a: 1 }; };
// move lightness until contrast target met against bg
function fitL(L, C, h, bg, target, dir) {
  let c = okl(L, C, h);
  for (let i = 0; i < 80 && contrast(c, bg) < target; i++) { L = Math.max(0, Math.min(1, L + dir * 0.01)); c = okl(L, C, h); }
  return { color: c, L };
}
function fixForeground(fg, bg, target = 4.5) {
  if (contrast(fg, bg) >= target) return toHex(fg);
  const o = rgbToOklch(fg); const dir = luminance(bg) > 0.18 ? -1 : 1;
  return toHex(fitL(o.L, o.C, o.h, bg, target, dir).color);
}

// ---------- direction presets ----------
// Palette: [name, primary hue, chroma, accent hue, neutral hue, neutral chroma]
const pal = (name, hue, chroma, accentHue, neutralHue = hue, neutralChroma = 0.01) => ({ name, hue, chroma, accentHue, neutralHue, neutralChroma });
// Font set: display, body, mono, why. All free on Google Fonts; "system-ui" means no web font at all.
const font = (display, body, mono, why) => ({ display, body, mono, why });
const SYSTEM = font("system-ui", "system-ui", "ui-monospace", "No web font: fastest, native on every device, right when people come to scan and act.");
// Keywords: "!" marks a word that names what the page IS (weighs more); "*" matches inside compounds (German).
const PRESETS = [
  { id: "developer-tool", mode: "persuade", kw: ["developer", "dev tool", "!api", "!cli", "!sdk", "mcp", "devops", "infrastructure", "database", "open source", "agent", "coding", "terminal", "开发者"],
    palettes: [pal("blueprint", 252, 0.14, 160, 255, 0.012), pal("oxide", 35, 0.14, 230, 250, 0.008), pal("pine", 165, 0.1, 55, 220, 0.01)],
    fonts: [font("Schibsted Grotesk", "Schibsted Grotesk", "JetBrains Mono", "One sturdy grotesk for headings and text; mono only for code."), font("Bricolage Grotesque", "Hanken Grotesk", "Red Hat Mono", "Headlines with character, quiet body."), SYSTEM],
    radius: { control: 8, panel: 12 }, density: "medium",
    layout: "Left-aligned, two-column hero: promise and install command on the left, a live or real output panel on the right. Docs-like sections below: setup tabs per client, a definition list of capabilities, then reference tables.",
    hero: "Show the product working: a real command and its real output, or a live console that calls the API. Not an illustration of a laptop.",
    signature: "A real request and response (or before/after output) from your own tool, copyable.",
    sections: ["Promise + install command + real output", "Setup per client (tabs)", "What it can do: one line per capability with an example call", "A measured result or comparison from your own tests", "Limits, pricing, privacy", "FAQ"],
    components: ["Code block with a copy button that says 'Copied'", "Client tabs that keep the choice", "Capability list as rows (name, what it returns), not a card grid"],
    avoid: ["Near-black background with one acid-green accent (the default 'hacker' look)", "Terminal window chrome with fake traffic-light dots as decoration", "Monospace for body text or labels", "Gradient mesh behind the hero"] },
  { id: "directory", mode: "read", kw: ["!directory", "!library", "!catalog", "!catalogue", "!listing", "!marketplace of", "collection of", "gallery of", "database of", "!hub", "swipe file", "examples of", "ad creatives", "templates", "!rankings", "!leaderboard", "导航站", "目录", "资源库"],
    palettes: [pal("index-ink", 250, 0.13, 40, 250, 0.008), pal("catalogue-green", 160, 0.1, 30, 120, 0.006), pal("signal-red", 28, 0.15, 235, 60, 0.005)],
    fonts: [font("Familjen Grotesk", "Source Sans 3", "Spline Sans Mono", "Compact headings, very readable dense text."), font("Archivo", "Archivo", "JetBrains Mono", "One family with condensed and wide cuts for long names and numbers."), SYSTEM],
    radius: { control: 8, panel: 10 }, density: "medium",
    layout: "Two-column hero on desktop: what is collected and a search box on the left, a live ranking or newest entries from your own data on the right. Below: comparison or ranking blocks, then the browsable list with filters. On mobile the search comes first and the ranking follows.",
    hero: "The search box plus real entries: a top-5 ranking with numbers, or real thumbnails. Never a headline alone above a row of tag chips.",
    signature: "A ranking or comparison chart built from your own measurements (bars with values and the date measured).",
    sections: ["Search + one-sentence promise + count of entries", "Ranking or 'new this week' with real numbers", "Compared side by side: your tested picks", "Browse by category (real counts, not a tag cloud)", "How entries are checked, with the last-checked date"],
    components: ["Result row: name, one-line purpose, 2-3 facts aligned in columns, one action", "Filters as visible chips with the active state and a clear-all", "Screenshot cards only when the picture is the thing being judged"],
    avoid: ["A wall of equal tag chips or links as navigation", "Cards that all say the same thing in the same shape", "Entry counts or ratings you cannot back up", "Search that only appears after scrolling"] },
  { id: "comparison-review", mode: "read", kw: ["!comparison", "compare", "!vs", "!review site", "best of", "affiliate", "!alternatives", "buying guide", "!pricing comparison", "model comparison", "测评", "对比", "评测", "*vergleich", "*testbericht"],
    palettes: [pal("verdict-blue", 245, 0.12, 145, 240, 0.006), pal("plum", 330, 0.1, 150, 300, 0.006), pal("moss", 140, 0.09, 40, 100, 0.006)],
    fonts: [font("Libre Franklin", "Source Serif 4", "Spline Sans Mono", "Newsroom pairing: clear tables, comfortable long reading."), font("Red Hat Display", "Red Hat Text", "Red Hat Mono", "Even, neutral, good figures."), SYSTEM],
    radius: { control: 6, panel: 8 }, density: "medium",
    layout: "Verdict first: a short answer and the comparison table on the first screen, then one section per product with the same sub-headings, then how it was tested.",
    hero: "The answer: which one to pick for whom, with the table directly under it.",
    signature: "A comparison table with your own measured values, test date and the winner per row marked in text, not colour alone.",
    sections: ["Verdict in two sentences", "Comparison table", "Who should pick which", "Each option: what we measured, good, bad", "How we tested + affiliate disclosure", "FAQ"],
    components: ["Table that becomes stacked rows on mobile with the product name kept visible", "Disclosure line next to the first affiliate link", "One primary link per product, labelled with the product name"],
    avoid: ["Star ratings with no method", "Every product 'best for' something", "Big orange 'Buy now' buttons repeated after each paragraph"] },
  { id: "deals", mode: "operate", kw: ["!coupon", "!deals", "!discount", "voucher", "promo code", "cashback", "*gutschein", "*rabatt", "*angebote", "优惠", "折扣"],
    palettes: [pal("tomato", 30, 0.17, 150, 80, 0.006), pal("market-green", 150, 0.12, 35, 100, 0.006), pal("cobalt", 262, 0.16, 85, 260, 0.006)],
    fonts: [font("Archivo", "Archivo", "Spline Sans Mono", "Condensed cuts keep shop names and amounts on one line."), font("Hanken Grotesk", "Hanken Grotesk", "Red Hat Mono", "Friendly and compact."), SYSTEM],
    radius: { control: 8, panel: 10 }, density: "medium",
    layout: "A list sorted by usefulness: shop, saving, condition, expiry and the action on one row. Search by shop on top.",
    hero: "Shop search plus today's valid offers, each with its expiry date.",
    signature: "Last-checked date and condition printed on every offer.",
    sections: ["Search by shop", "Valid offers today", "Expiring soon", "Categories", "How offers are checked"],
    components: ["Offer row: saving large, condition under it, code with copy button", "Expired state visibly different and moved to the bottom"],
    avoid: ["Fake countdown timers", "Hiding the code behind a click that opens a new tab", "'Up to 90%' without the condition"] },
  { id: "saas-dashboard", mode: "operate", kw: ["!dashboard", "!admin panel", "admin", "analytics", "!crm", "b2b", "internal tool", "back office", "saas app", "metrics", "后台", "仪表盘"],
    palettes: [pal("slate-blue", 245, 0.11, 30, 250, 0.008), pal("deep-teal", 195, 0.09, 55, 220, 0.008), pal("indigo-ink", 268, 0.12, 80, 265, 0.008)],
    fonts: [font("Public Sans", "Public Sans", "Spline Sans Mono", "Neutral UI face with good tabular figures."), font("Hanken Grotesk", "Hanken Grotesk", "JetBrains Mono", "Slightly warmer, still compact."), SYSTEM],
    radius: { control: 6, panel: 10 }, density: "dense",
    layout: "App shell: 240px sidebar, 56px top bar, content grid of 12 columns. Tables are the main surface; cards only for KPIs. Filters sit above the table, not in a modal.",
    hero: "No hero. The first screen is the most-used table or the one number the user checks daily, with its trend.",
    signature: "The one number the user opens the app for, with its change and time range.",
    sections: ["Current state: the daily number and what changed", "Work queue or main table", "Trends with units", "Settings out of the way"],
    components: ["Table: sortable, sticky header, right-aligned tabular numbers, empty and loading rows", "Status as icon or word plus colour", "Destructive actions behind a confirm that names the object"],
    avoid: ["KPI cards with decorative sparkline gradients", "Every widget in its own shadowed card", "Color as the only status signal", "Charts without units or time range"] },
  { id: "fintech", mode: "persuade", kw: ["fintech", "finance", "!bank", "banking", "payment", "invest", "investing", "accounting", "invoice", "tax", "insurance", "crypto", "budget", "loan", "*rechnung", "理财", "支付"],
    palettes: [pal("ledger-teal", 200, 0.09, 145, 220, 0.01), pal("vault-green", 160, 0.08, 80, 150, 0.008), pal("navy", 258, 0.1, 60, 250, 0.008)],
    fonts: [font("Red Hat Display", "Red Hat Text", "Red Hat Mono", "Calm, even figures."), font("Besley", "Source Sans 3", "Source Code Pro", "A serif that reads as established."), SYSTEM],
    radius: { control: 8, panel: 14 }, density: "medium",
    layout: "Calm, centered column up to 1120px; numbers right-aligned with tabular figures; trust signals (licences, security) next to the action they reassure, not in a footer strip.",
    hero: "One concrete number the customer cares about (fee, rate, time to payout) with its condition written next to it.",
    signature: "A worked example with real figures the visitor can change.",
    sections: ["The number + condition + action", "Worked example", "How it works", "Fees and limits", "Security and who is behind it", "FAQ"],
    components: ["Money inputs with currency and thousands separators", "Summary line that updates as you type"],
    avoid: ["Neon gradients and 3D coins", "Fine print in low-contrast gray", "Green/red as the only up/down signal"] },
  { id: "health", mode: "persuade", kw: ["health", "medical", "!clinic", "therapy", "wellness", "care home", "nursing", "nurse", "pharmacy", "mental health", "doctor", "*pflege", "*gesundheit", "健康", "医疗"],
    palettes: [pal("clinic-teal", 185, 0.07, 25, 200, 0.01), pal("sage", 150, 0.06, 60, 100, 0.012), pal("iris", 275, 0.08, 170, 260, 0.008)],
    fonts: [font("Figtree", "Figtree", "Red Hat Mono", "Open shapes, calm."), font("Literata", "Atkinson Hyperlegible", "Spline Sans Mono", "Built for low-vision readers."), SYSTEM],
    radius: { control: 10, panel: 16 }, density: "spacious",
    layout: "Single readable column (65ch) for content, large tap targets, step-by-step forms with one question per screen on mobile.",
    hero: "Plain-language statement of what the service does and who it is for, with the first step (book, check, call) as the only primary action.",
    signature: "The next step with its time and cost, in one sentence.",
    sections: ["What and for whom + first step", "What happens next, in order", "Who provides it, with credentials", "Cost and cover", "Contact and emergencies"],
    components: ["Forms with visible labels, helper text and specific errors", "Phone number as a tap target"],
    avoid: ["Stock photos of smiling doctors", "Medical blue on blue", "Long forms on one screen"] },
  { id: "education", mode: "operate", kw: ["education", "!learn", "learning", "!course", "!exam", "test prep", "mock test", "school", "!quiz", "practice questions", "study", "language", "tutor", "flashcards", "abitur", "telc", "*prüfung", "*pruefung", "*sachkunde", "*modelltest", "mathe", "考试", "学习", "题库"],
    palettes: [pal("chalk-blue", 262, 0.12, 75, 260, 0.01), pal("exam-green", 155, 0.1, 40, 110, 0.008), pal("marker-orange", 45, 0.14, 250, 80, 0.006)],
    fonts: [font("Lexend", "Source Sans 3", "JetBrains Mono", "Lexend was drawn for reading fluency; the body stays compact."), font("Gabarito", "Atkinson Hyperlegible Next", "Spline Sans Mono", "Encouraging headings, unmistakable characters."), SYSTEM],
    radius: { control: 10, panel: 16 }, density: "medium",
    layout: "Start the practice on the first screen. Progress is always visible; explanations appear right after an answer, not on a separate page.",
    hero: "A real first question the visitor can answer immediately, with instant feedback.",
    signature: "A real question with its worked solution, answerable without sign-up.",
    sections: ["First question, answerable now", "Topics with progress and question counts", "Full mock exam", "What the real exam asks (format, pass mark, date, source)", "FAQ"],
    components: ["Answer options as full-width 44px+ rows with keyboard 1-4", "Correct / wrong shown by icon and text, not colour alone", "Progress as 'question 3 of 20'"],
    avoid: ["Mascot illustrations that add nothing", "Gamified confetti on every click", "Walls of text before the first exercise"] },
  { id: "ecommerce", mode: "persuade", kw: ["!shop", "!store", "ecommerce", "e-commerce", "product page", "fashion", "retail", "dropship", "*shop", "电商", "商城"],
    palettes: [pal("brick", 25, 0.12, 210, 40, 0.006), pal("ink-and-citron", 265, 0.05, 105, 100, 0.004), pal("bottle", 165, 0.09, 30, 130, 0.006)],
    fonts: [font("Albert Sans", "Albert Sans", "Red Hat Mono", "Clean so the product photos carry the page."), font("Gloock", "Karla", "Spline Sans Mono", "Editorial headline over plain text."), SYSTEM],
    radius: { control: 6, panel: 8 }, density: "medium",
    layout: "Product imagery leads; price, variant picker and add-to-cart stay in view on mobile (sticky bottom bar). Reviews and shipping facts sit near the buy button.",
    hero: "The product photographed in use, with price and the main reason to buy beside it.",
    signature: "Real photos of the product at true scale.",
    sections: ["Product, price, buy", "What is in the box and delivery date", "Details and sizing", "Real reviews", "Returns"],
    components: ["Variant picker with unavailable options shown", "Sticky mobile buy bar that does not cover content"],
    avoid: ["Fake countdown timers", "Discount badges on everything", "Carousel as the hero"] },
  { id: "gift-creative", mode: "persuade", kw: ["!gift", "personalized", "personalised", "custom song", "wedding", "memorial", "anniversary", "birthday", "photo gift", "keepsake", "romantic", "portrait", "*geschenk", "礼物", "定制"],
    palettes: [pal("rose-paper", 355, 0.11, 70, 20, 0.012), pal("evening-plum", 320, 0.1, 75, 320, 0.014), pal("keepsake-teal", 195, 0.08, 45, 80, 0.012)],
    fonts: [font("Young Serif", "Nunito Sans", "Spline Sans Mono", "Warm serif for names and occasions."), font("Gloock", "Karla", "Spline Sans Mono", "Sharper, more premium."), font("Besley", "Figtree", "Spline Sans Mono", "Bookish and calm, good for memorials.")],
    radius: { control: 999, panel: 20 }, density: "spacious",
    layout: "Story first: the occasion, a real example of the result (audio/video/photo), then the three steps to order, then price with what is included.",
    hero: "A real finished example playing or visible on load, captioned with who it was for.",
    signature: "A finished example the visitor can play or zoom, with the details that went into it.",
    sections: ["Finished example + start button + price from", "More examples by occasion", "Three steps to order", "Price, delivery time, changes and refunds", "Words from buyers (real only)", "FAQ"],
    components: ["Audio/video player with a visible play button, no autoplay", "Order steps that keep what was typed", "Price shown before the last step"],
    avoid: ["Generic hearts and sparkles", "Pastel everything with low contrast", "Hiding the price until checkout"] },
  { id: "board-puzzle", mode: "play", kw: ["!solitaire", "!freecell", "!mahjong", "!sudoku", "!chess", "card game", "!crossword", "!minesweeper", "nonogram", "!klondike", "spider solitaire", "board game", "stratego", "checkers", "棋", "纸牌", "麻将", "数独"],
    palettes: [pal("baize", 155, 0.1, 80, 150, 0.014), pal("walnut", 55, 0.09, 190, 60, 0.016), pal("midnight-felt", 235, 0.09, 85, 240, 0.016)],
    fonts: [font("system-ui", "system-ui", "ui-monospace", "The board is the design; no web font to wait for."), font("Besley", "Figtree", "Spline Sans Mono", "A parlour feel for headings only."), font("Gabarito", "Gabarito", "Spline Sans Mono", "Round, friendly numerals.")],
    radius: { control: 8, panel: 12 }, density: "medium",
    layout: "The board is the first screen, sized with min(100vw, 100svh - bars) so it never scrolls on a phone. One slim toolbar (new, undo, hint, timer). Rules and strategy below.",
    hero: "The playable board itself.",
    signature: "A table surface and pieces that look like the physical game.",
    sections: ["Board + toolbar", "Result + play again + share", "Daily deal or levels", "How to play with a diagram", "Strategy tips", "Related games"],
    components: ["Toolbar buttons 44px with text labels", "Pieces distinct by shape and not colour alone", "State saved on reload"],
    avoid: ["Ads or banners above the board", "Tiny tap targets on mobile", "Explaining the rules before letting people play"] },
  { id: "game", mode: "play", kw: ["!game", "!games", "!arcade", "!puzzle", "wordle", "trivia", "play online", "gaming", "bubble shooter", "browser game", "*spiele", "游戏"],
    palettes: [pal("cabinet-violet", 295, 0.17, 95, 285, 0.02), pal("pool-blue", 230, 0.14, 65, 235, 0.02), pal("coin-orange", 50, 0.16, 215, 280, 0.02)],
    fonts: [font("Lilita One", "Nunito", "Spline Sans Mono", "Chunky display for scores and titles."), font("Chango", "Rubik", "Spline Sans Mono", "Loud arcade poster."), font("Gabarito", "Gabarito", "Spline Sans Mono", "Friendly and readable.")],
    radius: { control: 12, panel: 18 }, density: "medium",
    layout: "The game is the first screen and fits a phone without scrolling. Other games are a thumbnail grid below, with real screenshots.",
    hero: "The playable game itself, or on a portal a large tile of today's game with its screenshot.",
    signature: "Real gameplay screenshots as the tiles.",
    sections: ["Play now", "Score, best and share", "More games (thumbnails)", "How to play and controls", "FAQ"],
    components: ["Game frame with fixed aspect-ratio and a fullscreen button", "Tiles with image, name and one tag; whole tile is the link"],
    avoid: ["Ads or banners above the board", "Tiny tap targets on mobile", "Explaining the rules before letting people play"] },
  { id: "fan-site", mode: "read", kw: ["!fan site", "fansite", "fan wiki", "!wiki", "characters", "voice actors", "tier list site", "release date", "countdown", "anime", "movie", "celebrity", "gta", "pokemon", "攻略", "粉丝"],
    palettes: [pal("poster-magenta", 355, 0.17, 200, 300, 0.018), pal("night-cyan", 215, 0.13, 45, 260, 0.02), pal("amber-screen", 70, 0.14, 300, 60, 0.012)],
    fonts: [font("Anybody", "Hanken Grotesk", "Spline Sans Mono", "Variable-width display for titles with a poster feel."), font("Unbounded", "Onest", "Spline Sans Mono", "Wide, loud headings."), SYSTEM],
    radius: { control: 6, panel: 10 }, density: "medium",
    layout: "Answer the question people searched on the first screen, then a browsable grid of characters / entries with images, then updates with dates.",
    hero: "The thing fans came for: the date, the list or the face, large, with its source and last-updated date.",
    signature: "An entry grid in the source material's own visual language, without copying its logo.",
    sections: ["The answer + source + updated date", "Entries grid", "What is confirmed vs rumoured", "Timeline of news", "FAQ"],
    components: ["Entry card: image with fixed ratio, name, one fact", "Confirmed / rumour label in words"],
    avoid: ["Official logos or fonts that suggest an official site", "Rumours styled like facts", "Autoplaying trailers"] },
  { id: "editorial", mode: "read", kw: ["!blog", "!magazine", "!news", "article", "!docs", "documentation", "guide", "newsletter", "博客", "文章", "文档"],
    palettes: [pal("press-blue", 255, 0.1, 30, 250, 0.004), pal("oxblood", 20, 0.11, 220, 20, 0.004), pal("forest", 150, 0.08, 40, 120, 0.004)],
    fonts: [font("Libre Franklin", "Source Serif 4", "Spline Sans Mono", "Newsroom pairing for long reading."), font("Besley", "Figtree", "Spline Sans Mono", "Serif headlines, clean body."), SYSTEM],
    radius: { control: 4, panel: 6 }, density: "medium",
    layout: "Reading column of 60–70ch, generous line-height, a sticky table of contents on wide screens, summary box at the top.",
    hero: "The headline and a one-paragraph answer; author and updated date directly under it.",
    signature: "One original figure, table or screenshot per article.",
    sections: ["Headline, answer, author, date", "Contents", "Body with real examples", "Sources", "Related reading"],
    components: ["Tables and code that scroll inside themselves on mobile", "Captions on every figure"],
    avoid: ["Cream background with terracotta accent and serif display (the default AI 'editorial' look)", "Hairline-rule newspaper grid used as decoration", "Drop caps everywhere"] },
  { id: "ai-tool", mode: "operate", kw: ["!ai tool", "!generator", "ai video", "ai image", "text to", "image to", "photo to", "to video", "!converter", "converts", "convert", "!maker", "online tool", "free tool", "editor", "calculator", "compressor", "remover", "animate", "upscaler", "stl", "with ai", "生成器", "转换", "工具"],
    palettes: [pal("studio-blue", 232, 0.13, 55, 240, 0.008), pal("vermilion", 32, 0.16, 235, 90, 0.004), pal("workbench-green", 158, 0.11, 300, 160, 0.006)],
    fonts: [font("Onest", "Onest", "Spline Sans Mono", "One clear UI family; the result stays the focus."), font("Bricolage Grotesque", "Figtree", "Spline Sans Mono", "Headline with character over a quiet UI face."), SYSTEM],
    radius: { control: 10, panel: 16 }, density: "medium",
    layout: "The tool is the hero: input on the left (or top on mobile), result on the right. Examples of real outputs right under the tool, then how-to, then FAQ.",
    hero: "The working input box with a prefilled example and a visible sample result.",
    signature: "A real before/after pair made by the tool.",
    sections: ["Tool with sample input and result", "Real before/after examples", "How to get a good result", "Limits, formats, price, privacy of uploads", "FAQ"],
    components: ["Dropzone that also is a button, with accepted formats written on it", "Progress with time estimate and cancel", "Result with download and 'try another'"],
    avoid: ["Purple-to-blue gradient blob behind a headline", "Sign-up wall before the first result", "'Unlock the power of AI' copy"] },
  { id: "local-service", mode: "persuade", kw: ["!restaurant", "!cafe", "!salon", "plumber", "lawyer", "agency", "local business", "real estate", "!hotel", "studio", "dentist", "gym", "餐厅", "门店"],
    palettes: [pal("herb", 140, 0.08, 40, 90, 0.01), pal("tile-blue", 240, 0.11, 55, 70, 0.008), pal("terrazzo-red", 18, 0.12, 170, 30, 0.008)],
    fonts: [font("Bricolage Grotesque", "Albert Sans", "Spline Sans Mono", "Shop-sign character in headings."), font("Gloock", "Karla", "Spline Sans Mono", "Refined, for dining and beauty."), SYSTEM],
    radius: { control: 8, panel: 12 }, density: "spacious",
    layout: "Phone, address, opening hours and the booking action reachable in one tap on mobile. Real photos of the place and the team.",
    hero: "A real photo of the place or work with the one action (call, book, get a quote).",
    signature: "Real photos and today's opening hours.",
    sections: ["Photo, what and where, one action", "Services with prices", "Work or menu", "Reviews with source", "Map, hours, contact"],
    components: ["Today's hours highlighted", "Sticky call / book bar on mobile"],
    avoid: ["Stock photography", "Contact info only in the footer", "Auto-playing video backgrounds"] },
  { id: "kids", mode: "play", kw: ["!kids", "!children", "child", "toddler", "preschool", "for parents", "toy", "儿童"],
    palettes: [pal("crayon-orange", 55, 0.15, 235, 80, 0.012), pal("sky", 235, 0.13, 65, 220, 0.012), pal("leaf", 145, 0.13, 20, 100, 0.012)],
    fonts: [font("Baloo 2", "Nunito", "Spline Sans Mono", "Round and big."), font("Fredoka", "Nunito", "Spline Sans Mono", "Softer."), SYSTEM],
    radius: { control: 16, panel: 24 }, density: "spacious",
    layout: "Large, friendly controls; content for parents (safety, price, age) clearly separated from content for kids.",
    hero: "The activity itself, big and tappable.",
    signature: "The activity itself, usable with one finger.",
    sections: ["Activity", "More activities", "For parents: age, safety, price"],
    components: ["Controls at least 56px", "No external links in the child area"],
    avoid: ["Low-contrast pastel text", "Dark patterns around purchases", "Tiny text for parents' info"] },
  { id: "general", mode: "persuade", kw: [],
    palettes: [pal("graphite-blue", 250, 0.11, 40, 250, 0.006), pal("pine", 165, 0.1, 55, 140, 0.006), pal("brick", 30, 0.13, 230, 60, 0.005)],
    fonts: [font("Familjen Grotesk", "Source Sans 3", "Spline Sans Mono", "A neutral starting pair."), SYSTEM, font("Albert Sans", "Albert Sans", "Red Hat Mono", "Single clean family.")],
    radius: { control: 8, panel: 12 }, density: "medium",
    layout: "Two-column hero on desktop (claim and action left, real proof right), single column on mobile; vary section shapes instead of repeating a card grid.",
    hero: "The product or its real output next to a one-sentence claim and one action.",
    signature: "One real artefact from the product that no competitor could put on their page.",
    sections: ["Claim + proof + action", "How it works", "Evidence", "Price or next step", "FAQ"],
    components: ["One primary button style, one secondary", "Lists and tables before cards"],
    avoid: ["Centered headline, three icon cards, gradient background", "Decorative illustrations that show nothing"] },
];
const TONES = { playful: { chroma: 1.25, radius: 1.4 }, calm: { chroma: 0.75, radius: 1.1 }, premium: { chroma: 0.7, radius: 0.6 }, technical: { chroma: 0.9, radius: 0.8 }, bold: { chroma: 1.3, radius: 0.9 }, trustworthy: { chroma: 0.8, radius: 1 } };
// A subject with its own well-known colours beats the preset's rotation.
const CUES = [
  [/solitaire|freecell|klondike|poker|blackjack|card table/, pal("card-table", 155, 0.1, 80, 150, 0.014)],
  [/mahjong|麻将/, pal("mahjong-jade", 170, 0.09, 30, 100, 0.016)],
  [/sudoku|crossword|数独/, pal("pencil-and-paper", 255, 0.12, 75, 90, 0.006)],
  [/pet memorial|memorial|sympathy|condolence/, pal("dusk", 285, 0.06, 75, 280, 0.01)],
  [/wedding|anniversary|valentine|romantic/, pal("rose-paper", 355, 0.11, 70, 20, 0.012)],
  [/christmas|xmas|weihnacht|圣诞/, pal("fir-and-berry", 155, 0.09, 25, 100, 0.01)],
  [/halloween|万圣/, pal("pumpkin-night", 55, 0.16, 300, 300, 0.018)],
  [/garden|plant|eco|sustainab|solar/, pal("leaf", 142, 0.11, 60, 120, 0.008)],
  [/ocean|diving|swim|sailing|water/, pal("deep-water", 225, 0.11, 40, 225, 0.012)],
  [/coffee|bakery|bread/, pal("roast", 55, 0.09, 195, 60, 0.012)],
];
const PAGE_TYPES = [
  ["pricing", /\bpricing page\b|\bpricing table\b|\bplans page\b|定价页/, ["Plans side by side with the price and who each is for", "What every plan includes", "Limits, refunds, cancelling", "Billing FAQ"], "Plan names and prices, the recommended one first."],
  ["checkout", /\bcheckout\b|\border form\b|\border page\b|\bsign[- ]?up\b|下单/, ["Order summary", "Fields, as few as possible", "Total with tax and delivery", "Pay button naming the amount"], "The first field and the total."],
  ["article", /\barticle page\b|\bblog post\b|\barticle\b|\btutorial\b|\bhow[- ]to\b|文章页/, ["Headline + answer + date", "Contents", "Body", "Sources and related"], "Headline and the first lines of the answer."],
  ["detail", /\bdetail page\b|\bproduct page\b|\bentry page\b|\bskill page\b|详情页/, ["Name, what it is, main action", "Proof: image, demo or test result", "Facts table", "Alternatives and related"], "Name, one-line purpose and the main action."],
  ["app-screen", /\bapp screen\b|\bsettings\b|\bdashboard\b|\badmin\b|\bonboarding\b|后台/, ["Page title and primary action", "The main work surface", "Filters and secondary actions", "Empty, loading and error states"], "Title and the first rows of the work surface."],
  ["home", /./, null, null],
];
const MODES = {
  persuade: "Persuade: the first screen must show proof, not just claim it. Display type may carry the voice.",
  operate: "Operate: people come to do a task. Put the task on the first screen; stable layout, scannable, no decorative motion.",
  read: "Read: people come to find or compare. Measure, hierarchy and scanability come first; images only where they inform.",
  play: "Play: the activity is the page. Everything else stays out of its way.",
};
const DE = /[äöüß]|\b(german|deutsch|der|und|für)\b|\.de\b|pruefung|prüfung|gutschein|abitur|telc/, CJK = /[一-鿿぀-ヿ가-힯]/;

const STRUCTURAL = new Set(["directory", "comparison-review", "saas-dashboard"]); // naming the kind of page outweighs naming its topic
function kwRegex(k) {
  const e = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (CJK.test(k)) return new RegExp(e);
  return new RegExp(`(?<![a-z0-9äöüß])${e}(?:s|es)?(?![a-z0-9äöüß])`);
}
function scorePresets(text) {
  const t = String(text || "").toLowerCase().replace(/[_]/g, " ");
  return PRESETS.map((p, order) => {
    const hits = []; let score = 0;
    for (let k of p.kw) {
      const strong = k.startsWith("!"), inside = k.startsWith("*"); if (strong || inside) k = k.slice(1);
      const m = inside ? (t.includes(k) ? { index: t.indexOf(k) } : null) : t.match(kwRegex(k));
      if (!m) continue;
      hits.push(k);
      // words that appear early in a brief usually name the thing itself
      score += (strong || inside ? (STRUCTURAL.has(p.id) ? 4 : 3) : 1.5) + (k.split(" ").length - 1) + (m.index < 60 ? 0.5 : 0);
    }
    return { p, score, hits, order };
  }).sort((a, b) => b.score - a.score || a.order - b.order);
}
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

function buildPalette({ hue, chroma, accentHue, neutralHue, neutralChroma }, brand) {
  if (brand) { const o = rgbToOklch(brand); hue = o.h; chroma = Math.max(0.04, Math.min(0.2, o.C)); neutralHue = o.h; neutralChroma = 0.004; accentHue = (o.h + 150) % 360; }
  const mk = (mode) => {
    const dark = mode === "dark";
    const bg = okl(dark ? 0.17 : 0.985, neutralChroma * (dark ? 1.2 : 0.6), neutralHue);
    const surface = okl(dark ? 0.215 : 1.0, neutralChroma * (dark ? 1.2 : 0), neutralHue);
    const raised = okl(dark ? 0.25 : 0.965, neutralChroma * 1.2, neutralHue);
    const border = okl(dark ? 0.34 : 0.9, neutralChroma * 1.5, neutralHue);
    const text = fitL(dark ? 0.95 : 0.22, neutralChroma * 2, neutralHue, bg, 12, dark ? 1 : -1).color;
    const muted = fitL(dark ? 0.75 : 0.48, neutralChroma * 2.5, neutralHue, raised, 4.6, dark ? 1 : -1).color;
    const primaryRes = fitL(dark ? 0.74 : 0.55, chroma, hue, bg, 3.2, dark ? 1 : -1); // as fill / large text
    const primary = primaryRes.color;
    const onPrimary = contrast(okl(0.99, 0, 0), primary) >= contrast(okl(0.18, 0.02, hue), primary) ? okl(0.99, 0, 0) : okl(0.18, 0.02, hue);
    const primaryText = fitL(primaryRes.L, chroma, hue, raised, 4.6, dark ? 1 : -1).color; // links, small text in brand color
    const accent = fitL(dark ? 0.78 : 0.62, chroma * 0.9, accentHue, bg, 3.0, dark ? 1 : -1).color;
    const sem = (h) => fitL(dark ? 0.78 : 0.5, 0.13, h, bg, 4.6, dark ? 1 : -1).color;
    const P = { bg, surface, raised, border, text, muted, primary, "on-primary": onPrimary, "primary-text": primaryText, accent, success: sem(150), warning: sem(65), danger: sem(25) };
    const out = {}; for (const k in P) out[k] = toHex(P[k]);
    // enforce on-primary >= 4.5 by darkening/lightening primary if needed
    if (contrast(parseColor(out["on-primary"]), parseColor(out.primary)) < 4.5) out.primary = fixForeground(parseColor(out.primary), parseColor(out["on-primary"]), 4.5);
    const checks = [
      ["text", "bg"], ["text", "surface"], ["muted", "bg"], ["muted", "surface"], ["muted", "raised"], ["primary-text", "bg"], ["primary-text", "surface"], ["primary-text", "raised"], ["on-primary", "primary"], ["success", "bg"], ["warning", "bg"], ["danger", "bg"],
    ].map(([f, b]) => { const r = contrast(parseColor(out[f]), parseColor(out[b])); return { fg: f, bg: b, ratio: +r.toFixed(2), aa_text: r >= 4.5 }; });
    checks.push({ fg: "border", bg: "bg", ratio: +contrast(parseColor(out.border), parseColor(out.bg)).toFixed(2), note: "decorative divider; inputs need a 3:1 outline, use --muted for input borders" });
    return { tokens: out, contrast_checks: checks };
  };
  return { light: mk("light"), dark: mk("dark") };
}

const SCALE = (density) => {
  const base = density === "dense" ? 15 : density === "spacious" ? 18 : 16;
  const r = density === "dense" ? 1.2 : 1.25;
  const s = [-2, -1, 0, 1, 2, 3, 4, 5].map(i => Math.max(i === -2 ? 12 : i === -1 ? 14 : 0, Math.round(base * Math.pow(r, i))));
  return { base_px: base, ratio: r, steps_px: { xs: s[0], sm: s[1], base: s[2], lg: s[3], xl: s[4], "2xl": s[5], "3xl": s[6], "4xl": s[7] }, line_height: { body: density === "dense" ? 1.45 : 1.6, heading: 1.15 }, measure: "60-75ch for body text", note: "Fixed px steps with a breakpoint jump for h1; do not scale fonts with vw." };
};

function starterCSS(rc, rp, sc) {
  const t = sc.steps_px;
  return `*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--color-bg);color:var(--color-text);font:${t.base}px/${sc.line_height.body} var(--font-body);-webkit-font-smoothing:antialiased}
h1,h2,h3{font-family:var(--font-display);line-height:${sc.line_height.heading};text-wrap:balance;margin:0 0 .5em}
h1{font-size:${t["2xl"]}px;letter-spacing:-.02em}@media(min-width:768px){h1{font-size:${t["4xl"]}px}}
h2{font-size:${t.xl}px;letter-spacing:-.01em}h3{font-size:${t.lg}px}
p{max-width:68ch;text-wrap:pretty}small,.muted{color:var(--color-muted)}
img,video{max-width:100%;height:auto}
.wrap{width:min(1120px,100% - 32px);margin-inline:auto}
.split{display:grid;gap:var(--space-8);grid-template-columns:minmax(0,1fr)}
@media(min-width:900px){.split{grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);align-items:start}}
section{padding-block:var(--space-12)}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--color-border)}
.table-scroll{overflow-x:auto}
a{color:var(--color-primary-text);text-underline-offset:3px}
code,pre{font-family:var(--font-mono);font-size:.9em}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:${rc}px;border:1px solid transparent;font:600 ${t.sm + 1}px var(--font-body);cursor:pointer;touch-action:manipulation;transition:background-color .15s,border-color .15s}
.btn-primary{background:var(--color-primary);color:var(--color-on-primary)}
.btn-secondary{background:var(--color-surface);color:var(--color-text);border-color:var(--color-border)}
.btn-secondary:hover{border-color:var(--color-muted)}
input,select,textarea{min-height:44px;padding:0 12px;border-radius:${Math.min(rc, 16)}px;border:1px solid var(--color-muted);background:var(--color-surface);color:var(--color-text);font:inherit}
.panel{background:var(--color-surface);border:1px solid var(--color-border);border-radius:${rp}px;padding:24px}
.rows>*{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:baseline;justify-content:space-between;padding:14px 0;border-bottom:1px solid var(--color-border)}
:focus-visible{outline:2px solid var(--color-primary-text);outline-offset:2px}
@media (prefers-reduced-motion: reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}`;
}
const GENERIC = new Set(["system-ui", "ui-monospace"]);
const stack = (name, kind, cjk) => {
  const tail = kind === "mono" ? "ui-monospace,monospace" : `system-ui,${cjk ? '"PingFang SC","Hiragino Sans","Microsoft YaHei","Noto Sans CJK SC",' : ""}sans-serif`;
  return GENERIC.has(name) ? tail : `"${name}",${tail}`;
};
const fontsUrl = f => {
  const names = [...new Set([f.display, f.body])].filter(n => !GENERIC.has(n));
  return names.length ? "https://fonts.googleapis.com/css2?" + names.map(n => "family=" + n.replace(/ /g, "+")).join("&") + "&display=swap" : null;
};

function designDirection(args = {}) {
  const brief = [args.product, args.audience, args.tone, args.notes].filter(Boolean).join(" ");
  if (!brief.trim()) return { error: "Describe the product in `product`, e.g. 'landing page for a free remote MCP server for developers'." };
  const low = brief.toLowerCase();
  const forced = PRESETS.find(p => p.id === String(args.domain || "").toLowerCase());
  const ranked = scorePresets(args.domain && !forced ? args.domain : [args.product, args.notes, args.audience].filter(Boolean).join(" "));
  const top = ranked[0];
  const preset = forced || (top.score > 0 ? top.p : PRESETS.find(p => p.id === "general"));
  const matched = !!forced || top.score > 0;
  const tone = TONES[String(args.tone || "").toLowerCase()] || null;
  let brand = null;
  if (args.brand_color) { brand = parseColor(args.brand_color); if (!brand) return { error: `Could not read brand_color "${args.brand_color}". Use hex like #2563eb, rgb() or oklch().` }; }
  const variant = Math.max(1, Math.min(3, Math.round(+args.variant || 1)));
  // Which palette and fonts: the subject's own colours if it has them, else a stable pick per brief so two products do not look alike.
  const cue = CUES.find(([re]) => re.test(low));
  const palettes = cue ? [cue[1], ...preset.palettes.filter(p => p.name !== cue[1].name)].slice(0, 3) : preset.palettes;
  const seed = hash(low.trim());
  const pi = ((cue ? 0 : seed % palettes.length) + variant - 1) % palettes.length;
  const fi = (variant - 1) % preset.fonts.length;
  const chosen = palettes[pi];
  const scaled = p => ({ ...p, chroma: p.chroma * (tone ? tone.chroma : 1) });
  const palette = buildPalette(scaled(chosen), brand);
  const density = args.density || preset.density;
  const rad = (n) => n >= 999 ? 999 : Math.round(n * (tone ? tone.radius : 1));
  const existing = String(args.existing_fonts || "").split(",").map(s => s.replace(/["']/g, "").trim()).filter(Boolean);
  const fontPair = existing.length
    ? font(existing[0], existing[1] || existing[0], existing[2] || "ui-monospace", "Your current fonts, kept. Changing fonts is a rebrand; fix hierarchy with size, weight and space first.")
    : preset.fonts[fi];
  const cjk = CJK.test(brief) || /\b(chinese|japanese|korean)\b/.test(low);
  const german = !cjk && DE.test(low);
  const css = (mode, sel) => `${sel}{\n${Object.entries(palette[mode].tokens).map(([k, v]) => `  --color-${k}:${v};`).join("\n")}\n}`;
  const cssVars = `${css("light", ":root")}\n${css("dark", ".dark, [data-theme=dark]")}\n@media (prefers-color-scheme: dark){:root:not(.light){${Object.entries(palette.dark.tokens).map(([k, v]) => `--color-${k}:${v};`).join("")}}}\n:root{\n  --font-display:${stack(fontPair.display, "sans", cjk)};\n  --font-body:${stack(fontPair.body, "sans", cjk)};\n  --font-mono:${stack(fontPair.mono, "mono", cjk)};\n  --radius-control:${rad(preset.radius.control)}px;\n  --radius-panel:${rad(preset.radius.panel)}px;\n  --space-1:4px;--space-2:8px;--space-3:12px;--space-4:16px;--space-6:24px;--space-8:32px;--space-12:48px;--space-16:64px;\n}`;
  const typeKey = String(args.page_type || "").toLowerCase();
  const page = PAGE_TYPES.find(p => p[0] === typeKey) || PAGE_TYPES.find(p => p[1].test(low)) || PAGE_TYPES[PAGE_TYPES.length - 1];
  const [pageType, , sections, mobile] = page;
  const alternatives = [1, 2, 3].filter(v => v !== variant).map(v => {
    const p = palettes[((cue ? 0 : seed % palettes.length) + v - 1) % palettes.length];
    const f = preset.fonts[(v - 1) % preset.fonts.length];
    const t = buildPalette(scaled(p), brand).light.tokens;
    return { variant: v, palette: brand ? "your brand colour" : p.name, primary: t.primary, accent: t.accent, bg: t.bg, fonts: existing.length ? "unchanged" : `${f.display} / ${f.body}` };
  });
  const language = cjk ? "CJK text: use the system CJK fonts in the stack (do not web-load a CJK font), body 16px+, line-height 1.7, no italics or letter-spacing on CJK, no uppercase styling."
    : german ? "German: set lang=\"de\" and hyphens:auto on headings and narrow columns; test buttons and nav with long compounds; German text runs about 30% longer than English." : null;
  return {
    brief, preset: preset.id, preset_matched: matched, matched_on: forced ? ["domain"] : (matched ? top.hits : []),
    other_presets: ranked.filter(r => r.score > 0 && r.p !== preset).slice(0, 2).map(r => r.p.id),
    ...(matched ? {} : { hint: `Nothing in the brief named a product type, so this is a neutral direction. Say what the page is, or pass domain: one of ${PRESETS.filter(p => p.id !== "general").map(p => p.id).join(", ")}.` }),
    page_type: pageType, mode: MODES[preset.mode],
    tone: args.tone || null, brand_color: args.brand_color || null,
    palette_name: brand ? "from brand colour" : chosen.name,
    palette, css_variables: cssVars,
    typography: { display: fontPair.display, body: fontPair.body, mono: fontPair.mono, why: fontPair.why, google_fonts_url: fontsUrl(fontPair),
      source: GENERIC.has(fontPair.display) && GENERIC.has(fontPair.body) ? "System fonts: nothing to load." : "Free fonts. Self-host the woff2 files; load only the weights you use.",
      rule: "If the site already has a recognisable font, keep it (pass existing_fonts) and take only the scale.", scale: SCALE(density) },
    radius: { control: rad(preset.radius.control), panel: rad(preset.radius.panel), rule: "Smaller radius on small controls, larger on big panels; never one radius for everything." },
    density, layout: preset.layout, hero: preset.hero, signature: preset.signature,
    sections: sections || preset.sections,
    mobile_first_screen: `At 390x844: ${mobile || preset.hero} The primary action is visible without scrolling; no horizontal scroll.`,
    components: preset.components,
    states: ["empty", "loading", "error with a way out", "success", "very long text"],
    avoid: [...preset.avoid, "Tracked-out ALL-CAPS eyebrow labels above every heading", "Identical rounded cards with the same soft shadow for every section", "Accenting one word of the headline in a different color or italic", "Arrows appended to every button and link"],
    language_notes: language,
    alternatives,
    starter_css: starterCSS(rad(preset.radius.control), rad(preset.radius.panel), SCALE(density)),
    next_steps: ["Compare with `alternatives`; call again with variant 2 or 3 (or brand_color / existing_fonts) if this one does not fit the product.", "Paste css_variables into your stylesheet and reference only the tokens.", "Build the sections in order with real content; skip a section rather than inventing numbers or reviews.", "Run lint_design on the result, fix every error, then look at it at 390px and desktop width."],
  };
}

function checkContrast(args = {}) {
  let pairs = args.pairs;
  if (!Array.isArray(pairs) && args.foreground && args.background) pairs = [{ fg: args.foreground, bg: args.background }];
  if (!Array.isArray(pairs) || !pairs.length) return { error: "Pass pairs: [{ fg: '#777', bg: '#fff' }] (hex, rgb(), hsl() or oklch())." };
  const results = pairs.slice(0, 50).map(p => {
    const f = parseColor(p.fg ?? p.foreground), b = parseColor(p.bg ?? p.background);
    if (!f || !b) return { fg: p.fg, bg: p.bg, error: "unreadable color" };
    const r = contrast(f, b);
    const large = !!p.large_text;
    const need = large ? 3 : 4.5;
    return { fg: p.fg, bg: p.bg, ratio: +r.toFixed(2), aa: r >= need, aaa: r >= (large ? 4.5 : 7), ui_component_3to1: r >= 3,
      fixed_fg: r >= need ? null : fixForeground(f, b, need + 0.05) };
  });
  return { results, rule: "WCAG 2.x: normal text 4.5:1 (AA) / 7:1 (AAA); large text (24px, or 18.66px bold) 3:1 / 4.5:1; UI components and focus rings 3:1." };
}

// ---------- lint ----------
function parseHTML(html) {
  const tags = []; const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g; let m, last = 0;
  const texts = [];
  while ((m = re.exec(html))) {
    if (m.index > last) texts.push({ i: last, text: html.slice(last, m.index) });
    last = re.lastIndex;
    if (!m[2]) continue;
    const name = m[2].toLowerCase(), close = !!m[1];
    const attrs = {}; const ar = /([^\s=/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let a;
    while ((a = ar.exec(m[3] || ""))) attrs[a[1].toLowerCase()] = a[3] ?? a[4] ?? a[5] ?? "";
    tags.push({ name, close, attrs, i: m.index, raw: m[0] });
    if (!close && (name === "script" || name === "style")) {
      const end = html.indexOf(`</${name}`, re.lastIndex);
      if (end > -1) { tags[tags.length - 1].content = html.slice(re.lastIndex, end); re.lastIndex = end; last = end; }
    }
  }
  return { tags, texts };
}
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
function textOf(html, start, name) {
  // inner text of element starting at tag index `start` (best effort)
  const open = html.indexOf(">", start) + 1; let depth = 1, i = open; const re = new RegExp(`<(/?)${name}\\b[^>]*>`, "gi"); re.lastIndex = open; let m;
  while ((m = re.exec(html))) { depth += m[1] ? -1 : 1; if (depth === 0) { i = m.index; break; } }
  return html.slice(open, i);
}
const strip = s => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
const lineOf = (src, i) => src.slice(0, i).split("\n").length;

function cssRules(css) {
  const out = []; const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const re = /([^{}@]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(clean))) {
    const decl = {}; m[2].split(";").forEach(d => { const k = d.indexOf(":"); if (k > 0) decl[d.slice(0, k).trim().toLowerCase()] = d.slice(k + 1).trim(); });
    out.push({ sel: m[1].trim(), decl, i: m.index });
  }
  return out;
}
function resolveVars(val, vars, depth = 0) {
  if (!val || depth > 5) return val;
  return val.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, (_, n, fb) => resolveVars(vars[n] ?? fb ?? "", vars, depth + 1));
}
function firstColor(v) {
  if (!v) return null;
  const m = v.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)|\b(?:white|black)\b/);
  return m ? parseColor(m[0]) : null;
}

const BUZZ = /\b(unlock|supercharge|revolutioni[sz]e|seamless(?:ly)?|elevate your|unleash|game[- ]changer|next[- ]level|cutting[- ]edge|harness the power|in today's fast-paced|effortlessly)\b/gi;

function lintDesign(args = {}) {
  let html = String(args.html || "");
  let css = String(args.css || "");
  if (!html.trim() && !css.trim()) return { error: "Pass `html` (a page or fragment) and optionally `css`. Inline <style> blocks are read too." };
  // Big real pages are mostly script, inline SVG paths and data: URIs. Drop those (keeping line breaks) before giving up.
  const body = s => s.replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/gi, "$1$3");
  if (body(html).length > 400000) {
    const nl = s => s.replace(/[^\n]+/g, "");
    html = html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, o, x, c) => o + nl(x) + c)
      .replace(/(<svg\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/svg>)/gi, (m, o, x, c) => o + ((x.match(/<title[\s\S]*?<\/title>/i) || [""])[0]) + nl(x) + c)
      .replace(/data:[^"') ]{200,}/g, "data:");
  }
  if (body(html).length > 400000 || css.length > 1500000) return { error: "Input too large (over 400 KB of HTML without scripts, or 1.5 MB of CSS). Lint one page or section at a time." };
  const F = []; const add = (severity, rule, message, fix, at) => F.push({ severity, rule, message, fix, ...(at || {}) });
  const { tags } = parseHTML(html);
  const src = html;
  const at = i => ({ line: lineOf(src, i), element: src.slice(i, i + 400).match(/^<(?:[^>"']|"[^"]*"|'[^']*')*>/)?.[0].replace(/\s+/g, " ").slice(0, 140) });
  const named = s => /<img\b[^>]*\salt=(?:"[^"]+"|'[^']+'|[^\s"'>\/]+)/i.test(s) || /aria-label(ledby)?=/i.test(s);
  const notShown = a => "hidden" in a || (a["aria-hidden"] === "true" && a.tabindex === "-1") || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style || "");
  const extCss = css; let inlineCss = "";
  tags.filter(t => t.name === "style" && !t.close && t.content).forEach(t => { inlineCss += "\n" + t.content; });
  css = extCss + "\n" + inlineCss;
  const styleAttrs = tags.filter(t => t.attrs.style).map(t => `x{${t.attrs.style}}`).join("\n");
  // keep only CSS rules that can apply to this markup (framework bundles ship thousands of unused utility classes)
  const used = new Set(["dark", "light"]); tags.forEach(t => (t.attrs.class || "").split(/\s+/).forEach(c => c && used.add(c)));
  const applies = sel => sel.split(",").some(part => { const cls = [...part.matchAll(/\.((?:\\.|[\w-])+)/g)].map(m => m[1].replace(/\\/g, "")); return cls.every(c => used.has(c)); });
  const external = cssRules(extCss).filter(r => /^(:root|html|body|\*)/.test(r.sel) || applies(r.sel));
  const rules = [...external, ...cssRules(inlineCss + "\n" + styleAttrs)];
  const vars = {}; rules.forEach(r => { for (const k in r.decl) if (k.startsWith("--")) vars[k] = vars[k] ?? r.decl[k]; });
  // A variable that is not set on :root and has several values (component variants) cannot be resolved from the source alone.
  const rootVars = new Set(), values = {}; rules.forEach(r => { for (const k in r.decl) if (k.startsWith("--")) { if (/^(:root|html|body)$/.test(r.sel)) rootVars.add(k); (values[k] ??= new Set()).add(r.decl[k]); } });
  const unsure = v => [...String(v || "").matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)].some(m => !rootVars.has(m[1]) && (m[2] || (values[m[1]]?.size || 0) > 1));

  // --- accessibility: structure
  const isDoc = /<html[\s>]/i.test(html);
  if (isDoc) {
    const h = tags.find(t => t.name === "html" && !t.close);
    if (h && !h.attrs.lang) add("error", "html-lang", "<html> has no lang attribute.", 'Add lang="en" (or the page language).', at(h.i));
    if (!tags.some(t => t.name === "main")) add("warn", "landmark-main", "No <main> landmark.", "Wrap the primary content in <main>.");
    const vp = tags.find(t => t.name === "meta" && (t.attrs.name || "").toLowerCase() === "viewport");
    if (!vp) add("error", "viewport", "No viewport meta tag; the page will not be responsive on phones.", '<meta name="viewport" content="width=device-width,initial-scale=1">');
    else if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/i.test(vp.attrs.content || "")) add("error", "zoom-disabled", "Viewport disables zoom.", "Remove user-scalable=no and maximum-scale=1.", at(vp.i));
    if (!tags.some(t => t.name === "title")) add("error", "title", "No <title>.", "Add a descriptive <title>.");
  }
  const heads = tags.filter(t => /^h[1-6]$/.test(t.name) && !t.close);
  const h1s = heads.filter(t => t.name === "h1");
  if (isDoc && h1s.length === 0) add("warn", "h1-missing", "No <h1> on the page.", "Give the page one <h1> that says what it is.");
  if (h1s.length > 1) add("warn", "h1-multiple", `${h1s.length} <h1> elements.`, "Keep one <h1>; demote the others to <h2>.", at(h1s[1].i));
  let prev = 0; heads.forEach(t => { const lv = +t.name[1]; if (prev && lv > prev + 1) add("error", "heading-skip", `Heading jumps from h${prev} to h${lv}.`, `Use h${prev + 1}, or style a lower level to look smaller.`, at(t.i)); prev = lv; });
  const hasScript = tags.some(x => x.name === "script" && !x.close);
  heads.forEach(t => { const inner = textOf(src, t.i, t.name); if (!strip(inner) && !named(inner) && !t.attrs["aria-label"] && !notShown(t.attrs)) { if (t.attrs.id && hasScript) add("tip", "heading-empty", `Empty <${t.name} id="${t.attrs.id}">; fine if a script fills it before it is shown.`, "If no script fills it, give the heading text or remove it.", at(t.i)); else add("error", "heading-empty", `Empty <${t.name}>.`, "Give the heading text or remove it.", at(t.i)); } });

  // images
  tags.filter(t => t.name === "img" && !t.close).forEach(t => {
    if (!("alt" in t.attrs)) add("error", "img-alt", `<img src="${(t.attrs.src || "").slice(0, 60)}"> has no alt.`, 'Describe the image in alt, or alt="" if decorative.', at(t.i));
    if (!t.attrs.width || !t.attrs.height) add("warn", "img-size", "<img> without width and height causes layout shift.", "Add width and height attributes (CSS can still resize).", at(t.i));
  });
  tags.filter(t => t.name === "svg" && !t.close).forEach(t => { if (!t.attrs["aria-hidden"] && !t.attrs["aria-label"] && !t.attrs.role) { const inner = textOf(src, t.i, "svg"); if (!/<title/i.test(inner)) add("tip", "svg-a11y", "Inline <svg> without aria-hidden or a title.", 'Decorative: aria-hidden="true". Meaningful: role="img" plus aria-label.', at(t.i)); } });

  // controls
  const labelsFor = new Set(tags.filter(t => t.name === "label" && t.attrs.for).map(t => t.attrs.for));
  const openLabels = []; const stack = [];
  tags.forEach(t => {
    if (t.name === "label") { if (!t.close) openLabels.push(t); else openLabels.pop(); return; }
    if (["input", "select", "textarea"].includes(t.name) && !t.close) {
      const type = (t.attrs.type || "text").toLowerCase();
      if (["hidden", "submit", "button", "reset", "image"].includes(type)) return;
      // not rendered / not focusable: hidden attribute, aria-hidden, inline display:none or visibility:hidden (e.g. <input type=file hidden> behind a styled button)
      if ("hidden" in t.attrs || t.attrs["aria-hidden"] === "true" || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(t.attrs.style || "")) return;
      const named = t.attrs["aria-label"] || t.attrs["aria-labelledby"] || (t.attrs.id && labelsFor.has(t.attrs.id)) || openLabels.length || t.attrs.title;
      if (!named) add("error", "input-label", `<${t.name}${t.attrs.name ? ` name="${t.attrs.name}"` : ""}> has no label${t.attrs.placeholder ? " (a placeholder is not a label)" : ""}.`, "Add <label for=id> or wrap the control in <label>.", at(t.i));
      if (type === "email" || /email/i.test(t.attrs.name || "")) { if (!t.attrs.autocomplete) add("tip", "autocomplete", "Email input without autocomplete.", 'autocomplete="email".', at(t.i)); }
    }
  });
  tags.filter(t => (t.name === "button" || (t.name === "a" && ("href" in t.attrs || t.attrs.role === "button" || t.attrs.onclick))) && !t.close).forEach(t => { // <a id=x></a> without href is an anchor target, not a link
    const inner = textOf(src, t.i, t.name); const txt = strip(inner);
    const hasAlt = named(inner) || notShown(t.attrs) || t.attrs.class === "hidden";
    if (!txt && !t.attrs["aria-label"] && !t.attrs["aria-labelledby"] && !t.attrs.title && !hasAlt) add("error", t.name === "a" ? "link-name" : "button-name", `<${t.name}> has no accessible name (icon only?).`, "Add visible text or aria-label.", at(t.i));
    if (t.name === "a" && !("href" in t.attrs) && (t.attrs.onclick || t.attrs.role === "button")) add("error", "link-as-button", "<a> without href used as a button.", "Use <button type=button> for actions.", at(t.i));
    if (t.name === "a" && /^\s*(click here|here|read more|learn more|more)\s*$/i.test(txt)) add("warn", "link-text", `Vague link text "${txt}".`, "Say where the link goes, e.g. 'Read the pricing guide'.", at(t.i));
    if (/(→|->|»)\s*$/.test(txt)) add("tip", "arrow-cta", `"${txt}" ends with an arrow.`, "Drop the decorative arrow; a clear verb is enough.", at(t.i));
  });
  tags.filter(t => ["div", "span", "li", "p", "img"].includes(t.name) && !t.close && t.attrs.onclick).forEach(t => add("error", "click-non-button", `<${t.name} onclick> is not keyboard accessible.`, "Use <button> (actions) or <a href> (navigation).", at(t.i)));
  tags.filter(t => !t.close && t.attrs.tabindex && +t.attrs.tabindex > 0).forEach(t => add("warn", "tabindex-positive", `tabindex="${t.attrs.tabindex}" breaks the natural tab order.`, 'Use tabindex="0" or rely on DOM order.', at(t.i)));
  tags.filter(t => (t.name === "video" || t.name === "audio") && !t.close && "autoplay" in t.attrs && !("muted" in t.attrs)).forEach(t => add("error", "autoplay-sound", "Media autoplays with sound.", "Add muted, or do not autoplay.", at(t.i)));
  const ids = {}; tags.forEach(t => { if (!t.close && t.attrs.id) ids[t.attrs.id] = (ids[t.attrs.id] || 0) + 1; });
  Object.entries(ids).filter(([, n]) => n > 1).forEach(([id, n]) => add("error", "duplicate-id", `id="${id}" is used ${n} times.`, "Ids must be unique (labels and ARIA rely on them)."));

  // --- CSS checks
  const partial = !!args.partial_css, partialCss = partial;
  let outlineNone = false; const focusVisible = rules.some(r => /:focus(-visible|-within)?\b/.test(r.sel) && ((r.decl.outline && !/^(none|0)\b/.test(r.decl.outline)) || r.decl["box-shadow"] || r.decl["outline-color"] || r.decl.border || r.decl["border-color"]));
  const fams = new Set(); const colors = new Set(); const bgColors = new Set(); let uppercaseTracked = 0, gradients = 0, vwFont = 0, transAll = 0, softShadow = 0, tiny = 0;
  const pageBg = (() => { for (const r of rules) { if (!/^(html|body|:root)\b/.test(r.sel)) continue; const c = firstColor(resolveVars(r.decl["background-color"] || r.decl.background || r.decl["--bg"] || r.decl["--background"] || "", vars)); if (c && (c.a == null || c.a === 1)) return c; } return { r: 255, g: 255, b: 255, a: 1 }; })();
  // cascade-lite: a rule whose colours are overridden by a later identical selector, or by the same selector under html/body only (body .btn over .btn; .foot a does NOT override a), is not what visitors see
  const paints = o => "color" in o.decl || "background" in o.decl || "background-color" in o.decl;
  const effective = (r, ri) => { const d = { ...r.decl }; rules.forEach((o, oi) => { if (o !== r && paints(o) && ((o.sel === r.sel && oi > ri) || (o.sel.endsWith(" " + r.sel) && /^(?:(?:html|body|:root)\s+)+$/.test(o.sel.slice(0, o.sel.length - r.sel.length))))) { if ("color" in o.decl) d.color = o.decl.color; if ("background" in o.decl || "background-color" in o.decl) { delete d.background; d["background-color"] = o.decl["background-color"] || o.decl.background; } } }); return d; };
  rules.forEach((r, ri) => {
    const d = r.decl;
    if (/^(none|0)\b/.test(d.outline || "") && !/focus-visible/.test(r.sel)) outlineNone = true;
    const ff = d["font-family"] || (d.font && d.font.match(/(?:\d+px|\d+(?:\.\d+)?rem|\d+(?:\.\d+)?em)(?:\/[\d.]+)?\s+(.+)$/)?.[1]);
    if (ff) { const first = resolveVars(ff, vars).replace(/&quot;?|&#39;?/g, "").split(",")[0].replace(/["']/g, "").trim().toLowerCase(); if (first && /^[a-z0-9][a-z0-9 _-]*$/.test(first) && !/^(inherit|initial|system-ui|sans-serif|serif|monospace|ui-monospace|ui-serif|ui-sans-serif|ui-rounded|cursive|-apple-system)$/.test(first) && !/ fallback$/.test(first)) fams.add(first); }
    for (const k in d) { if (k.startsWith("--")) continue; const v = resolveVars(d[k], vars); (v.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)/g) || []).forEach(c => { const p = parseColor(c); if (p) colors.add(toHex(p)); }); }
    for (const k of ["background", "background-color"]) { const c = firstColor(resolveVars(d[k], vars)); if (c && (r.sel.match(/\b(body|html|main|:root)\b/) || /^\.?[\w-]+$/.test(r.sel))) bgColors.add(toHex(c)); }
    for (const k in d) if (/^--(color-)?(bg|background|paper|page)$/.test(k)) { const c = firstColor(resolveVars(d[k], vars)); if (c) bgColors.add(toHex(c)); }
    if (/uppercase/.test(d["text-transform"] || "") && parseFloat(d["letter-spacing"] || "0") > 0.04) uppercaseTracked++;
    for (const k of ["background", "background-image"]) if (/gradient\(/.test(d[k] || "")) gradients++;
    if (/\d(\.\d+)?vw/.test(d["font-size"] || "") && !/clamp\(/.test(d["font-size"])) vwFont++;
    { const fs = (d["font-size"] || "").match(/^(\d+(?:\.\d+)?)px$/); if (fs && +fs[1] < 12) tiny++; }
    if (/\ball\b/.test(d.transition || "") || /\ball\b/.test(d["transition-property"] || "")) transAll++;
    if (/rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0?\.(0[5-9]|1|15)\)/.test(d["box-shadow"] || "")) softShadow++;
    // contrast of color/background declared in same rule
    const ed = paints(r) ? effective(r, ri) : d;
    const fg = firstColor(resolveVars(ed.color, vars)); let bg = firstColor(resolveVars(ed["background-color"] || ed.background, vars));
    // a translucent white (or black) wash under white (or black) text only makes sense on a dark (or light) parent we cannot see: skip it
    const ext = c => c && (c.r >= 240 && c.g >= 240 && c.b >= 240 ? 1 : c.r <= 15 && c.g <= 15 && c.b <= 15 ? -1 : 0);
    const overlayOnUnknown = bg && bg.a != null && bg.a < 1 && ext(bg) !== 0 && ext(bg) === ext(fg);
    const translucent = !!(bg && bg.a != null && bg.a < 1);
    if (translucent) bg = blend(bg, pageBg);
    if (fg && bg && !overlayOnUnknown && !/:disabled|[[](aria-)?disabled/.test(r.sel)) { const cr = contrast(fg, bg); if (cr < 4.5) { const guess = unsure(ed.color) || unsure(ed["background-color"] || ed.background); add(cr < 3 && !translucent && !guess && cr >= 1.1 && !/::?(-moz-)?selection/.test(r.sel) ? "error" : "warn", "contrast", `"${r.sel.slice(0, 60)}": text ${toHex(fg)} on ${toHex(bg)} is ${cr.toFixed(2)}:1 (needs 4.5:1 for normal text)${translucent ? "; the background is translucent, so this assumes it sits on the page background: check the real parent in a browser" : ""}${guess ? "; a color comes from a variable with several values, so check it in a browser" : ""}${cr < 1.1 ? "; text and background are the same color, usually another rule changes one of them" : ""}.`, `Use ${fixForeground(fg, bg, 4.6)} for the text, or 3:1 only if the text is large (24px+).`, null); } }
  });
  // token pair contrast (--ink/--muted only warn: on dark themes --ink is often the page colour, not text): --*text*/--*muted*/--*ink* vs --*bg*/--*surface*/--*paper* within the same rule (theme blocks)
  rules.forEach(r => {
    const keys = Object.keys(r.decl).filter(k => k.startsWith("--"));
    const bgRef = firstColor(resolveVars(r.decl[keys.find(k => /^--(color-)?(bg|background|surface|paper)$/.test(k))] || "", vars)); const fgK = keys.filter(k => /^--(color-)?(text|ink|fg|foreground|text-muted|muted-foreground)$/.test(k) || (/^--(color-)?muted$/.test(k) && bgRef && (() => { const c = firstColor(resolveVars(r.decl[k], vars)); return c && contrast(c, bgRef) >= 2; })())), bgK = keys.filter(k => /^--(color-)?(bg|background|surface|paper|well|raised|card)$/.test(k));
    fgK.forEach(f => bgK.forEach(b => { const fc = firstColor(resolveVars(r.decl[f], vars)), bc = firstColor(resolveVars(r.decl[b], vars)); if (fc && bc) { const cr = contrast(fc, bc); if (cr < 4.5) add(/^--(color-)?(text|fg|foreground|text-muted|muted-foreground)$/.test(f) ? "error" : "warn", "token-contrast", `Theme "${r.sel.slice(0, 40)}": ${f} on ${b} is ${cr.toFixed(2)}:1.`, `Set ${f} to ${fixForeground(fc, bc, 4.6)}.`); } }));
  });
  if (outlineNone && !focusVisible) add(partial ? "tip" : "error", "focus-removed", partial ? "outline is removed, and no :focus-visible style was found in the stylesheets checked (not all were read)." : "outline is removed and no :focus-visible style replaces it.", ":focus-visible{outline:2px solid <brand>;outline-offset:2px}");
  if (!partial && !focusVisible && tags.some(t => ["button", "a", "input"].includes(t.name))) add("warn", "focus-style", "No :focus-visible style; keyboard users rely on the browser default.", "Add a visible :focus-visible ring that matches the design.");
  if (!partial && !/prefers-reduced-motion/.test(css) && /(animation\s*:|@keyframes|transition\s*:)/.test(css)) add("warn", "reduced-motion", "Animations or transitions without a prefers-reduced-motion rule.", "@media (prefers-reduced-motion: reduce){ ... }");
  if (tiny) add("warn", "tiny-text", `${tiny} rule(s) set text below 12px.`, "Keep text at 12px or more (14px+ for anything people must read).");
  if (transAll) add("warn", "transition-all", `transition: all used ${transAll}x.`, "List the properties (opacity, transform, color).");
  if (vwFont) add("warn", "vw-font", "font-size in vw without clamp(): text will not respect zoom and gets tiny on phones.", "Use fixed px/rem steps with a breakpoint, or clamp(min, vw, max).");
  if (fams.size > 3) add("warn", "too-many-fonts", `${fams.size} font families: ${[...fams].join(", ")}.`, "Use one or two families plus a mono.");
  if (colors.size > 30) add("warn", "too-many-colors", `${colors.size} distinct colors painted by CSS rules.`, "Collapse to a token palette (bg, surface, text, muted, border, primary, accent, success/warning/danger).");

  // a font set for the whole page and then replaced by a later page-level rule never shows
  {
    const first = v => resolveVars(v, vars).replace(/!important/, "").split(",")[0].replace(/["']|&quot;?|&#39;?/g, "").trim().toLowerCase();
    const family = r => r.decl["font-family"] || (r.decl.font && r.decl.font.match(/(?:\d+px|\d+(?:\.\d+)?r?em)(?:\/[\d.]+)?\s+(.+)$/)?.[1]);
    const pageSel = s => s.split(",").map(x => x.trim()).filter(x => /^(html|body|:root|:host)$/.test(x));
    const set = [], elsewhere = new Set(); let onBody = null, onRoot = null;
    rules.forEach(r => { const ff = family(r); if (!ff) return; const name = first(ff); if (!name || /^(inherit|initial|unset)$/.test(name)) return; const p = pageSel(r.sel); if (!p.length) { elsewhere.add(name); return; } set.push(name); if (p.includes("body")) onBody = name; else onRoot = name; });
    const shown = onBody || onRoot;
    const lost = [...new Set(set)].filter(n => n !== shown && !elsewhere.has(n) && !/^(system-ui|sans-serif|serif|monospace|ui-sans-serif|-apple-system)$/.test(n));
    if (shown && lost.length && !partialCss) add("warn", "font-overridden", `"${lost[0]}" is set on the page but another page-level rule replaces it with "${shown}", so it never renders.`, "Keep one font-family on body; remove the other rule (and its font files) or fix the order. Confirm the computed font in a browser.");
  }
  // small explicit control heights
  {
    const small = rules.filter(r => /(^|,)\s*(button|input|select|\.btn[\w-]*)\s*(,|$)/.test(r.sel) && !/checkbox|radio|range/.test(r.sel) && ["height", "min-height"].some(k => { const m = (r.decl[k] || "").match(/^(\d+(?:\.\d+)?)px$/); return m && +m[1] > 0 && +m[1] < 32; }));
    if (small.length) add("tip", "tap-target", `Control height under 32px ("${small[0].sel.slice(0, 40)}"); hard to tap on phones.`, "Use 44px for primary controls, never under 24px.");
  }

  // --- craft checks on single rules
  const noSrc = tags.filter(t => t.name === "img" && !t.close && !t.attrs.src && !t.attrs.srcset && !Object.keys(t.attrs).some(k => /^data-.*src/.test(k)));
  noSrc.forEach(t => add(hasScript ? "tip" : "warn", "broken-image", "<img> with no src" + (hasScript ? "; fine only if a script sets it before it is shown." : "."), "Give it a real src or remove it.", at(t.i)));
  let stripes = 0, gradText = 0, bouncy = 0, repeating = 0, justified = 0; const smallBody = [], tight = [], tracked = [];
  rules.forEach(r => {
    const d = r.decl, sel = r.sel.slice(0, 60);
    const bodyish = /(^|,)\s*(html\s+)?(body|p|li)\s*(,|$)/.test(r.sel), root = /(^|,)\s*(html|body)\s*(,|$)/.test(r.sel);
    for (const k of ["border-left", "border-right", "border-inline-start"]) { const m = (d[k] || "").match(/^([3-9]|1\d)px\s+solid\s+(.+)$/); if (m && !/transparent|currentcolor/i.test(m[2]) && !/blockquote|\bpre\b|spinner|loader/i.test(r.sel)) stripes++; }
    if (/text/.test(d["background-clip"] || d["-webkit-background-clip"] || "") && /gradient\(/.test(d.background || d["background-image"] || "")) gradText++;
    for (const m of ((d.transition || "") + " " + (d.animation || "") + " " + (d["transition-timing-function"] || "") + " " + (d["animation-timing-function"] || "")).matchAll(/cubic-bezier\(\s*[\d.-]+\s*,\s*([\d.-]+)\s*,\s*[\d.-]+\s*,\s*([\d.-]+)\s*\)/g)) if (+m[1] < -0.2 || +m[1] > 1.3 || +m[2] < -0.2 || +m[2] > 1.3) bouncy++;
    if (/repeating-(linear|radial|conic)-gradient/.test(d.background || d["background-image"] || "")) repeating++;
    if (d["text-align"] === "justify") justified++;
    const fs = (d["font-size"] || "").match(/^(\d+(?:\.\d+)?)px$/); if (root && fs && +fs[1] < 14) smallBody.push(sel);
    const lh = (d["line-height"] || "").match(/^(\d?\.?\d+)$/); if (bodyish && lh && +lh[1] < 1.3) tight.push(sel);
    const ls = (d["letter-spacing"] || "").match(/^(\d*\.\d+)em$/); if (bodyish && ls && +ls[1] >= 0.08 && !/uppercase/.test(d["text-transform"] || "")) tracked.push(sel);
  });
  if (smallBody.length) add("warn", "body-text-small", `Body text is set below 14px ("${smallBody[0]}").`, "Use 16px for reading text (15px in dense apps).");
  if (tight.length) add("warn", "tight-leading", `Line height under 1.3 on running text ("${tight[0]}").`, "Use 1.45 to 1.7 for body text.");
  if (tracked.length) add("warn", "wide-tracking", `Wide letter-spacing on running text ("${tracked[0]}").`, "Remove it; track only short uppercase labels.");
  if (gradText) add("warn", "tell-gradient-text", "Gradient-filled text: hard to read and a stock generated-page effect.", "Use a solid text token; create emphasis with size or weight.");
  if (stripes) add("tip", "tell-side-stripe", `${stripes} thick colored side border(s) on boxes (the callout-card look).`, "Use a full 1px border, a tinted background or just spacing.");
  if (repeating) add("tip", "tell-stripes", "Decorative repeating-gradient pattern.", "Keep it only if the pattern means something in this product.");
  if (bouncy) add("tip", "bounce-easing", "Overshooting (bounce) easing curve.", "Use a plain ease-out such as cubic-bezier(.2,.7,.2,1).");
  if (justified) add("tip", "justified-text", "text-align: justify leaves uneven word gaps on narrow screens.", "Align left (start).");

  // --- brand spec: colours and fonts outside it
  if (args.brand && typeof args.brand === "object") {
    const spec = [].concat(args.brand.colors || []).map(parseColor).filter(Boolean).map(toHex);
    const allowed = [].concat(args.brand.fonts || []).map(f => String(f).replace(/["']/g, "").trim().toLowerCase()).filter(Boolean);
    if (spec.length) {
      const base = spec.map(h => rgbToOklch(parseColor(h)));
      // greys, white and black are always allowed; tints and shades keep the hue of a brand colour
      const off = [...colors].filter(h => { const o = rgbToOklch(parseColor(h)); if (o.C < 0.035 || o.L > 0.96 || o.L < 0.12) return false; return !base.some(b => b.C >= 0.035 && Math.min(Math.abs(b.h - o.h), 360 - Math.abs(b.h - o.h)) <= 8); });
      if (off.length) add("warn", "off-brand-color", `${off.length} color(s) outside the brand: ${off.slice(0, 8).join(", ")}.`, `Use ${spec.slice(0, 8).join(", ")} or tints of them (keep other hues only for success, warning and error states).`);
      const missing = spec.filter(h => !colors.has(h));
      if (missing.length === spec.length) add("warn", "brand-color-unused", "None of the brand colors is painted.", "Set them as tokens and use the tokens.");
    }
    if (allowed.length) {
      const off = [...fams].filter(f => !allowed.includes(f) && !/mono|code|consolas|menlo|courier/.test(f));
      if (off.length) add("warn", "off-brand-font", `Font(s) outside the brand: ${off.join(", ")}.`, `Use ${[].concat(args.brand.fonts).join(", ")}.`);
    }
  }

  // --- generic AI-design tells
  const colorList = [...colors].map(parseColor).filter(Boolean);
  const cream = [...bgColors].map(parseColor).some(c => { const o = rgbToOklch(c); return o.L > 0.92 && o.L < 0.985 && o.C > 0.008 && o.C < 0.04 && o.h > 55 && o.h < 105; });
  const terra = colorList.some(c => { const o = rgbToOklch(c); return o.L > 0.55 && o.L < 0.75 && o.C > 0.1 && o.h > 28 && o.h < 52; });
  if (cream && terra) add("warn", "tell-cream-terracotta", "Cream background with a terracotta accent: the most common generated-page palette.", "Pick a palette from the product's own world (design_direction gives one).");
  const acid = colorList.some(c => { const o = rgbToOklch(c); return o.C > 0.18 && o.h > 115 && o.h < 150 && o.L > 0.8; }), nearBlack = colorList.some(c => { const o = rgbToOklch(c); return o.L < 0.2 && o.C < 0.02; });
  if (acid && nearBlack) add("tip", "tell-acid-on-black", "Near-black with an acid-green accent: a stock 'developer' look.", "Use it only if the brand really is that.");
  if (uppercaseTracked >= 3) add("warn", "tell-eyebrows", `${uppercaseTracked} tracked-out uppercase label styles (eyebrows above headings).`, "Remove eyebrows that only repeat the heading; let the heading carry the section.");
  if (gradients >= 3) add("warn", "tell-gradients", `${gradients} gradient backgrounds.`, "Use gradients only where they mean something (e.g. a data range).");
  if (softShadow >= 4) add("tip", "tell-card-kit", `The same soft shadow appears on ${softShadow} rules (the SaaS card kit).`, "Vary hierarchy with spacing, borders and size instead of shadowing every box.");
  const visible = strip(html);
  const dots = (visible.match(/ · /g) || []).length; if (dots >= 3) add("tip", "tell-middots", `${dots} middle-dot separators in text.`, "Write the metadata as a sentence or a real list.");
  const numbered = (visible.match(/(^|\s)0[1-9](\s|\.|\/)/g) || []).length; if (numbered >= 3) add("tip", "tell-numbering", "01 / 02 / 03 style numbering.", "Use numbers only when the content is a real sequence.");
  const buzz = [...new Set((visible.match(BUZZ) || []).map(s => s.toLowerCase()))]; if (buzz.length) add("warn", "copy-buzzwords", `Template copy: ${buzz.join(", ")}.`, "Say what the product does, for whom, with a number or example.");
  if (/lorem ipsum/i.test(visible)) add("error", "copy-placeholder", "Lorem ipsum left in the page.", "Write real copy.");
  if (/\.\.\.(?!\w)/.test(visible)) add("tip", "typography-ellipsis", 'Three dots "..." instead of an ellipsis.', "Use …");

  const order = { error: 0, warn: 1, tip: 2 };
  // group repeats of the same rule
  const G = []; const byRule = {};
  for (const f of F) {
    const k = f.rule + "|" + (["contrast", "token-contrast", "heading-skip", "input-label", "button-name", "link-name"].includes(f.rule) ? f.message : "");
    if (byRule[k]) { byRule[k].count++; if (f.line && byRule[k].lines.length < 10) byRule[k].lines.push(f.line); continue; }
    byRule[k] = { ...f, count: 1, lines: f.line ? [f.line] : [] }; delete byRule[k].line; G.push(byRule[k]);
  }
  F.length = 0; G.forEach(g => { if (!g.lines.length) delete g.lines; F.push(g); });
  F.sort((a, b) => order[a.severity] - order[b.severity]);
  const counts = { error: F.filter(f => f.severity === "error").length, warn: F.filter(f => f.severity === "warn").length, tip: F.filter(f => f.severity === "tip").length };
  const score = Math.max(0, 100 - counts.error * 12 - counts.warn * 4 - counts.tip * 1);
  return { score, counts, verdict: counts.error ? "Fix the errors before shipping." : counts.warn ? "Shippable; the warnings are worth fixing." : "Clean.", findings: F,
    stats: { font_families: [...fams], distinct_colors: colors.size, headings: heads.map(h => h.name).join(" > ") },
    limits: "Static check of markup and CSS. It cannot see rendered layout, real contrast over images, or keyboard traps in scripts; check those in a browser." };
}

const CHECKLISTS = {
  "before-build": ["Write the brief: product, audience, the one job of the page, device mix.", "Get tokens from design_direction (or the brand) and use only tokens in components.", "Decide the hero from the product's own world: a live demo, the real output, the product in use.", "Pick at most two font families plus a mono; self-host them.", "Plan the mobile layout first: what is on the first screen at 390px?", "List the states: empty, loading, error, success, long content."],
  "pre-launch": ["lint_design shows 0 errors.", "Every text/background pair is 4.5:1 or better (3:1 for 24px+ text and UI outlines).", "Tab through the page: visible focus everywhere, order matches the layout, no traps.", "390px wide: no horizontal scroll, tap targets 44px, primary action reachable.", "200% zoom still usable; fonts not sized in raw vw.", "prefers-reduced-motion respected; nothing autoplays with sound.", "Images have alt and width/height; below-the-fold images lazy-load.", "Title, meta description and one h1 say what the page is; headings do not skip levels.", "Copy: no template buzzwords, numbers have a source, buttons say what they do.", "Dark mode (if offered): run check_contrast on the dark tokens too."],
};
function designChecklist(args = {}) {
  const stage = String(args.stage || "pre-launch").toLowerCase();
  const list = CHECKLISTS[stage] || CHECKLISTS["pre-launch"];
  return { stage: CHECKLISTS[stage] ? stage : "pre-launch", items: list, stages: Object.keys(CHECKLISTS) };
}

const PIPELINES = [
  { id: "landing-page", title: "Landing page that does not look AI-generated", match: ["landing", "homepage", "marketing site", "website", "portfolio", "hero", "saas page", "product page"],
    steps: [
      { slug: "ui-ux-pro-max", role: "Pick a named style, palette and font pairing from bundled data before building." },
      { slug: "frontend-design", role: "Build the page. Instruction-only and fast; swap for taste-skill if you want photos and a 3-width browser check (slower, needs Node 22 + Chrome)." },
      { slug: "impeccable", role: "Polish pass: critique and fix what its detector flags." },
      { slug: "web-design-guidelines", role: "Pre-ship file:line review of labels, focus, forms." },
      { slug: "web-accessibility", role: "WCAG 2.2 audit and fixes before launch." } ] },
  { id: "app-dashboard", title: "App screens / dashboard with a component library", match: ["dashboard", "admin", "app ui", "saas app", "settings", "table", "form", "web app", "crud"],
    steps: [
      { slug: "design-system", role: "Generate token CSS (primitive → semantic → component) for the brand." },
      { slug: "shadcn-ui", role: "Build screens with shadcn/ui components (needs Node and components.json)." },
      { slug: "ui-styling", role: "Optional: dark mode, theme variables, responsive sections." },
      { slug: "web-design-guidelines", role: "Review before release." },
      { slug: "web-accessibility", role: "Accessibility audit and fixes." } ] },
  { id: "mobile-app", title: "Mobile app UI (React Native / Flutter)", match: ["mobile", "ios", "android", "react native", "flutter", "app screen"],
    steps: [
      { slug: "mobile-design", role: "Platform conventions, touch targets, list performance; includes an audit script." },
      { slug: "ui-ux-pro-max", role: "Optional: style, palette and fonts from bundled data." } ] },
  { id: "slide-deck", title: "Slide deck presented in the browser", match: ["slides", "deck", "presentation", "pitch", "keynote", "all-hands"],
    steps: [
      { slug: "theme-factory", role: "Pick a preset theme so every slide shares one palette and font pair." },
      { slug: "html-slides", role: "Build the HTML deck with keyboard navigation and Chart.js charts." },
      { slug: "data-visualization", role: "Optional: static matplotlib charts for data slides." } ] },
  { id: "brand-kit", title: "Brand kit / design tokens for reuse", match: ["brand", "design system", "tokens", "style guide", "palette", "typography", "theme"],
    steps: [
      { slug: "brand-guidelines", role: "Template for a brand skill (edit SKILL.md to your colors and fonts)." },
      { slug: "design-system", role: "Turn the brand into three-layer token CSS and check for hardcoded values." },
      { slug: "theme-factory", role: "Apply the palette consistently to decks, reports and pages." } ] },
  { id: "marketing-graphics", title: "Banners, social headers, posters", match: ["banner", "ad", "social", "header", "cover", "poster", "flyer", "thumbnail", "display ad"],
    steps: [
      { slug: "banner-design", role: "Several art directions in exact ad/social sizes, exported to PNG (needs a browser/screenshot capability)." },
      { slug: "canvas-design", role: "Print-quality posters and covers as PNG/PDF." },
      { slug: "image-generation", role: "Optional: bitmap assets via OpenAI gpt-image (your API key, billed)." } ] },
  { id: "figma-to-code", title: "Figma design to production code", match: ["figma", "design to code", "handoff", "frame"],
    steps: [
      { slug: "figma-mcp", role: "Official Figma MCP server: read frames, tokens and components." },
      { slug: "figma-implement-design", role: "Workflow for implementing a Figma frame/component in your design system." },
      { slug: "shadcn-ui", role: "Optional: map to shadcn/ui components." },
      { slug: "web-accessibility", role: "Audit the result." } ] },
  { id: "prototype", title: "Clickable prototype / interactive one-file app", match: ["prototype", "mockup", "wireframe", "explore directions", "kanban", "interactive", "single file"],
    steps: [
      { slug: "claude-design-skill", role: "Explore three style directions as HTML design artifacts." },
      { slug: "web-artifacts-builder", role: "Build an interactive single-file React/shadcn app (needs Node 18+, npm)." } ] },
  { id: "generative-art", title: "Generative art / hero visuals", match: ["generative", "art", "p5", "creative coding", "background", "pattern", "visual"],
    steps: [
      { slug: "algorithmic-art", role: "Seeded p5.js piece with sliders and PNG download." },
      { slug: "canvas-design", role: "Turn it into a poster or cover." } ] },
  { id: "image-assets", title: "Image assets and photo fixes", match: ["image", "photo", "picture", "sprite", "mockup image", "retouch", "deblur"],
    steps: [
      { slug: "image-generation", role: "Generate or edit bitmaps (OpenAI key, billed)." },
      { slug: "photo-retouching", role: "Deblur/denoise via fal.ai (key, billed; uploads photos to a third party)." } ] },
  { id: "pre-launch-review", title: "Review an existing page before launch", match: ["review", "audit", "check", "critique", "before launch", "polish", "qa", "accessibility"],
    steps: [
      { slug: "impeccable", role: "Design critique and anti-pattern detection with fixes." },
      { slug: "web-design-guidelines", role: "file:line list against Vercel's interface guidelines." },
      { slug: "web-accessibility", role: "WCAG 2.2 audit with concrete fixes." } ] },
];


const pageUrl = s => `${SITE}/skill/${s}`;
const installUrl = s => `${FILES}/${s}.md`;
const norm = t => String(t || "").toLowerCase();
const STOP = new Set("a an and the for with to of in on my our your i we you it is be that this from by or as at want need make build create help me some use using page".split(" "));
const words = t => norm(t).split(/[^a-z0-9+#.-]+/).filter(w => w.length > 1 && !STOP.has(w));

function installPrompt(s) {
  return `Install the "${s.name}" skill for Google Antigravity.\nFollow the steps at ${installUrl(s.slug)}${s.source_repo ? ` (source: ${s.source_repo})` : ""}.\nIf you cannot open that link, read it in the terminal with curl -s ${installUrl(s.slug)} and run its commands as written; do not write the skill files yourself.\nBefore running anything, show me what you will download and whether it includes scripts, and wait for my OK.\nInstall it into this project (.agents/skills/) unless I say global. When done, check that Antigravity lists it as an installed skill.`;
}
function brief(s, extra = {}) {
  return { slug: s.slug, name: s.name, author: s.author, what_it_does: s.summary, our_verdict: s.verdict || null,
    tested_by_us: s.test_result ? `${s.test_result} — ${s.tested}` : "Static review only (not run yet)",
    good_for: s.good_for, watch_out: s.not_for, safety_flags: s.safety_flags,
    review_page: pageUrl(s.slug), agent_install_guide: installUrl(s.slug), source_repo: s.source_repo || null, ...extra };
}
function score(s, q) {
  const hay = { name: norm(s.name + " " + s.slug), tags: norm(s.tags.join(" ")), body: norm([s.summary, s.verdict, ...s.good_for].join(" ")) };
  let sc = 0;
  for (const w of words(q)) {
    if (hay.name.includes(w)) sc += 5;
    if (hay.tags.includes(w)) sc += 3;
    if (hay.body.includes(w)) sc += 1;
  }
  return sc;
}
function passes(s, c = {}) {
  const f = s.safety_flags.map(norm);
  if (c.offline && f.some(x => x.includes("network"))) return false;
  if (c.no_api_key && f.some(x => x.includes("api key") || x.includes("accounts"))) return false;
  if (c.tested_only && !s.test_result) return false;
  if (c.instructions_only && !f.some(x => x.includes("instructions only"))) return false;
  return true;
}

const TOOLS = [
  { name: "design_direction",
    title: "Design direction and tokens from a brief",
    description: "Start here for any page, app screen or UI. Give a one-line brief that says what the product is and for whom (English, German or Chinese). Returns a ready-to-paste design system for that kind of product: light and dark color tokens with contrast-checked pairs, fonts (or keeps yours), type scale, layout, hero, ordered page sections, what the 390px first screen must show, key components, what to avoid, starter CSS, and two alternative palette/font variants.",
    inputSchema: { type: "object", properties: {
      product: { type: "string", description: "What you are designing, e.g. 'landing page for a free remote MCP server for developers'." },
      audience: { type: "string", description: "Who it is for (optional)." },
      tone: { type: "string", enum: ["playful", "calm", "premium", "technical", "bold", "trustworthy"], description: "Optional tone modifier." },
      brand_color: { type: "string", description: "Optional existing brand color (hex, rgb(), oklch()). The palette is built around it." },
      density: { type: "string", enum: ["dense", "medium", "spacious"], description: "Optional override." },
      variant: { type: "integer", enum: [1, 2, 3], description: "Another palette and font pairing for the same brief." },
      page_type: { type: "string", enum: ["home", "detail", "article", "pricing", "checkout", "app-screen"], description: "Optional; otherwise read from the brief." },
      existing_fonts: { type: "string", description: "Fonts the site already uses, e.g. 'Inter, Georgia' (display, body). They are kept." },
      domain: { type: "string", description: "Optional product type override, e.g. 'directory', 'board-puzzle', 'ai-tool'." } },
      required: ["product"] },
    annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: "lint_design",
    title: "Lint a page for accessibility and generic-AI design tells",
    description: "Review HTML (and CSS) before shipping. Pass html (inline <style> is read), css, or a public url (the page and its stylesheets are fetched). Returns grouped findings with severity, line and a concrete fix: missing labels/alt/names, heading skips, focus removed, zoom disabled, colors or fonts outside a brand spec you pass, low contrast (including theme tokens), vw font sizes, transition: all, too many fonts/colors, template copy, and generated-page tells (cream + terracotta, eyebrow labels, gradient washes, card kit, middle dots, 01/02/03). Fix errors, re-run until clean.",
    inputSchema: { type: "object", properties: {
      html: { type: "string", description: "Full page or fragment." }, css: { type: "string", description: "Extra CSS (optional)." },
      url: { type: "string", description: "Public http(s) URL to fetch and lint instead of html." },
      brand: { type: "object", description: "Your brand spec, to find colors and fonts that stray from it.", properties: { colors: { type: "array", items: { type: "string" } }, fonts: { type: "array", items: { type: "string" } } } } } },
    annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "lint_batch",
    title: "Lint many pages at once (site audit, regression check)",
    description: "Run lint_design on up to 40 public URLs in one call and get a summary table: score, error/warn counts and the error messages per page, plus totals and the most common rules. To check that a change did not break anything, pass the previous result's pages array as baseline: every page then lists the errors that are new and the ones that are gone, and no_new_errors tells you if the run is clean.",
    inputSchema: { type: "object", properties: {
      urls: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 40, description: "Public http(s) URLs, e.g. the home pages of all your sites." },
      baseline: { type: "array", items: { type: "object" }, description: "Optional: the pages array from an earlier lint_batch result. Each page is compared with the same URL in it." } },
      required: ["urls"] },
    annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "lint_compare",
    title: "Compare two versions of a page (before / after)",
    description: "Lint two versions of a page and return only what changed: score before and after, findings that are new, findings that are gone, and no_new_errors. Each side is a url, or html (with optional css). Use it after a redesign or a fix to prove nothing got worse, or to compare a draft with the live page.",
    inputSchema: { type: "object", properties: {
      before: { type: "object", description: "{ url } or { html, css }", properties: { url: { type: "string" }, html: { type: "string" }, css: { type: "string" } } },
      after: { type: "object", description: "{ url } or { html, css }", properties: { url: { type: "string" }, html: { type: "string" }, css: { type: "string" } } } },
      required: ["before", "after"] },
    annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "check_contrast",
    title: "WCAG contrast for color pairs, with fixes",
    description: "Exact WCAG 2.x contrast ratios for up to 50 foreground/background pairs (hex, rgb(), hsl(), oklch(), alpha blended). Returns AA/AAA pass and, for failures, the nearest passing foreground color in the same hue.",
    inputSchema: { type: "object", properties: { pairs: { type: "array", items: { type: "object", properties: { fg: { type: "string" }, bg: { type: "string" }, large_text: { type: "boolean" } }, required: ["fg", "bg"] } } }, required: ["pairs"] },
    annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: "design_checklist",
    title: "Design checklist for a stage",
    description: "Short, concrete checklist: before-build (brief, tokens, hero, fonts, mobile, states) or pre-launch (lint, contrast, keyboard, 390px, zoom, motion, images, headings, copy, dark mode).",
    inputSchema: { type: "object", properties: { stage: { type: "string", enum: ["before-build", "pre-launch"] } } },
    annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: "writing_direction",
    title: "Plan an article before writing it",
    description: "Start here for any blog post or article. Give the topic, keywords and what first-hand material you have. Returns title and hook options, voice rules that avoid AI-sounding prose (pass a sample to match your own), an outline with what goes in each section, image plan, keyword and internal-link plan, and what evidence is still missing.",
    inputSchema: { type: "object", properties: {
      topic: { type: "string", description: "What the article is about, e.g. 'how our one-click skill install works'." },
      keywords: { type: "array", items: { type: "string" }, description: "Search terms, main one first." },
      audience: { type: "string" },
      article_type: { type: "string", enum: ["how-to", "case-study", "comparison", "explainer"] },
      evidence: { type: "array", items: { type: "string" }, description: "Your own material: screenshots, measured numbers, failures." },
      internal_links: { type: "array", items: { type: "object", properties: { url: { type: "string" }, title: { type: "string" } } } },
      product_url: { type: "string", description: "Your tool or product page the article should lead to." },
      voice_sample: { type: "string", description: "A paragraph or two you wrote yourself; the article should sound like it." } },
      required: ["topic"] },
    annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: "lint_article",
    title: "Check an article draft",
    description: "Review a blog post before publishing. Pass markdown, html or a public url, plus keywords. Finds a weak or buried hook, missing images, no first-hand evidence, walls of text, keyword gaps, sections without proof and AI-writing tells: stock phrases, not-X-but-Y contrasts, staged openers, chat leftovers, inflated claims, unnamed experts, dash and heading habits (mostly English, some Chinese).",
    inputSchema: { type: "object", properties: {
      markdown: { type: "string" }, html: { type: "string" }, url: { type: "string" },
      keywords: { type: "array", items: { type: "string" }, description: "Search terms, main one first." },
      title: { type: "string", description: "Title, if the draft does not carry it." },
      voice_sample: { type: "string", description: "Your own writing; if it uses dashes they are not flagged." } } },
    annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "find_design_skills",
    title: "Find design skills for a task",
    description: "Search a curated, hand-tested library of agent skills for UI/UX, frontend, slides, branding, banners, Figma and image work. Describe what you are building; returns the best-matching skills with our hands-on verdict, test result, safety flags and an agent-ready install guide URL. Use before installing a design skill so you pick one that was actually tested.",
    inputSchema: { type: "object", properties: {
      task: { type: "string", description: "What the user wants to design or build, e.g. 'landing page for a fintech app' or 'pitch deck with charts'." },
      offline: { type: "boolean", description: "Only skills that make no network calls." },
      no_api_key: { type: "boolean", description: "Exclude skills that need an API key or act in third-party accounts." },
      tested_only: { type: "boolean", description: "Only skills we ran ourselves (not static review only)." },
      instructions_only: { type: "boolean", description: "Only instruction-only skills (no scripts)." },
      limit: { type: "integer", minimum: 1, maximum: 10, description: "Max results (default 5)." } },
      required: ["task"] },
    annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: "get_design_pipeline",
    title: "Get a skill pipeline for a design goal",
    description: "Return an ordered combination of design skills for a goal (landing page, app dashboard, mobile app, slide deck, brand kit, banners/posters, Figma to code, prototype, generative art, image assets, pre-launch review): which skill to use at each step and why. Pass a free-text goal or one of the pipeline ids.",
    inputSchema: { type: "object", properties: { goal: { type: "string", description: "Free text goal or pipeline id (e.g. 'landing-page')." } }, required: ["goal"] },
    annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: "get_skill",
    title: "Get one design skill with install instructions",
    description: "Full review of one skill by slug: verdict, what we tested and when, good-for / watch-out, safety review, source repo, plus a ready-to-paste install prompt for Google Antigravity and the URL of the agent-readable install guide.",
    inputSchema: { type: "object", properties: { slug: { type: "string", description: "Skill slug, e.g. 'ui-ux-pro-max'. Use find_design_skills or list_design_skills to get slugs." } }, required: ["slug"] },
    annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: "list_design_skills",
    title: "List all design skills in the library",
    description: "Compact list of every design skill in the library (slug, name, one-line purpose, tested or not, safety flags) and all pipeline ids.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false } },
];

const S = { type: "string" }, N = { type: "number" }, B = { type: "boolean" }, A = { type: "array" }, O = { type: "object" };
const SN = { type: ["string", "null"] }, ON = { type: ["object", "null"] };
const FOOT = { library: S, data_updated: S, note: S };
const OUTPUT = {
  design_direction: { brief: S, preset: S, preset_matched: B, matched_on: A, other_presets: A, hint: S, page_type: S, mode: S, palette_name: S, signature: S, sections: A, mobile_first_screen: S, components: A, states: A, language_notes: SN, alternatives: A, tone: SN, brand_color: SN, palette: O, css_variables: S, typography: O, radius: O, density: S, layout: S, hero: S, avoid: A, starter_css: S, next_steps: A, ...FOOT },
  lint_design: { fetched: O, score: N, counts: O, verdict: S, findings: A, stats: O, limits: S, more: S },
  lint_batch: { summary: O, pages: A, note: S, limits: S, more: S },
  lint_compare: { score: O, counts: O, no_new_errors: B, new_findings: A, gone_findings: A, unchanged: N, more: S },
  check_contrast: { results: A, rule: S, more: S },
  writing_direction: { topic: S, article_type: S, audience: SN, primary_keyword: S, ready_to_write: B, evidence_needed: A, title_options: A, title_rules: S, hook_options: A, first_screen: A, outline: A, faq: A, image_plan: O, keyword_plan: O, internal_link_plan: { type: ["array", "string"] }, structure_rules: A, voice_rules: A, voice_from_sample: ON, voice_credit: S, avoid: A, next_steps: A, more: S },
  lint_article: { fetched: O, score: N, counts: O, verdict: S, findings: A, stats: O, ruler: ON, limits: S, more: S },
  design_checklist: { stage: S, items: A, stages: A, more: S },
  find_design_skills: { task: S, results: A, suggested_pipeline: ON, hint: S, ...FOOT },
  get_design_pipeline: { pipeline: ON, available: A, other_pipelines: A, ...FOOT },
  get_skill: { slug: S, name: S, what_it_does: S, our_verdict: SN, tested_by_us: S, safety_flags: A, review_page: S, agent_install_guide: S, source_repo: SN, install_prompt_for_antigravity: S, ...FOOT },
  list_design_skills: { count: N, skills: A, pipelines: A, ...FOOT },
};
for (const t of TOOLS) t.outputSchema = { type: "object", properties: OUTPUT[t.name] };

const PROMPTS = [
  { name: "prelaunch_design_review", title: "Review a page before launch",
    description: "Lint a page, fix every error, then check contrast and re-lint.",
    arguments: [{ name: "page", description: "Public URL of the page, or a file path in your project.", required: true }],
    text: a => `Review this page before launch: ${a.page}\n1. Call lint_design (url for a public page; otherwise pass the HTML and CSS).\n2. Fix every error, then the warnings that matter.\n3. Call check_contrast for every color pair you changed.\n4. Call lint_compare (before / after) and confirm no_new_errors.\nReport what you changed.` },
  { name: "new_page_direction", title: "Design a new page from a brief",
    description: "Get a design direction first, build to its tokens, then lint.",
    arguments: [{ name: "brief", description: "One line: what the page is and who it is for.", required: true }],
    text: a => `Design this page: ${a.brief}\n1. Call design_direction with this brief.\n2. Build using only the returned tokens, fonts and layout, and avoid what it lists.\n3. Call lint_design on the HTML and fix every error.` },
];

const MORE = SITE + "/design-skills-mcp?src=mcp";
const footer = { library: MORE, data_updated: DATA_UPDATED, note: "Verdicts and tests are by antigravityskills.org. Skill files are not redistributed; install from the source repo via the install guide." };
const ok = obj => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 1) }], structuredContent: obj });
const toolErr = msg => ({ content: [{ type: "text", text: msg }], isError: true });

// Read at most max bytes of a response, so a huge or endless body cannot tie up the Worker.
async function readCapped(r, max) {
  if (!r.body) return "";
  const reader = r.body.getReader(), dec = new TextDecoder(); let out = "", n = 0;
  while (n < max) { const { done, value } = await reader.read(); if (done) break; n += value.length; out += dec.decode(value, { stream: true }); }
  if (n >= max) await reader.cancel().catch(() => {});
  return out.slice(0, max);
}
const FETCH_MS = 10000;
async function fetchForLint(u, maxSheets = 12) {
  let url; try { url = new URL(u); } catch { return { error: "url is not a valid URL" }; }
  if (!/^https?:$/.test(url.protocol)) return { error: "Only http(s) URLs." };
  const r = await fetch(url.toString(), { headers: { "User-Agent": "DesignSkillsMCP-lint/2.0 (+https://www.antigravityskills.org/design-skills-mcp)", Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(FETCH_MS) }).catch(e => ({ ok: false, status: 0, why: e && e.name === "TimeoutError" ? "timed out" : "failed" }));
  if (!r.ok) return { error: r.why ? `Fetching the page ${r.why}.` : `Fetching the page returned HTTP ${r.status}.` };
  let html; try { html = await readCapped(r, 3000000); } catch (e) { return { error: "Reading the page timed out or failed." }; } let css = "";
  const links = [...html.matchAll(/<link[^>]+rel=["']?stylesheet["']?[^>]*>/gi)].map(m => (m[0].match(/href=["']([^"']+)["']/i) || [])[1]).filter(Boolean);
  const take = links.slice(0, maxSheets); let read = 0;
  for (const h of take) { if (css.length > 1200000) break; try { const cr = await fetch(new URL(h, url).toString(), { signal: AbortSignal.timeout(FETCH_MS) }); if (cr.ok) { css += "\n" + await readCapped(cr, 300000); read++; } } catch (e) {} }
  return { html, css, partial_css: read < links.length, fetched: { page: url.toString(), stylesheets: read, stylesheets_on_page: links.length } };
}
const fkey = f => `${f.rule}: ${f.message}`;
const normUrl = u => { try { const x = new URL(u); return (x.host.replace(/^www\./, "") + x.pathname.replace(/\/$/, "")).toLowerCase(); } catch { return String(u).toLowerCase(); } };
async function mapLimit(items, n, fn) { const out = new Array(items.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch (e) { out[k] = { error: String(e && e.message || e) }; } } })); return out; }
async function lintSide(side, maxSheets) {
  let input = side || {};
  if (input.url && !input.html) { let f; try { f = await fetchForLint(input.url, maxSheets); } catch (e) { return { error: "Fetching failed: " + (e && e.message || e) }; } if (f.error) return { error: f.error }; input = { html: f.html, css: (f.css || "") + (side.css || ""), partial_css: f.partial_css }; }
  if (!input.html && !input.css) return { error: "Give a url, or html (and css)." };
  const r = lintDesign(input); return r.error ? { error: r.error } : r;
}
async function callTool(name, a = {}) {
  if (name === "design_direction") { const r = designDirection(a); return r.error ? toolErr(r.error) : ok({ ...r, ...footer }); }
  if (name === "check_contrast") { const r = checkContrast(a); return r.error ? toolErr(r.error) : ok({ ...r, more: MORE }); }
  if (name === "design_checklist") return ok({ ...designChecklist(a), more: MORE });
  if (name === "lint_batch") {
    const urls = [...new Set((Array.isArray(a.urls) ? a.urls : []).map(u => String(u).trim()).filter(Boolean))];
    if (!urls.length) return toolErr("Pass urls: an array of 1 to 40 public URLs.");
    if (urls.length > 40) return toolErr("At most 40 URLs per call.");
    const base = {}; (Array.isArray(a.baseline) ? a.baseline : []).forEach(p => { if (p && p.url) base[normUrl(p.url)] = p; });
    const pages = await mapLimit(urls, 6, u => lintSide({ url: u }, 4));
    const rows = pages.map((r, i) => {
      const row = { url: urls[i] };
      if (r.error) return { ...row, fetch_error: r.error };
      Object.assign(row, { score: r.score, error: r.counts.error, warn: r.counts.warn, tip: r.counts.tip, errors: r.findings.filter(f => f.severity === "error").map(fkey) });
      const b = base[normUrl(urls[i])];
      if (b && Array.isArray(b.errors)) { row.new_errors = row.errors.filter(k => !b.errors.includes(k)); row.fixed_errors = b.errors.filter(k => !row.errors.includes(k)); if (typeof b.score === "number") row.score_change = row.score - b.score; }
      return row;
    });
    const ok_rows = rows.filter(r => !r.fetch_error), scores = ok_rows.map(r => r.score).sort((x, y) => x - y);
    const rules = {}; ok_rows.forEach(r => r.errors.forEach(k => { const rule = k.split(":")[0]; rules[rule] = (rules[rule] || 0) + 1; }));
    const summary = { pages: rows.length, fetched: ok_rows.length, failed: rows.length - ok_rows.length,
      average_score: scores.length ? +(scores.reduce((x, y) => x + y, 0) / scores.length).toFixed(1) : null,
      median_score: scores.length ? scores[Math.floor(scores.length / 2)] : null,
      total_errors: ok_rows.reduce((x, r) => x + r.error, 0), pages_with_errors: ok_rows.filter(r => r.error).length,
      top_error_rules: Object.entries(rules).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([rule, n]) => ({ rule, n })) };
    if (Object.keys(base).length) { summary.new_errors = ok_rows.reduce((x, r) => x + (r.new_errors ? r.new_errors.length : 0), 0); summary.fixed_errors = ok_rows.reduce((x, r) => x + (r.fixed_errors ? r.fixed_errors.length : 0), 0); summary.no_new_errors = summary.new_errors === 0; }
    rows.sort((x, y) => (x.fetch_error ? -1 : 0) - (y.fetch_error ? -1 : 0) || (x.score ?? 0) - (y.score ?? 0));
    return ok({ summary, pages: rows, more: MORE, note: "Static check only (no rendering). Keep this result and pass pages as baseline next time to see new and fixed errors.", limits: "Up to 40 URLs; each page and up to 4 stylesheets are fetched." });
  }
  if (name === "lint_compare") {
    if (!a.before || !a.after) return toolErr("Pass before and after, each { url } or { html, css }.");
    const [b, f] = await Promise.all([lintSide(a.before), lintSide(a.after)]);
    if (b.error) return toolErr("before: " + b.error); if (f.error) return toolErr("after: " + f.error);
    const bk = new Map(b.findings.map(x => [x.severity + "|" + fkey(x), x])), fk = new Map(f.findings.map(x => [x.severity + "|" + fkey(x), x]));
    const added = [...fk].filter(([k]) => !bk.has(k)).map(([, x]) => ({ severity: x.severity, rule: x.rule, message: x.message, fix: x.fix }));
    const removed = [...bk].filter(([k]) => !fk.has(k)).map(([, x]) => ({ severity: x.severity, rule: x.rule, message: x.message }));
    const sev = { error: 0, warn: 1, tip: 2 }; added.sort((x, y) => sev[x.severity] - sev[y.severity]); removed.sort((x, y) => sev[x.severity] - sev[y.severity]);
    return ok({ score: { before: b.score, after: f.score, change: f.score - b.score }, counts: { before: b.counts, after: f.counts },
      no_new_errors: !added.some(x => x.severity === "error"), new_findings: added, gone_findings: removed, unchanged: [...fk.keys()].filter(k => bk.has(k)).length, more: MORE });
  }
  if (name === "lint_design") {
    let input = a, fetched = null;
    if (a.url && !a.html) { const f = await fetchForLint(a.url); if (f.error) return toolErr(f.error); input = { html: f.html, css: (f.css || "") + (a.css || ""), partial_css: f.partial_css, brand: a.brand }; fetched = f.fetched; }
    const r = lintDesign(input); if (r.error) return toolErr(r.error);
    return ok({ ...(fetched ? { fetched } : {}), ...r, more: MORE });
  }
  if (name === "writing_direction") { const r = writingDirection(a); return r.error ? toolErr(r.error) : ok({ ...r, more: MORE }); }
  if (name === "lint_article") {
    let input = a, fetched = null;
    if (a.url && !a.html && !a.markdown) { const f = await fetchForLint(a.url, 0); if (f.error) return toolErr(f.error); input = { ...a, html: f.html }; fetched = { page: f.fetched.page }; }
    const r = lintArticle(input); if (r.error) return toolErr(r.error);
    return ok({ ...(fetched ? { fetched } : {}), ...r, more: MORE });
  }
  if (name === "find_design_skills") {
    const task = String(a.task || "").slice(0, 500);
    if (!task.trim()) return toolErr("task is required");
    const limit = Math.min(Math.max(parseInt(a.limit) || 5, 1), 10);
    const p = matchPipeline(task);
    const inP = new Set(p ? p.steps.map(st => st.slug) : []);
    const ranked = SKILLS.filter(s => passes(s, a)).map(s => [score(s, task) + (inP.has(s.slug) ? 6 : 0), s]).filter(x => x[0] > 2)
      .sort((x, y) => y[0] - x[0] || (y[1].test_result ? 1 : 0) - (x[1].test_result ? 1 : 0)).slice(0, limit).map(x => brief(x[1]));
    return ok({ task, results: ranked, suggested_pipeline: p ? { id: p.id, title: p.title, steps: p.steps.map(st => st.slug) } : null,
      hint: ranked.length ? "Call get_skill for the install prompt, or get_design_pipeline for the full combination." : "No match. Call list_design_skills to see everything.", ...footer });
  }
  if (name === "get_design_pipeline") {
    const p = matchPipeline(String(a.goal || ""));
    if (!p) return ok({ goal: a.goal, pipeline: null, available: PIPELINES.map(x => ({ id: x.id, title: x.title })), ...footer });
    return ok({ goal: a.goal, pipeline: { id: p.id, title: p.title,
      steps: p.steps.map((st, i) => { const s = BY[st.slug]; return { step: i + 1, slug: s.slug, name: s.name, why: st.role,
        tested_by_us: s.test_result ? `${s.test_result} (${s.tested})` : "Static review only", safety_flags: s.safety_flags,
        review_page: pageUrl(s.slug), agent_install_guide: installUrl(s.slug) }; }) },
      other_pipelines: PIPELINES.filter(x => x.id !== p.id).map(x => x.id), ...footer });
  }
  if (name === "get_skill") {
    const s = BY[norm(a.slug).trim()];
    if (!s) return toolErr(`Unknown slug "${a.slug}". Available: ${SKILLS.map(x => x.slug).join(", ")}`);
    return ok({ ...brief(s, { tags: s.tags, reviewed: s.reviewed, safety_review: s.safety,
      install_prompt_for_antigravity: installPrompt(s),
      install_paths: "Antigravity loads skills from .agents/skills/ in the project or ~/.gemini/config/skills/ globally." }), ...footer });
  }
  if (name === "list_design_skills") {
    return ok({ count: SKILLS.length, skills: SKILLS.map(s => ({ slug: s.slug, name: s.name, purpose: s.summary.split(/(?<=\.)\s/)[0],
      tested_by_us: !!s.test_result, safety_flags: s.safety_flags })), pipelines: PIPELINES.map(x => ({ id: x.id, title: x.title })), ...footer });
  }
  return null;
}
function matchPipeline(goal) {
  const g = norm(goal).trim();
  const exact = PIPELINES.find(p => p.id === g);
  if (exact) return exact;
  let best = null, bs = 0;
  for (const p of PIPELINES) { const sc = p.match.filter(m => g.includes(m)).length * 2 + words(g).filter(w => p.title.toLowerCase().includes(w)).length;
    if (sc > bs) { bs = sc; best = p; } }
  return best;
}

// Per-IP limits (Cloudflare rate limiting bindings; absent in local stdio and tests).
async function overLimit(env, ip, name) {
  if (!ip) return false;
  try {
    if (env.RL && !(await env.RL.limit({ key: ip })).success) return true;
    if (name === "lint_batch" && env.RL_BATCH && !(await env.RL_BATCH.limit({ key: ip })).success) return true;
  } catch (e) {}
  return false;
}
async function rpc(msg, env, ctx, ip) {
  if (msg && (msg.method === "tools/call")) await loadSkills();
  const { id, method, params = {} } = msg || {};
  const res = r => ({ jsonrpc: "2.0", id, result: r });
  const err = (code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof method !== "string") return err(-32600, "Invalid Request");
  if (id === undefined) return null; // notification
  switch (method) {
    case "initialize": {
      const v = PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[0];
      track(env, "initialize", (params.clientInfo && params.clientInfo.name) || "");
      return res({ protocolVersion: v, capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } }, serverInfo: SERVER,
        instructions: "Design tools for coding agents. Workflow: 1) design_direction with a one-line brief to get tokens, fonts, layout and what to avoid; 2) build; 3) lint_design on the HTML (or url) and fix every error; 4) check_contrast for any new color pair; 5) lint_batch to audit many pages (pass the last result as baseline to see new and fixed errors) and lint_compare to check a before/after pair. For blog posts and articles: writing_direction before writing, lint_article on the draft. For installable design skills use get_design_pipeline / find_design_skills / get_skill. All tools are read-only." });
    }
    case "ping": return res({});
    case "tools/list": return res({ tools: TOOLS });
    case "tools/call": {
      if (await overLimit(env, ip, params.name)) {
        track(env, "rate_limited", String(params.name).slice(0, 60));
        return res(toolErr("Rate limit reached (30 tool calls a minute, 5 of them lint_batch). Wait 60 seconds and try again."));
      }
      const out = await callTool(params.name, params.arguments || {});
      if (!out) return err(-32602, `Unknown tool: ${params.name}`);
      track(env, params.name, JSON.stringify(params.arguments || {}).slice(0, 200));
      return res(out);
    }
    case "resources/list": return res({ resources: [] });
    case "prompts/list": return res({ prompts: PROMPTS.map(({ text, ...p }) => p) });
    case "prompts/get": {
      const p = PROMPTS.find(x => x.name === params.name);
      if (!p) return err(-32602, `Unknown prompt: ${params.name}`);
      const a = params.arguments || {}, missing = p.arguments.find(x => x.required && !a[x.name]);
      if (missing) return err(-32602, `Missing argument: ${missing.name}`);
      track(env, "prompt:" + p.name, "");
      return res({ description: p.description, messages: [{ role: "user", content: { type: "text", text: p.text(a) } }] });
    }
    default: return err(-32601, `Method not found: ${method}`);
  }
}
function track(env, event, detail) {
  try { env.EVENTS && env.EVENTS.writeDataPoint({ blobs: [event, detail], doubles: [1], indexes: [event] }); } catch (e) {}
}
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization", "Access-Control-Expose-Headers": "Mcp-Session-Id" };
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...CORS, ...h } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === "/mcp" || url.pathname === "/mcp/") {
      if (req.method === "GET") return new Response("This MCP server uses Streamable HTTP with JSON responses; POST JSON-RPC here.", { status: 405, headers: { Allow: "POST", ...CORS } });
      if (req.method === "DELETE") return new Response(null, { status: 204, headers: CORS });
      if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
      let body;
      try { body = await req.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
      const ip = req.headers.get("cf-connecting-ip") || "";
      if (Array.isArray(body)) {
        if (body.length > 20) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "At most 20 messages per batch." } }, 400);
        const out = (await Promise.all(body.map(m => rpc(m, env, ctx, ip)))).filter(Boolean);
        return out.length ? json(out) : new Response(null, { status: 202, headers: CORS });
      }
      const out = await rpc(body, env, ctx, ip);
      return out ? json(out) : new Response(null, { status: 202, headers: CORS });
    }
    if (url.pathname === "/.well-known/mcp.json" || url.pathname === "/server.json") {
      return json({ name: SERVER.name, title: SERVER.title, version: SERVER.version, transport: "streamable-http", url: url.origin + "/mcp",
        tools: TOOLS.map(t => t.name), homepage: SITE + "/design-skills-mcp" });
    }
    if (url.pathname === "/") {
      await loadSkills();
      return new Response(`<!doctype html><meta charset=utf-8><title>Design Skills MCP</title><body style="font:16px/1.5 system-ui;max-width:640px;margin:40px auto;padding:0 16px"><h1>Design Skills MCP</h1><p>Free remote MCP server with ${SKILLS.length} hand-tested design skills and ${PIPELINES.length} pipelines from <a href="${SITE}">antigravityskills.org</a>.</p><p>Endpoint: <code>${url.origin}/mcp</code></p><p>Setup guide: <a href="${SITE}/design-skills-mcp">${SITE}/design-skills-mcp</a></p>`, { headers: { "Content-Type": "text/html; charset=utf-8", ...CORS } });
    }
    return json({ error: "Not found", mcp_endpoint: url.origin + "/mcp" }, 404);
  },
};
