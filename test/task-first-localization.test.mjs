import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXERCISE_CATALOG } from "../lib/exercise-catalog.mjs";
import { EXERCISE_LABELS } from "../lib/i18n-exercises.mjs";
import { exerciseLabel, labelCount, languageInstruction } from "../lib/i18n.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("all canonical exercises have three display labels without changing their identifiers",()=>{
  assert.deepEqual(Object.keys(EXERCISE_LABELS).sort(),Object.keys(EXERCISE_CATALOG).sort());
  for(const [key,def] of Object.entries(EXERCISE_CATALOG)){
    assert.equal(exerciseLabel(key,def.name,"en"),def.name);
    for(const lang of ["ru","lv"])assert.ok(exerciseLabel(key,def.name,lang)!==def.name,key);
  }
  assert.equal(exerciseLabel("unknown","Custom exercise","lv"),"Custom exercise");
  assert.equal(exerciseLabel(null,"Barbell Bench Press","lv"),"Svaru stieņa spiešana guļus");
});
test("counts use locale-specific plural categories",()=>{
  assert.equal(labelCount(1,"sets","ru"),"1 подход");
  assert.equal(labelCount(2,"sets","ru"),"2 подхода");
  assert.equal(labelCount(5,"sets","ru"),"5 подходов");
  assert.equal(labelCount(0,"sets","lv"),"0 piegājienu");
  assert.equal(labelCount(21,"sets","lv"),"21 piegājiens");
  assert.equal(labelCount(2,"sets","lv"),"2 piegājieni");
});
test("both generation paths receive explicit normalized locale, without changing catalog keys",()=>{
  assert.match(languageInstruction("lv-LV"),/in Latvian/);
  assert.match(languageInstruction("ru"),/in Russian/);
  assert.match(languageInstruction("invalid"),/in English/);
  assert.match(read("app.js"),/language:getLanguage\(\)/);
  assert.match(read("program.js"),/language:getLanguage\(\)/);
  assert.match(read("lib/generate-handler.mjs"),/languageInstruction\(language\)/);
  assert.match(read("lib/program-generate-handler-v2.mjs"),/languageInstruction\(request.language\)/);
});
test("task-first headings replace promotional copy and shared interface uses reduced-motion support",()=>{
  const titles={"index.html":"Training","program.html":"Training program","history.html":"Training history","progress.html":"Training progress","profile.html":"Athlete profile","integrations.html":"Garmin connection"};
  for(const [path,title] of Object.entries(titles))assert.ok(read(path).includes("<h1>"+title+"</h1>"),path);
  assert.match(read("mobile-shell.css"),/prefers-reduced-motion:reduce/);
  assert.ok(read("sw.js").includes('"/lib/i18n-exercises.mjs"'));
});
