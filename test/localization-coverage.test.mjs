import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLAIMS } from "../lib/scientific-framework.mjs";
import { ADAPTATION_CLAIMS } from "../lib/adaptation-evidence.mjs";
import { translate, workoutTitle } from "../lib/i18n.mjs";
import { MESSAGES } from "../lib/i18n-messages.mjs";
import { summarizePrescriptionChange } from "../lib/adaptation-explanation.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("all registered scientific statements and limitations have Russian and Latvian translations",()=>{
  for(const claim of Object.values({...CLAIMS,...ADAPTATION_CLAIMS})){
    for(const text of [claim.statement,claim.applicability]){
      assert.ok(text);
      for(const lang of ["ru","lv"])assert.notEqual(translate(text,lang),text);
    }
  }
});
test("static UI text is covered across all nine application screens",()=>{
  const invariant=new Set(["TrainSync AI","TRAINSYNC","AI","GARMIN","FIT","RIR","RPE","OAuth 2.1 · PKCE · Supabase Auth"]);
  for(const page of ["index.html","program.html","profile.html","history.html","progress.html","integrations.html","workout.html","reset-password.html","oauth-consent.html"]){
    const html=read(page).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,"");
    const text=[...html.matchAll(/>([^<>]+)</g)].map(m=>m[1].trim()).filter(t=>/[a-zA-Z]{2}/.test(t)&&!invariant.has(t)&&!/^&[a-z]+;$/.test(t));
    for(const phrase of new Set(text))for(const lang of ["ru","lv"])assert.ok(Object.hasOwn(MESSAGES,phrase) && MESSAGES[phrase][lang]?.trim(),page+": "+phrase+" ("+lang+")");
  }
});
test("adaptation summaries localize only their display values",()=>{
  const before={exerciseKey:"barbell_bench_press",sets:[{targetReps:8},{targetReps:8}]};
  const after={...before,sets:[...before.sets,{targetReps:8}]};
  assert.equal(summarizePrescriptionChange(before,after,"ru"),"РАБОЧИЕ ПОДХОДЫ: 2 → 3");
  assert.equal(summarizePrescriptionChange(before,after,"lv"),"DARBA PIEGĀJIENI: 2 → 3");
  assert.equal(before.sets.length,2);
});
test("Garmin connectivity explanations do not advertise direct Bluetooth pairing",()=>{
  const html=read("integrations.html");
  assert.match(html,/Automatic workout delivery and activity import require official Garmin Connect API access/);
  assert.match(html,/The web app cannot use Bluetooth in iPhone Safari/);
  assert.doesNotMatch(read("integrations.js"),/Math\.round\(\(match\.best\.score/);
});

test("registered workout titles switch in all directions without rewriting custom titles",()=>{
  for(const name of ["Upper Body A","Lower Body B","Full Body","Push Strength","Strength program"]){
    for(const source of ["en","ru","lv"])for(const target of ["en","ru","lv"]){
      assert.equal(workoutTitle(translate(name,source),target),translate(name,target));
    }
  }
  assert.equal(workoutTitle("Моя тренировка 42","lv"),"Моя тренировка 42");
});
test("all programming validation codes have localized explanations",()=>{
  const source=read("lib/programming-engine.mjs");
  const codes=[...source.matchAll(/pushFinding\([^,]+,\s*"[^"]+",\s*"([^"]+)"/g)].map(m=>m[1]);
  assert.ok(codes.length>20);
  for(const code of codes)for(const lang of ["ru","lv"])assert.notEqual(translate(code,lang),code);
});

test("privacy policy retains original links, effective date and complete translations",()=>{
  const html=read("privacy.html").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,"");
  const invariant=new Set(["TrainSync AI","trainsyncai.support@gmail.com","Vercel","Supabase","OpenAI","dvi.gov.lv"]);
  for(const [,raw] of html.matchAll(/>([^<>]+)</g)){
    const phrase=raw.trim();
    if(!/[a-zA-Z]{2}/.test(phrase)||invariant.has(phrase))continue;
    for(const lang of ["ru","lv"])assert.ok(MESSAGES[phrase]?.[lang]?.trim(),phrase+" "+lang);
  }
  assert.match(html,/Effective · 30 November 2026/);
  assert.match(html,/mailto:trainsyncai.support@gmail.com/);
  assert.match(html,/https:\/\/www.dvi.gov.lv\/en/);
  assert.match(read("privacy.html"),/src="\/lib\/i18n.mjs"/);
});
