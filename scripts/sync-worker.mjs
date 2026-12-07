// worker.js is deployed as a single file, so it carries a copy of design.js. Run this after editing design.js.
import fs from "node:fs";
const at = f => new URL(`../src/${f}`, import.meta.url);
const read = f => fs.readFileSync(at(f), "utf8").replace(/\r\n/g, "\n");
const engine = read("design.js").replace(/^export /gm, "");
const worker = read("worker.js");
const a = worker.indexOf("// Design engine for the Design Skills MCP"), b = worker.indexOf("const PIPELINES");
if (a < 0 || b < a) throw new Error("engine section not found in worker.js");
fs.writeFileSync(at("worker.js"), worker.slice(0, a) + engine.trimEnd() + "\n\n" + worker.slice(b));
console.log("worker.js synced");
