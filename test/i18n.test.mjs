import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LANGUAGES, normalizeLanguage, translate, localizeStaticPage } from "../lib/i18n.mjs";
import { MESSAGES } from "../lib/i18n-messages.mjs";
test("three locales share a complete dictionary and English fallback",()=>{
  assert.deepEqual(Object.keys(LANGUAGES),["en","ru","lv"]);
  assert.equal(normalizeLanguage("ru-RU"),"ru");
  assert.equal(normalizeLanguage("lv-LV"),"lv");
  assert.equal(normalizeLanguage("__proto__"),"en");
  for(const [key,value] of Object.entries(MESSAGES)){
    assert.ok(key && value.ru?.trim() && value.lv?.trim(), key);
    assert.equal(translate(key,"en"),key);
  }
  assert.equal(translate("SIGN IN","ru"),"ВОЙТИ");
  assert.equal(translate("SIGN IN","lv"),"PIESLĒGTIES");
  assert.equal(translate("untranslated custom workout","ru"),"untranslated custom workout");
});
test("localization leaves option identifiers and user-entered prompts unchanged",()=>{
  const opt={tagName:"OPTION",value:"Strength",closest:()=>false,hasAttribute:()=>false,setAttribute:(k,v)=>{opt[k]=v}};
  const nodes=[{parentElement:opt,nodeValue:"Strength"},{parentElement:{closest:()=>true},nodeValue:"Create a workout"}];
  let i=0;
  const doc={documentElement:{},title:"Program · TrainSync AI",body:{},createTreeWalker:()=>({nextNode:()=>nodes[i++]||null}),querySelectorAll:()=>[]};
  localizeStaticPage(doc,"lv");
  assert.equal(doc.documentElement.lang,"lv");
  assert.equal(doc.title,"Programma · TrainSync AI");
  assert.equal(nodes[0].nodeValue,"Spēks");
  assert.equal(opt.value,"Strength");
  assert.equal(nodes[1].nodeValue,"Create a workout");
});
test("all application entry pages load localization before their main scripts",()=>{
  const pages=["index.html","profile.html","program.html","history.html","progress.html","integrations.html","workout.html","reset-password.html","oauth-consent.html"];
  for(const page of pages){
    const source=readFileSync(new URL("../"+page,import.meta.url),"utf8");
    assert.match(source,/<script type="module" src="\/lib\/i18n\.mjs"><\/script>/,page);
    assert.equal(source.indexOf('<script type="module"'),source.indexOf('<script type="module" src="/lib/i18n.mjs"'),page);
  }
  const sw=readFileSync(new URL("../sw.js",import.meta.url),"utf8");
  assert.match(sw,/\/lib\/i18n\.mjs/);
  assert.match(sw,/\/lib\/i18n-messages\.mjs/);
});
