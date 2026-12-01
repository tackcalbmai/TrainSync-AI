import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const pages=["index.html","program.html","history.html","progress.html","profile.html","integrations.html"];
const routes=["/","/program","/history","/progress","/profile"];
test("all workspace pages expose the same five destinations and a visible language picker mount",()=>{
  for(const page of pages){
    const html=read(page);
    assert.match(html,/<body class="has-tabbar">/,page);
    assert.match(html,/<div class="language-row" data-language-selector><\/div>/,page);
    const nav=html.match(/<nav class="app-tabbar"[^>]*>[\s\S]*?<\/nav>/g);
    assert.equal(nav?.length,1,page);
    assert.deepEqual([...nav[0].matchAll(/<a href="([^"]+)"/g)].map(m=>m[1]),routes,page);
    const active=page==="index.html"?"/":"/"+page.replace(".html","");
    assert.equal((nav[0].match(/aria-current="page"/g)||[]).length,active==="/integrations"?0:1,page);
    if(active!=="/integrations")assert.ok(nav[0].includes('href="'+active+'" class="active" aria-current="page"'),page);
  }
});
test("shared mobile styles load last on all nine app screens and preserve manual zoom",()=>{
  for(const page of [...pages,"workout.html","reset-password.html","oauth-consent.html"]){
    const html=read(page);
    assert.match(html,/<link rel="stylesheet" href="\/mobile-shell\.css" \/>\s*<\/head>/,page);
    assert.doesNotMatch(html,/user-scalable\s*=\s*no|maximum-scale\s*=/i,page);
  }
  const css=read("mobile-shell.css");
  assert.match(css,/input:not\([^}]+textarea,select\{font-size:16px!important/);
  assert.match(css,/\.app-tabbar\{position:fixed/);
  assert.match(css,/env\(safe-area-inset-bottom\)/);
  assert.match(css,/\.app-tabbar a\{[^}]+min-height:52px/);
  assert.match(css,/\.generate-button span\{display:inline\}/);
});
test("active workout and auth flows retain their dedicated exit controls",()=>{
  const html=read("workout.html");
  assert.match(html,/id="exitWorkout"/);
  assert.doesNotMatch(html,/class="app-tabbar"/);
  assert.doesNotMatch(html,/data-language-selector/);
  for(const page of ["reset-password.html","oauth-consent.html"])assert.doesNotMatch(read(page),/class="app-tabbar"/);
});
test("localization and shared mobile stylesheet are included in offline cache",()=>{
  const sw=read("sw.js");
  for(const asset of ["/mobile-shell.css","/lib/i18n.mjs","/lib/i18n-messages.mjs"])assert.ok(sw.includes('"'+asset+'"'),asset);
  assert.match(sw,/trainsync-v26/);
});
