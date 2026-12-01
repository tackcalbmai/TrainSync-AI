import test from "node:test";
import assert from "node:assert/strict";
import { matchGarminActivityToWorkout, targetForGarminSet } from "../lib/garmin-activity-ingestion.mjs";

test("preserves planned rep ranges and canonical identity when mapping Garmin sets", () => {
  const workout = { payload: { exercises: [{ exerciseKey:"push_up", name: "Push-Up", sets: [{ metricType: "reps", minReps: 6, maxReps: 10, weightKg: null }] }] } };
  const target = targetForGarminSet({ exerciseName: "Push-Up", setIndex: 1, metricType: "reps" }, workout);
  assert.equal(target.targetMinReps, 6);
  assert.equal(target.targetMaxReps, 10);
  assert.equal(target.targetReps, null);
  assert.equal(target.plannedExerciseKey, "push_up");
  assert.equal(target.plannedExercise, "Push-Up");
});

test("preserves planned duration ranges for timed Garmin sets", () => {
  const workout = { payload: { exercises: [{ exerciseKey:"hollow_body_hold", name: "Hollow Body Hold", sets: [{ metricType: "duration_seconds", minDurationSeconds: 20, maxDurationSeconds: 35 }] }] } };
  const target = targetForGarminSet({ exerciseName: "Hollow Body Hold", setIndex: 1, metricType: "duration_seconds" }, workout);
  assert.equal(target.metricType, "duration_seconds");
  assert.equal(target.targetMinDurationSeconds, 20);
  assert.equal(target.targetMaxDurationSeconds, 35);
  assert.equal(target.targetReps, null);
  assert.equal(target.plannedExerciseKey, "hollow_body_hold");
});

test("active program-session shaped records can be high-confidence Garmin match candidates", () => {
  const activity = {
    title:"Upper A",
    startedAt:"2026-08-24T16:30:00.000Z",
    completedAt:"2026-08-24T17:00:00.000Z",
    summary:{ totalSets:6 },
    sets:[
      { exerciseName:"Push-Up", setIndex:1 },
      { exerciseName:"Push-Up", setIndex:2 },
      { exerciseName:"Push-Up", setIndex:3 },
      { exerciseName:"Pull-Up", setIndex:1 },
      { exerciseName:"Pull-Up", setIndex:2 },
      { exerciseName:"Pull-Up", setIndex:3 },
    ],
  };
  const session = {
    id:"program-session-1",
    title:"Upper A",
    status:"planned",
    scheduled_date:"2026-08-24",
    timezone:"Europe/Riga",
    sport:"strength",
    payload:{ exercises:[
      { exerciseKey:"push_up", name:"Push-Up", sets:[{},{},{}] },
      { exerciseKey:"pull_up", name:"Pull-Up", sets:[{},{},{}] },
    ] },
  };
  const result = matchGarminActivityToWorkout(activity, [session]);
  assert.equal(result.matched, true);
  assert.equal(result.confidence, "high");
  assert.equal(result.best.workoutId, "program-session-1");
});

test("different variants, unresolved decoder identities and excess sets do not inherit planned targets",()=>{
  const workout={payload:{exercises:[{exerciseKey:"barbell_bench_press",name:"Barbell Bench Press",sets:[{targetReps:8,weightKg:80}]}]}};
  for(const set of [
    {exerciseName:"Dumbbell Bench Press",exerciseKey:"dumbbell_bench_press",setIndex:1},
    {exerciseName:"Barbell Bench Press",exerciseKey:null,setIndex:1},
    {exerciseName:"Barbell Bench Press",exerciseKey:"barbell_bench_press",setIndex:2},
    {exerciseName:"Barbell Bench Press",exerciseKey:"barbell_bench_press",setIndex:1,metricType:"duration_seconds"},
    {exerciseName:"Barbell Bench Press",exerciseKey:"barbell_bench_press",setIndex:1,isWarmup:true}
  ])assert.equal(targetForGarminSet(set,workout).plannedExerciseKey,null);
});
test("same title and date cannot override incompatible exercise identity or tied candidates",()=>{
  const workout={id:"one",title:"Upper A",status:"planned",sport:"strength",scheduled_date:"2026-12-01",timezone:"Europe/Riga",payload:{exercises:[{exerciseKey:"barbell_bench_press",name:"Barbell Bench Press",sets:[{targetReps:8}]}]}};
  const activity={title:"Upper A",startedAt:"2026-12-01T10:00:00Z",summary:{totalSets:1},sets:[{exerciseName:"Barbell Bench Press",exerciseKey:null,setIndex:1,reps:8}]};
  assert.equal(matchGarminActivityToWorkout(activity,[workout]).matched,false);
  activity.sets[0].exerciseKey="barbell_bench_press";
  assert.equal(matchGarminActivityToWorkout(activity,[workout]).matched,true);
  assert.equal(matchGarminActivityToWorkout(activity,[workout,{...workout,id:"two"}]).matched,false);
});

test("legacy planned exercise without stored key resolves its exact registered catalog identity",()=>{
  const target=targetForGarminSet({exerciseKey:"barbell_bent_over_row",exerciseName:"Barbell Bent Over Row",setIndex:1},{payload:{exercises:[{name:"Barbell Bent-Over Row",sets:[{targetReps:8}]}]}});
  assert.equal(target.plannedExerciseKey,"barbell_bent_over_row");
});
