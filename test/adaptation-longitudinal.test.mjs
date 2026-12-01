import test from "node:test";
import assert from "node:assert/strict";
import { buildPostSessionAdaptationPlan, classifyResultExposure } from "../lib/adaptation-plan.mjs";
import { normalizeSetResultEffortRows } from "../lib/adaptation-effort.mjs";
import { bundleAdaptationProposals } from "../lib/adaptation-bundle.mjs";
const clone=value=>JSON.parse(JSON.stringify(value));
const configs=[
 {key:"barbell_bench_press",mode:"load_progression",weight:50},
 {key:"kettlebell_floor_press",mode:"double_progression",weight:20},
 {key:"pull_up",mode:"reps_only",weight:null},
 {key:"front_plank",mode:"duration_progression",weight:null}
];
const patterns=["controlled","unknown_effort","high_effort","partial","missing_weight","mixed","miss_then_recover","alternating"];
const date=i=>new Date(Date.UTC(2026,0,1+i*3)).toISOString();
function rng(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function initial(config){
 const timed=config.mode==="duration_progression";
 const set=timed?{metricType:"duration_seconds",minDurationSeconds:20,maxDurationSeconds:30,targetRir:2,restSec:90}:{metricType:"reps",minReps:5,maxReps:8,targetRir:2,restSec:180,weightKg:config.weight};
 return {exerciseKey:config.key,name:config.key,role:config.mode==="load_progression"?"primary_strength":"hypertrophy_compound",progressionMode:config.mode,sets:[{...set,isWarmup:true},...Array.from({length:3},()=>({...set}))]};
}
function observed(exercise,pattern,i,random){
 const working=exercise.sets.filter(s=>!s.isWarmup);
 const scenario=pattern==="mixed"?patterns[Math.floor(random()*5)]:pattern==="alternating"?(i%2?"high_effort":"controlled"):pattern==="miss_then_recover"?(i<2?"high_effort":"controlled"):pattern;
 const rows=working.map((s,j)=>{
 const timed=s.metricType==="duration_seconds", low=timed?s.minDurationSeconds:s.minReps, high=timed?s.maxDurationSeconds:s.maxReps;
 const actual=scenario==="high_effort"?Math.max(1,low-1):high;
 return {session_id:"ws"+i,exercise_key:exercise.exerciseKey,set_index:j+1,metric_type:s.metricType,target_min_reps:timed?null:low,target_max_reps:timed?null:high,target_min_duration_seconds:timed?low:null,target_max_duration_seconds:timed?high:null,target_weight_kg:s.weightKg??null,target_rir:2,prescribed_set_count:working.length,reps:timed?null:actual,duration_seconds:timed?actual:null,weight_kg:scenario==="missing_weight"?null:s.weightKg??null,rir:scenario==="unknown_effort"?null:scenario==="high_effort"?0:2,rpe:null,is_warmup:false,completed_at:date(i)};
 });
 return {scenario,rows:scenario==="partial"?rows.slice(0,1):rows};
}
test("4,992 deterministic exposures across 96 synthetic athletes preserve adaptation invariants",()=>{
 let exposures=0, mutations=0, holds=0, reviews=0;
 for(const config of configs)for(const pattern of patterns)for(let seed=1;seed<=3;seed++){
  const random=rng(seed),loads=config.weight==null?[]:Array.from({length:25},(_,j)=>config.weight+j*(config.weight===50?2.5:1));
  let exercise=initial(config), history=[],adjustments=[];
  for(let i=0;i<52;i++){
   const before=clone(exercise),{scenario,rows}=observed(exercise,pattern,i,random);
   const current={id:"ps"+i,program_id:"program",scheduled_date:date(i).slice(0,10),payload:{exercises:[clone(exercise)]}};
   // This models repeated equivalent sessions, not the persistence of changes across a prebuilt calendar.
   const future={id:"ps"+(i+1),program_id:"program",scheduled_date:date(i+1).slice(0,10),status:"planned",revision:1,payload:{exercises:[clone(exercise)]}};
   history=[...normalizeSetResultEffortRows(rows),...history];
   const input={completedProgramSession:current,completedWorkoutSession:{id:"ws"+i,program_session_id:current.id,status:"completed"},setResults:history,futureProgramSessions:[future],adjustmentHistory:adjustments,explicitAvailableLoadsByExercise:{[config.key]:loads}};
   const original=JSON.stringify(input);const plan=buildPostSessionAdaptationPlan(input);assert.equal(JSON.stringify(input),original);
   assert.equal(plan.valid,true);const bundles=bundleAdaptationProposals(plan.proposals);assert.ok(bundles.length<=1);
   const context=config.key+"/"+pattern+"/"+seed+"/"+i;
   if(scenario==="missing_weight"&&config.weight!=null){assert.equal(classifyResultExposure(normalizeSetResultEffortRows(rows)).state,"insufficient_data",context);assert.equal(bundles.length,0,context);}
   if(i===0||scenario==="partial")assert.equal(bundles.length,0,context);
   if(plan.requirements.length)reviews++;
   if(bundles.length){
    mutations++;const bundle=bundles[0];assert.equal(bundle.expectedRevision,1);assert.equal(bundle.targetProgramSessionId,future.id);
    exercise=clone(bundle.newPayload.exercises[0]);const a=exercise.sets.filter(s=>!s.isWarmup),b=before.sets.filter(s=>!s.isWarmup);
    assert.deepEqual(exercise.sets.filter(s=>s.isWarmup),before.sets.filter(s=>s.isWarmup),context);
    assert.ok(a.length>=2&&Math.abs(a.length-b.length)<=1,context);
    assert.equal(exercise.exerciseKey,before.exerciseKey,context);
    for(const s of a){
     if(s.weightKg!=null){assert.ok(loads.includes(s.weightKg),context);assert.ok(s.weightKg<=b[0].weightKg*1.10+1e-8,context);}
     if(s.metricType==="reps"){assert.ok(s.minReps>0&&s.maxReps>=s.minReps&&s.maxReps<=(before.role==="primary_strength"?10:40),context);}
     else{assert.ok(s.minDurationSeconds>0&&s.maxDurationSeconds>=s.minDurationSeconds&&s.maxDurationSeconds<=600,context);}
    }
    adjustments.unshift(...bundle.adjustments.map(a=>({...a,target_key:config.key,created_at:date(i)})));
   }else holds++;
   exposures++;
  }
 }
 assert.equal(exposures,4992);assert.ok(mutations>0&&holds>0&&reviews>0);
 console.log("LONGITUDINAL_SIMULATION",JSON.stringify({athletes:96,exposures,mutations,holds,reviews,scope:"synthetic repeated equivalent sessions"}));
});
