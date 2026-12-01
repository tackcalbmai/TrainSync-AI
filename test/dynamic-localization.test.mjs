import test from "node:test";
import assert from "node:assert/strict";
import { formatLastExposure, buildNextSessionInsight } from "../lib/next-session-insight.mjs";
import { translate } from "../lib/i18n.mjs";
const rows=[
  {session_id:"a",exercise_key:"barbell_bench_press",set_index:1,reps:8,weight_kg:60,rir:2,completed_at:"2026-12-01T08:00:00Z"},
  {session_id:"a",exercise_key:"barbell_bench_press",set_index:2,reps:6,weight_kg:70,rir:1,completed_at:"2026-12-01T08:00:00Z"},
  {session_id:"a",exercise_key:"barbell_bench_press",set_index:3,reps:5,weight_kg:null,rir:1,completed_at:"2026-12-01T08:00:00Z"}
];
test("history preserves mixed and unknown working loads",()=>{
  const text=formatLastExposure({rows});
  assert.match(text,/60 KG × 8 REPS/);
  assert.match(text,/70 KG × 6 REPS/);
  assert.match(text,/\/ 5 REPS/);
  assert.doesNotMatch(text,/60 KG × 8,6,5/);
});
test("next-session advice displays the selected language without changing stored results",()=>{
  const original=JSON.stringify(rows);
  const exercise={exerciseKey:"barbell_bench_press",sets:[{targetReps:8,weightKg:60,targetRir:2}]};
  const russian=buildNextSessionInsight({exercise,setResults:rows,language:"ru"});
  const latvian=buildNextSessionInsight({exercise,setResults:rows,language:"lv"});
  assert.match(russian.text,/ПРОШЛЫЙ РАЗ/);
  assert.match(latvian.text,/IEPRIEKŠĒJĀ REIZĒ/);
  assert.match(latvian.text,/ŠODIEN/);
  assert.equal(JSON.stringify(rows),original);
});
test("unknown explanations remain intact and recognized warnings have both translations",()=>{
  for(const locale of ["ru","lv"]){
    assert.notEqual(translate("HEAVY_REST_SHORT",locale),"HEAVY_REST_SHORT");
    assert.equal(translate("An original personal note",locale),"An original personal note");
  }
});
