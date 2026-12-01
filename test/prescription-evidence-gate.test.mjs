import test from "node:test";
import assert from "node:assert/strict";
import { auditGeneratedPrescription, evidencePrompt } from "../lib/prescription-evidence-gate.mjs";
import { canonicalizeExerciseSelection } from "../lib/exercise-catalog.mjs";
import { summarizeTrainingContext } from "../lib/training-context.mjs";
import { RULES } from "../lib/programming-engine.mjs";
import { RULE_EVIDENCE_BINDINGS } from "../lib/scientific-framework.mjs";
const now = new Date("2026-12-01T10:00:00Z");
function draft(weight=80, extra={}) {
  return {id:"wrk_test",title:"Bench session",sport:"strength",intensity:"moderate",scheduledDate:"2026-12-01",timezone:"Europe/Riga",estimatedDurationMinutes:15,instructions:"Controlled reps.",exercises:[{...canonicalizeExerciseSelection({exerciseKey:"barbell_bench_press"}),sets:[{metricType:"reps",targetReps:8,minReps:8,maxReps:8,targetRir:2,restSec:120,weightKg:weight},...[]],...extra}]};
}
function history(overrides={}) {
  return summarizeTrainingContext([{exercise_key:"barbell_bench_press",exercise_name:"Barbell Bench Press",metric_type:"reps",reps:8,weight_kg:80,rir:2,rpe:null,target_min_reps:8,completed_at:"2026-11-25T10:00:00Z",is_warmup:false,...overrides}],[],{now});
}
test("no history or unrelated exercise cannot justify a generated working weight",()=>{
  for(const context of [null,history({exercise_key:"dumbbell_bench_press"}),history({completed_at:"2026-09-01T10:00:00Z"})]){
    const result=auditGeneratedPrescription(draft(),{trainingContext:context,now});
    assert.equal(result.workout.exercises[0].sets[0].weightKg,null);
    assert.ok(result.warnings.some(w=>w.code==="LOAD_UNCONFIRMED"));
  }
});
test("comparable recent recorded performance supports an exact observed load and provenance",()=>{
  const result=auditGeneratedPrescription(draft(),{trainingContext:history(),now});
  assert.equal(result.valid,true);
  assert.equal(result.workout.exercises[0].sets[0].weightKg,80);
  assert.equal(result.audit.loadDecisions[0].observation.actualReps,8);
  assert.equal(result.audit.loadDecisions[0].observation.reportedRir,2);
});
test("new weight, failed targets, unknown effort, and high effort are not evidence of a safe comparable load",()=>{
  for(const [weight,context] of [[85,history()],[80,history({reps:6})],[80,history({rir:null,rpe:null})],[80,history({rir:0,rpe:10})]]){
    assert.equal(auditGeneratedPrescription(draft(weight),{trainingContext:context,now}).workout.exercises[0].sets[0].weightKg,null);
  }
});
test("available equipment, set metric and rest are server-side quality gates",()=>{
  assert.equal(auditGeneratedPrescription(draft(null),{allowedKeys:["push_up"],now}).valid,false);
  const a=draft(null);a.exercises[0].sets[0].metricType="duration_seconds";
  assert.ok(auditGeneratedPrescription(a,{now}).errors.some(x=>x.code==="EXERCISE_METRIC_MISMATCH"));
  const b=draft(null);b.intensity="heavy";b.exercises[0].sets[0].restSec=20;
  const result=auditGeneratedPrescription(b,{now});
  assert.equal(result.valid,false);
  const finding=result.errors.find(x=>x.code==="HEAVY_REST_SHORT");
  assert.ok(finding.provenance.sources.some(s=>s.pmid==="28933024"));
  assert.equal(finding.provenance.kind,"evidence_informed_heuristic");
});
test("scientific confidence remains consistent with practical heuristics",()=>{
  assert.equal(RULES.fractionalSecondarySet.evidence,RULE_EVIDENCE_BINDINGS.fractionalSecondarySet.level);
  assert.equal(RULE_EVIDENCE_BINDINGS.highEffortCompoundRir.kind,"evidence_informed_heuristic");
  assert.match(evidencePrompt().join(" "),/Do not invent study citations/);
});

test("failure warning counts the actual number of prescribed zero-RIR sets",()=>{
  const a=draft(null);a.intensity="heavy";
  const set=a.exercises[0].sets[0];
  a.exercises[0].sets=[{...set,targetRir:0},{...set,targetRir:2},{...set,targetRir:2}];
  assert.equal(auditGeneratedPrescription(a,{now}).errors.some(x=>x.code==="REPEATED_COMPOUND_FAILURE"),false);
  a.exercises[0].sets[1].targetRir=0;
  const result=auditGeneratedPrescription(a,{now});
  assert.equal(result.errors.filter(x=>x.code==="REPEATED_COMPOUND_FAILURE").length,1);
});
