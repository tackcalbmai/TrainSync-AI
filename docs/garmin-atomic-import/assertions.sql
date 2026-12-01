\set ON_ERROR_STOP on
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$
declare a record; b record; c integer;
begin
  select * into a from public.commit_garmin_fit_v1(repeat('a',64),'Test','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30','[{"exerciseName":"Bench","exerciseOrder":1,"setIndex":1,"metricType":"reps","reps":8,"weightKg":null,"completedAt":"2026-12-01T10:15:00Z"},{"exerciseName":"Bench","exerciseOrder":1,"setIndex":2,"metricType":"reps","reps":6,"weightKg":50}]','{"averageHeartRate":120,"maxHeartRate":null,"calories":180}');
  select * into b from public.commit_garmin_fit_v1(repeat('a',64),'Test','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30','[{"exerciseName":"Bench","exerciseOrder":1,"setIndex":1,"metricType":"reps","reps":8}]');
  if a.duplicate or not b.duplicate or a.workout_session_id<>b.workout_session_id then raise exception 'REPLAY_FAILED'; end if;
  if (select count(*) from public.set_results where session_id=a.workout_session_id)<>2 then raise exception 'DUPLICATED_SETS'; end if;
  if (select weight_kg from public.set_results where session_id=a.workout_session_id and set_index=1) is not null then raise exception 'UNKNOWN_LOAD_LOST'; end if;
  if (select completed_at from public.set_results where session_id=a.workout_session_id and set_index=1) <> '2026-12-01T10:15:00Z'::timestamptz then raise exception 'SET_TIMESTAMP_LOST'; end if;
  if (select metadata->'summary'->>'averageHeartRate' from public.garmin_activity_imports where workout_session_id=a.workout_session_id) is distinct from '120' then raise exception 'SUMMARY_LOST'; end if;
  if (select total_volume_kg from public.workout_sessions where id=a.workout_session_id)<>300 then raise exception 'VOLUME_WRONG'; end if;
  begin
    perform public.commit_garmin_fit_v1(repeat('b',64),'Broken','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30','[{"exerciseName":"Bench","exerciseOrder":1,"setIndex":1,"metricType":"reps","reps":8},{"exerciseName":"Bench","exerciseOrder":1,"setIndex":2,"metricType":"reps","reps":0}]');
    raise exception 'EXPECTED_REJECTION';
  exception when others then if sqlerrm<>'ACTUAL_REPS_INVALID' then raise; end if; end;
  if (select count(*) from public.workout_sessions)<>1 or (select count(*) from public.set_results)<>2 then raise exception 'ROLLBACK_FAILED'; end if;
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $$ begin
  if exists(select 1 from public.workout_sessions) then raise exception 'RLS_FAILED'; end if;
  perform public.commit_garmin_fit_v1(repeat('a',64),'Other','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30','[{"exerciseName":"Bench","exerciseOrder":1,"setIndex":1,"metricType":"reps","reps":8}]');
  if (select count(*) from public.workout_sessions)<>1 then raise exception 'USER_SCOPING_FAILED'; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('anon','public.commit_garmin_fit_v1(text,text,text,text,timestamptz,timestamptz,integer,text,jsonb,jsonb,jsonb,jsonb)','EXECUTE') then raise exception 'ANON_EXECUTE_GRANTED'; end if;
  if (select count(*) from public.workout_sessions)<>2 then raise exception 'USER_SCOPING_FAILED'; end if;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$
declare
  u uuid:=auth.uid();
  p uuid:='11111111-1111-4111-8111-111111111112';
  w uuid:='11111111-1111-4111-8111-111111111113';
  ps uuid:='11111111-1111-4111-8111-111111111114';
  payload jsonb:='{"exercises":[{"exerciseKey":"barbell_bench_press","sets":[{"metricType":"reps","minReps":6,"maxReps":8,"weightKg":50,"targetRir":2}]}]}';
  target jsonb;
  sets jsonb:='[{"exerciseKey":"barbell_bench_press","exerciseName":"Bench","exerciseOrder":1,"setIndex":1,"metricType":"reps","reps":8,"weightKg":50}]';
  a record;
  b record;
begin
  insert into public.training_programs values(p,u,'active');
  insert into public.workouts values(w,u,'validated',2,'Bench',payload,'2026-12-01',now());
  insert into public.program_sessions values(ps,u,p,w,'generated',3,'Bench',payload,'2026-12-01','{}',now());
  target:=jsonb_build_object('kind','program_session','id',ps,'revision',3,'payload',payload,'scheduledDate','2026-12-01','workoutId',w);
  begin
    perform public.commit_garmin_fit_v1(repeat('d',64),'Stale','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30',sets,'{}',jsonb_set(target,'{revision}','2'));
    raise exception 'EXPECTED_REJECTION';
  exception when others then if sqlerrm<>'FIT_TARGET_CHANGED' then raise; end if; end;
  if (select status from public.program_sessions where id=ps)<>'generated' or (select count(*) from public.workout_sessions)<>1 then raise exception 'STALE_TARGET_WROTE_DATA'; end if;
  select * into a from public.commit_garmin_fit_v1(repeat('e',64),'Matched','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30',sets,'{}',target,'{"matched":true}');
  if a.duplicate or (select status from public.program_sessions where id=ps)<>'completed' or (select status from public.workouts where id=w)<>'completed' then raise exception 'LINKED_COMPLETION_FAILED'; end if;
  if not exists(select 1 from public.workout_sessions where id=a.workout_session_id and program_session_id=ps and workout_id=w) then raise exception 'LINK_LOST'; end if;
  if not exists(select 1 from public.set_results where session_id=a.workout_session_id and target_min_reps=6 and target_max_reps=8 and target_weight_kg=50 and prescribed_set_count=1 and rpe is null and rir is null) then raise exception 'PLAN_TARGETS_LOST'; end if;
  select * into b from public.commit_garmin_fit_v1(repeat('e',64),'Replay','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30',sets);
  if not b.duplicate or a.workout_session_id<>b.workout_session_id or b.import_metadata->>'matchedProgramSessionId'<>ps::text then raise exception 'LINKED_REPLAY_FAILED'; end if;
  begin
    perform public.commit_garmin_fit_v1(repeat('f',64),'New hash','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30',sets,'{}',target);
    raise exception 'EXPECTED_REJECTION';
  exception when others then if sqlerrm<>'FIT_TARGET_CHANGED' then raise; end if; end;
  if (select count(*) from public.workout_sessions)<>2 then raise exception 'DOUBLE_COMPLETION'; end if;
end $$;
reset role;
