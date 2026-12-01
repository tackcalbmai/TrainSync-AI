import { CLAIMS, SCIENCE_VERSION, evidenceForRule } from "./scientific-framework.mjs";
import { validateProgramSession } from "./programming-engine.mjs";
import { EXERCISE_CATALOG_VERSION, EXERCISE_CATALOG } from "./exercise-catalog.mjs";
import { stableHash } from "./workout.mjs";

// A conservative product policy, not a physiological threshold or clinical guideline.
export const PRESCRIPTION_POLICY_VERSION = "2026-12-01.1";
const HISTORY_WINDOW_DAYS = 30;
const COMPOUND = new Set(["horizontal_push","horizontal_pull","vertical_push","vertical_pull","squat","hinge","lunge"]);
const WARNING_RULE = Object.freeze({
  HEAVY_REST_SHORT:"heavyCompoundMinRestSec",
  COMPOUND_REST_SHORT:"hypertrophyCompoundMinRestSec",
  REPEATED_COMPOUND_FAILURE:"highEffortCompoundRir",
  PRIMARY_STRENGTH_REP_RANGE_BROAD:"primaryStrengthMaxReps",
  HIGH_SESSION_MUSCLE_VOLUME:"highPerSessionMuscleSets",
  SESSION_TIME_MISMATCH:"durationToleranceRatio",
  HEAVY_PRIORITY_SUPERSET:"competingSuperset",
  COMPETING_SUPERSET:"competingSuperset",
  SHARED_LIMITER_SUPERSET:"sharedFatigueSuperset",
  HINGE_SUPERSET:"sharedFatigueSuperset",
});
const BLOCKING = new Set(["HEAVY_REST_SHORT","COMPOUND_REST_SHORT","REPEATED_COMPOUND_FAILURE","HEAVY_PRIORITY_SUPERSET","COMPETING_SUPERSET","MIXED_SET_METRIC","TRACKABILITY_METADATA_MISSING","PRIMARY_MUSCLE_MISSING","DUPLICATE_EXERCISE"]);
const PROMPT_CLAIMS = ["progressive_rt_effective","heavy_load_strength_specificity","volume_positive_diminishing_returns","failure_not_required","longer_rest_preserves_quality","supersets_time_efficiency_tradeoff","exercise_order_priority_specificity","rir_useful_context_dependent"];
export function evidencePrompt() {
  return [
    "Use the following reviewed, versioned evidence statements. Do not invent study citations, numerical efficacy claims, diagnoses, or universal optimal thresholds.",
    ...PROMPT_CLAIMS.map(id=>CLAIMS[id].statement+" Limitation: "+CLAIMS[id].applicability),
    "Apply practical TrainSync guardrails as product policies, not as clinical thresholds. Do not prescribe a load as measured when the athlete has not logged a comparable successful set. Use null when the load is unknown.",
  ];
}
function numeric(value) { return value != null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null; }
function supportedLoad(exercise, set, context, now) {
  const weight = numeric(set.weightKg);
  if (weight === null || weight <= 0 || exercise.setMetric !== "reps" || set.metricType !== "reps") return null;
  if (!["external_weight","weighted_bodyweight"].includes(exercise.loadType)) return null;
  const target = numeric(set.maxReps ?? set.targetReps);
  if (target === null || target < 1) return null;
  const history = context?.exercises?.find(item=>item.key===exercise.exerciseKey);
  const recent = history?.recentSets || [];
  const latest = recent[0];
  const cutoff = now - HISTORY_WINDOW_DAYS*86400000;
  const withinWindow = value=>{const time=Date.parse(value);return Number.isFinite(time)&&time>=cutoff&&time<=now;};
  // Do not infer a future load from a stale or failed latest exposure.
  if (!latest || !withinWindow(latest.completedAt) || latest.metricType!=="reps" || numeric(latest.weightKg)===null || weight>numeric(latest.weightKg)) return null;
  const latestReps=numeric(latest.reps),latestTarget=numeric(latest.targetMin),latestRpe=numeric(latest.rpe),latestRir=numeric(latest.rir);
  if (latestReps===null || (latestTarget!==null&&latestTarget>0&&latestReps<latestTarget) || (latestRpe!==null&&latestRpe>=9.5) || latestRir===0) return null;
  const desiredRir=numeric(set.targetRir);
  for(const observed of recent){
    const reps=numeric(observed.reps), min=numeric(observed.targetMin), rir=numeric(observed.rir), rpe=numeric(observed.rpe);
    if(observed.metricType!=="reps"||!withinWindow(observed.completedAt)||numeric(observed.weightKg)!==weight||reps===null||reps<target||(min!==null&&min>0&&reps<min))continue;
    // RIR has precedence; RPE is an imperfect fallback, not an exact measurement.
    const effort=rir!==null&&rir>=0&&rir<=6?rir:rpe!==null&&rpe>=1&&rpe<=10?10-rpe:null;
    if(effort===null||effort<1||(desiredRir!==null&&effort<desiredRir))continue;
    return { completedAt:observed.completedAt, actualReps:reps, actualWeightKg:weight, reportedRir:rir, reportedRpe:rpe };
  }
  return null;
}
export function auditGeneratedPrescription(workout, { trainingContext=null, allowedKeys=null, now=new Date() }={}) {
  const allowed=allowedKeys===null?null:new Set(allowedKeys);
  const errors=[], loadDecisions=[];
  let changed=false;
  const exercises=(workout.exercises||[]).map(exercise=>{
    const def=EXERCISE_CATALOG[exercise.exerciseKey];
    if(!def || (allowed&&!allowed.has(exercise.exerciseKey)))errors.push({code:"EXERCISE_NOT_AVAILABLE",message:"Exercise is not in the permitted catalog for this athlete."});
    if(!def)return exercise;
    const sets=(exercise.sets||[]).map((set,index)=>{
      if(set.metricType!==def.defaultSetMetric)errors.push({code:"EXERCISE_METRIC_MISMATCH",message:"Set metric does not match the catalog."});
      if(set.weightKg==null)return set;
      const match=supportedLoad(exercise,set,trainingContext,Number(new Date(now)));
      loadDecisions.push({exerciseKey:exercise.exerciseKey,set:index+1,status:match?"observed_comparable_load":"unconfirmed_load_removed",observation:match});
      if(match)return set;
      changed=true;
      return {...set,weightKg:null};
    });
    return {...exercise,sets};
  });
  const assessmentExercises=exercises.map(exercise=>({...exercise,role:COMPOUND.has(exercise.movementPattern)?(workout.intensity==="heavy"?"primary_strength":"hypertrophy_compound"):"accessory"}));
  const assessed=validateProgramSession({...workout,exercises:assessmentExercises});
  const findings=assessed.warnings.map(warning=>{
    const key=WARNING_RULE[warning.code];
    const provenance=key?evidenceForRule(key):null;
    return {...warning,evidence:provenance?.level||"heuristic",provenance};
  });
  errors.push(...assessed.errors,...findings.filter(w=>BLOCKING.has(w.code)));
  const warnings=[...findings,...loadDecisions.filter(x=>x.status==="unconfirmed_load_removed").map(x=>({code:"LOAD_UNCONFIRMED",message:"Working load not confirmed by comparable recent recorded performance; choose and log it manually.",context:{exerciseKey:x.exerciseKey,set:x.set},evidence:"heuristic"}))];
  const audit={policyVersion:PRESCRIPTION_POLICY_VERSION,scienceVersion:SCIENCE_VERSION,catalogVersion:EXERCISE_CATALOG_VERSION,scope:"healthy_adults_strength",status:errors.length?"rejected":"quality_checked",limitations:"Quality checks and evidence-informed coaching defaults are not individualized clinical validation. Exercise-specific anatomy mappings have not all been independently reviewed.",loadDecisions,estimatedMinutes:assessed.dose.estimatedMinutes,findings:warnings};
  const result={...workout,exercises,evidenceAudit:audit};
  if(changed)result.id="wrk_"+stableHash(JSON.stringify({title:workout.title,scheduledDate:workout.scheduledDate,timezone:workout.timezone,intensity:workout.intensity,duration:workout.estimatedDurationMinutes,instructions:workout.instructions,exercises}));
  return {workout:result,valid:errors.length===0,errors,warnings,audit};
}
