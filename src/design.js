// Design engine for the Design Skills MCP: color math, direction presets, HTML/CSS lint, checklists.
// Plain JS, no dependencies, runs in Cloudflare Workers and Node.

// ---------- color ----------
const NAMED = { black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", gray: "#808080", grey: "#808080", silver: "#c0c0c0", navy: "#000080", orange: "#ffa500", yellow: "#ffff00", purple: "#800080", teal: "#008080", transparent: null, currentcolor: null, inherit: null };

export function parseColor(input) {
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
export const toHex = c => "#" + [c.r, c.g, c.b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
export function luminance(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
function blend(fg, bg) { const a = fg.a == null ? 1 : fg.a; return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 }; }
export function contrast(fg, bg) {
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
export function rgbToOklch(c) { const [L, a, b] = rgbToOklab(c); let h = Math.atan2(b, a) * 180 / Math.PI; if (h < 0) h += 360; return { L, C: Math.hypot(a, b), h }; }
const gam = v => { const x = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(Math.max(0, Math.min(1, x)) * 255); };
function oklabToRgbRaw(L, a, b) {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
export function oklchToRgb(L, C, h) {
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
export function fixForeground(fg, bg, target = 4.5) {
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

export function designDirection(args = {}) {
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

export function checkContrast(args = {}) {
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

export function lintDesign(args = {}) {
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
export function designChecklist(args = {}) {
  const stage = String(args.stage || "pre-launch").toLowerCase();
  const list = CHECKLISTS[stage] || CHECKLISTS["pre-launch"];
  return { stage: CHECKLISTS[stage] ? stage : "pre-launch", items: list, stages: Object.keys(CHECKLISTS) };
}
