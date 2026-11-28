// lint_batch / lint_compare through the worker's JSON-RPC, with fetch mocked
import worker from '../src/worker.js';
let pass=0, fail=0; const ok=(c,m)=>{ c?pass++:(fail++,console.log('FAIL',m)); };
const pages={
  'https://a.test/':'<!doctype html><html lang="en"><head><title>A</title><meta name="viewport" content="width=device-width"></head><body><main><h1>A</h1><input name="q"></main></body></html>',
  'https://b.test/':'<!doctype html><html lang="en"><head><title>B</title><meta name="viewport" content="width=device-width"></head><body><main><h1>B</h1><p>fine</p></main></body></html>',
  'https://a2.test/':'<!doctype html><html lang="en"><head><title>A</title><meta name="viewport" content="width=device-width"></head><body><main><h1>A</h1><input name="q" aria-label="Search"></main></body></html>',
};
const realFetch=globalThis.fetch;
globalThis.fetch=async (u,o)=>{ const k=String(u); if(k in pages) return new Response(pages[k],{status:200,headers:{'content-type':'text/html'}}); if(k.includes('.test')) return new Response('nope',{status:404}); return realFetch(u,o); };
const call=async (name,args)=>{ const r=await worker.fetch(new Request('https://x/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),{},{}); const j=await r.json(); return j.result; };
const list=await (await worker.fetch(new Request('https://x/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})}),{},{})).json();
ok(list.result.tools.some(t=>t.name==='lint_batch')&&list.result.tools.some(t=>t.name==='lint_compare'),'tools listed');
const r1=(await call('lint_batch',{urls:['https://a.test/','https://b.test/','https://missing.test/']})).structuredContent;
ok(r1.summary.pages===3&&r1.summary.failed===1&&r1.summary.total_errors===1&&r1.summary.pages_with_errors===1,'batch summary '+JSON.stringify(r1.summary));
ok(r1.pages[0].fetch_error,'failed page listed first');
ok(r1.summary.top_error_rules[0].rule==='input-label','top rule');
// regression: same urls, "a" fixed (serve a2 content at a)
pages['https://a.test/']=pages['https://a2.test/'];
const r2=(await call('lint_batch',{urls:['https://a.test/','https://b.test/'],baseline:r1.pages})).structuredContent;
const pa=r2.pages.find(p=>p.url==='https://a.test/');
ok(r2.summary.no_new_errors===true&&r2.summary.fixed_errors===1&&pa.fixed_errors.length===1&&pa.score_change>0,'baseline diff '+JSON.stringify(r2.summary));
const c=(await call('lint_compare',{before:{html:'<!doctype html><html lang="en"><head><title>t</title><meta name="viewport" content="width=device-width"></head><body><main><h1>x</h1><input name="q"></main></body></html>'},after:{url:'https://a2.test/'}})).structuredContent;
ok(c.no_new_errors&&c.gone_findings.some(f=>f.rule==='input-label')&&c.score.change>0,'compare '+JSON.stringify(c.score));
const c2=(await call('lint_compare',{before:{url:'https://b.test/'},after:{html:'<!doctype html><html lang="en"><head><title>t</title><meta name="viewport" content="width=device-width"></head><body><main><h1>x</h1><input name="q"></main></body></html>'}})).structuredContent;
ok(c2.no_new_errors===false&&c2.new_findings[0].severity==='error','compare catches new error');
const bad=await call('lint_batch',{urls:[]}); ok(bad.isError,'empty urls rejected');
console.log(`tools pass ${pass} fail ${fail}`); if(fail) process.exit(1);
