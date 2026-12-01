-- Release candidate: atomic manual FIT import, including revision-checked plan completion.
-- Reuses the existing per-user FIT hash index. Never deletes legacy records.
begin;
-- Existing production index garmin_activity_imports_user_fit_hash_key is reused.
-- Do not create another index for the same key.

create or replace function public.commit_garmin_fit_v1(
  p_file_hash text, p_title text, p_sport text, p_sub_sport text,
  p_started_at timestamptz, p_completed_at timestamptz, p_duration_seconds integer,
  p_consent_version text, p_sets jsonb, p_summary jsonb default '{}'::jsonb,
  p_target jsonb default null, p_match jsonb default null
) returns table(workout_session_id uuid, duplicate boolean, import_id uuid, import_metadata jsonb)
language plpgsql security invoker set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_existing public.garmin_activity_imports%rowtype;
  v_session uuid;
  v_item jsonb;
  v_count integer;
  v_order integer;
  v_index integer;
  v_metric text;
  v_reps integer;
  v_seconds integer;
  v_weight numeric;
  v_volume numeric := 0;
  v_key text;
  v_name text;
  v_set_completed_at timestamptz;
  v_title text;
  v_summary jsonb;
  v_metadata jsonb;
  v_import_id uuid;
  v_ps public.program_sessions%rowtype;
  v_workout public.workouts%rowtype;
  v_program_session_id uuid;
  v_workout_id uuid;
  v_payload jsonb;
  v_plan_exercise jsonb;
  v_plan_set jsonb;
  v_planned_count integer;
  v_prescribed integer;
  v_match jsonb;
  v_target_id uuid;
begin
  if v_user is null then raise exception 'SIGN_IN_REQUIRED'; end if;
  if p_file_hash is null or p_file_hash !~ '^[0-9a-f]{64}$' then raise exception 'FIT_HASH_INVALID'; end if;
  if p_consent_version is distinct from '2026-11-30' then raise exception 'CONSENT_REQUIRED'; end if;
  if p_started_at is null or p_completed_at is null or p_completed_at < p_started_at then raise exception 'SESSION_TIME_INVALID'; end if;
  if p_duration_seconds is null or p_duration_seconds < 0 or p_duration_seconds > 86400 then raise exception 'SESSION_DURATION_INVALID'; end if;
  if p_sets is null or jsonb_typeof(p_sets) <> 'array' then raise exception 'COMPLETED_SETS_REQUIRED'; end if;
  if p_summary is null or jsonb_typeof(p_summary) <> 'object' then raise exception 'FIT_SUMMARY_INVALID'; end if;
  v_title := coalesce(nullif(trim(p_title),''),'Garmin Strength Training');
  if char_length(v_title)>160 then raise exception 'SESSION_TITLE_INVALID'; end if;
  v_count := jsonb_array_length(p_sets);
  if v_count < 1 or v_count > 200 then raise exception 'COMPLETED_SET_COUNT_INVALID'; end if;
  if exists(select 1 from jsonb_array_elements(p_sets) e group by e->>'exerciseOrder',e->>'setIndex' having count(*)>1) then
    raise exception 'DUPLICATE_ACTUAL_SET_POSITION';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trainsync:fit:'||v_user::text||':'||p_file_hash,0));
  select i.* into v_existing from public.garmin_activity_imports i
    where i.user_id=v_user and i.fit_file_hash=p_file_hash for update;
  if found then
    if v_existing.status='imported' and v_existing.workout_session_id is not null
      and exists(select 1 from public.workout_sessions ws where ws.id=v_existing.workout_session_id and ws.user_id=v_user) then
      return query select v_existing.workout_session_id,true,v_existing.id,v_existing.metadata;
      return;
    end if;
    -- The legacy non-atomic importer may have left orphan rows. Do not retry blindly.
    raise exception 'LEGACY_IMPORT_REVIEW_REQUIRED';
  end if;

  -- Lock the exact plan selected by the server, and reject a stale snapshot.
  -- No target is valid for a standalone import. No fuzzy matching in SQL.
  if p_target is not null then
    v_target_id := (p_target->>'id')::uuid;
    if p_target->>'kind' = 'program_session' then
      select ps.* into v_ps from public.program_sessions ps where ps.id=v_target_id and ps.user_id=v_user for update;
      if not found then raise exception 'FIT_TARGET_CHANGED'; end if;
      if v_ps.status not in ('planned','generated') or v_ps.revision is distinct from (p_target->>'revision')::integer
        or v_ps.payload is distinct from p_target->'payload'
        or v_ps.scheduled_date::text is distinct from p_target->>'scheduledDate'
        or v_ps.workout_id is distinct from (p_target->>'workoutId')::uuid
        or not exists(select 1 from public.training_programs tp where tp.id=v_ps.program_id and tp.user_id=v_user and tp.status='active')
      then raise exception 'FIT_TARGET_CHANGED'; end if;
      v_program_session_id:=v_ps.id; v_workout_id:=v_ps.workout_id;
      v_payload:=v_ps.payload; v_title:=v_ps.title;
      if exists(select 1 from public.workout_sessions ws where ws.program_session_id=v_ps.id) then raise exception 'FIT_TARGET_CHANGED'; end if;
      if v_workout_id is not null then
        select w.* into v_workout from public.workouts w where w.id=v_workout_id and w.user_id=v_user for update;
        if not found then raise exception 'FIT_TARGET_CHANGED'; end if;
        if v_workout.status in ('completed','archived') or v_workout.payload->'exercises' is distinct from v_payload->'exercises'
        then raise exception 'FIT_TARGET_CHANGED'; end if;
      end if;
    elsif p_target->>'kind' = 'workout' then
      select w.* into v_workout from public.workouts w where w.id=v_target_id and w.user_id=v_user for update;
      if not found then raise exception 'FIT_TARGET_CHANGED'; end if;
      if v_workout.status in ('completed','archived') or v_workout.revision is distinct from (p_target->>'revision')::integer
        or v_workout.payload is distinct from p_target->'payload'
        or v_workout.scheduled_date::text is distinct from p_target->>'scheduledDate'
        or exists(select 1 from public.program_sessions ps where ps.workout_id=v_workout.id and ps.user_id=v_user)
      then raise exception 'FIT_TARGET_CHANGED'; end if;
      v_workout_id:=v_workout.id; v_payload:=v_workout.payload; v_title:=v_workout.title;
    else raise exception 'FIT_TARGET_CHANGED'; end if;
    if v_payload is null or jsonb_typeof(v_payload->'exercises') is distinct from 'array' then raise exception 'FIT_TARGET_CHANGED'; end if;
    if exists(select 1 from jsonb_array_elements(v_payload->'exercises') e where nullif(e->>'exerciseKey','') is null or jsonb_typeof(e->'sets') is distinct from 'array')
      or exists(select 1 from jsonb_array_elements(v_payload->'exercises') e group by e->>'exerciseKey' having count(*)>1)
      or exists(select 1 from jsonb_array_elements(p_sets) s group by s->>'exerciseKey',s->>'setIndex' having count(*)>1)
    then raise exception 'FIT_TARGET_CHANGED'; end if;
    select coalesce(sum(jsonb_array_length(e->'sets')),0) into v_planned_count from jsonb_array_elements(v_payload->'exercises') e;
    if v_planned_count<>v_count or exists(select 1 from jsonb_array_elements(p_sets) s where coalesce((s->>'isWarmup')::boolean,false))
      or exists(select 1 from jsonb_array_elements(v_payload->'exercises') e cross join lateral jsonb_array_elements(e->'sets') s where coalesce((s->>'isWarmup')::boolean,false))
    then raise exception 'FIT_TARGET_CHANGED'; end if;
  end if;
  v_match:=case when p_match is not null and jsonb_typeof(p_match)='object' then jsonb_set(p_match,'{matched}',to_jsonb(p_target is not null),true) else null end;

  insert into public.workout_sessions(user_id,workout_id,program_session_id,title,started_at,completed_at,duration_seconds,status,notes,total_sets,total_volume_kg,source,updated_at)
  values(v_user,v_workout_id,v_program_session_id,v_title,p_started_at,p_completed_at,p_duration_seconds,
    'completed','Imported from Garmin FIT (manual upload).',v_count,0,'garmin',now())
  returning id into v_session;

  for v_item in select value from jsonb_array_elements(p_sets) loop
    v_order := (v_item->>'exerciseOrder')::integer;
    v_index := (v_item->>'setIndex')::integer;
    v_metric := v_item->>'metricType';
    v_reps := (v_item->>'reps')::integer;
    v_seconds := (v_item->>'durationSeconds')::integer;
    v_weight := (v_item->>'weightKg')::numeric;
    v_key := nullif(trim(v_item->>'exerciseKey'),'');
    v_name := nullif(trim(v_item->>'exerciseName'),'');
    if v_order is null or v_order not between 1 and 100 or v_index is null or v_index not between 1 and 100 or v_name is null or char_length(v_name)>160 or char_length(v_key)>180 then raise exception 'SET_POSITION_INVALID'; end if;
    if v_metric is null or v_metric not in ('reps','duration_seconds') then raise exception 'SET_METRIC_INVALID'; end if;
    if v_metric='reps' and (v_reps is null or v_reps<1 or v_reps>500 or v_seconds is not null) then raise exception 'ACTUAL_REPS_INVALID'; end if;
    if v_metric='duration_seconds' and (v_seconds is null or v_seconds<1 or v_seconds>7200 or v_reps is not null) then raise exception 'ACTUAL_DURATION_INVALID'; end if;
    if v_weight is not null and (v_weight<0 or v_weight>10000 or v_weight::text in ('NaN','Infinity','-Infinity')) then raise exception 'ACTUAL_WEIGHT_INVALID'; end if;
    v_plan_set:=null; v_prescribed:=null;
    if p_target is not null then
      select e.value into v_plan_exercise from jsonb_array_elements(v_payload->'exercises') e where e.value->>'exerciseKey'=v_key;
      if not found then raise exception 'FIT_TARGET_CHANGED'; end if;
      v_plan_set:=v_plan_exercise->'sets'->(v_index-1);
      if v_plan_set is null or coalesce(v_plan_set->>'metricType',v_plan_exercise->>'setMetric','reps')<>v_metric then raise exception 'FIT_TARGET_CHANGED'; end if;
      v_prescribed:=jsonb_array_length(v_plan_exercise->'sets');
    end if;
    if v_key is null then v_key := 'garmin_unresolved_'||substr(p_file_hash,1,24)||'_'||v_order; end if;
    v_set_completed_at := coalesce((v_item->>'completedAt')::timestamptz,p_completed_at);
    if v_set_completed_at < p_started_at or v_set_completed_at > p_completed_at then raise exception 'SET_TIME_INVALID'; end if;
    if v_metric='reps' and v_weight is not null then v_volume := v_volume + v_reps*v_weight; end if;

    insert into public.set_results(user_id,session_id,exercise_name,exercise_key,planned_exercise_key,exercise_order,set_index,metric_type,prescribed_set_count,
      target_reps,target_min_reps,target_max_reps,target_duration_seconds,target_min_duration_seconds,target_max_duration_seconds,target_weight_kg,target_rir,
      reps,duration_seconds,weight_kg,rpe,rir,is_warmup,completed_at)
      values(v_user,v_session,v_name,v_key,case when v_plan_set is not null then v_key else null end,v_order,v_index,v_metric,v_prescribed,
      case when v_metric='reps' then (v_plan_set->>'targetReps')::integer end,
      case when v_metric='reps' then coalesce((v_plan_set->>'minReps')::integer,(v_plan_set->>'targetReps')::integer) end,
      case when v_metric='reps' then coalesce((v_plan_set->>'maxReps')::integer,(v_plan_set->>'targetReps')::integer) end,
      case when v_metric='duration_seconds' then (v_plan_set->>'targetDurationSeconds')::integer end,
      case when v_metric='duration_seconds' then coalesce((v_plan_set->>'minDurationSeconds')::integer,(v_plan_set->>'targetDurationSeconds')::integer) end,
      case when v_metric='duration_seconds' then coalesce((v_plan_set->>'maxDurationSeconds')::integer,(v_plan_set->>'targetDurationSeconds')::integer) end,
      (v_plan_set->>'weightKg')::numeric,(v_plan_set->>'targetRir')::numeric,
      v_reps,v_seconds,v_weight,null,null,
        coalesce((v_item->>'isWarmup')::boolean,false),v_set_completed_at);
  end loop;

  update public.workout_sessions ws set total_volume_kg=v_volume,updated_at=now() where ws.id=v_session and ws.user_id=v_user;
  if not found then raise exception 'SESSION_UPDATE_NOT_CONFIRMED'; end if;

  v_summary := jsonb_build_object('totalSets',v_count,'totalVolumeKg',v_volume,'timedSets',(select count(*) from jsonb_array_elements(p_sets) s where s->>'metricType'='duration_seconds'),'averageHeartRate',p_summary->'averageHeartRate','maxHeartRate',p_summary->'maxHeartRate','calories',p_summary->'calories');
  if v_workout_id is not null then
    update public.workouts w set status='completed', payload=jsonb_set(w.payload,'{status}','"completed"'::jsonb,true),updated_at=now() where w.id=v_workout_id and w.user_id=v_user;
    if not found then raise exception 'FIT_TARGET_CHANGED'; end if;
  end if;
  if v_program_session_id is not null then
    update public.program_sessions ps set status='completed',rationale=coalesce(ps.rationale,'{}'::jsonb)||jsonb_build_object('completionSource','garmin','completedAt',p_completed_at),updated_at=now() where ps.id=v_program_session_id and ps.user_id=v_user;
    if not found then raise exception 'FIT_TARGET_CHANGED'; end if;
  end if;
  v_metadata:=jsonb_build_object('consentVersion',p_consent_version,'title',v_title,'setCount',v_count,'summary',v_summary,'source','manual_fit','provenance','user_uploaded_unverified',
    'match',v_match,'matchedWorkoutId',v_workout_id,'matchedProgramSessionId',v_program_session_id,'workoutStatusUpdated',v_workout_id is not null,'programSessionStatusUpdated',v_program_session_id is not null,
    'adaptation',case when v_program_session_id is not null then jsonb_build_object('status','pending') else null end);
  insert into public.garmin_activity_imports(user_id,provider,provider_activity_id,fit_file_hash,sport,sub_sport,started_at,completed_at,status,workout_session_id,metadata)
    values(v_user,'garmin','fit_'||substr(p_file_hash,1,24),p_file_hash,p_sport,p_sub_sport,p_started_at,p_completed_at,'imported',v_session,
      v_metadata) returning id into v_import_id;
  return query select v_session,false,v_import_id,v_metadata;
end;
$$;
revoke all on function public.commit_garmin_fit_v1(text,text,text,text,timestamptz,timestamptz,integer,text,jsonb,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.commit_garmin_fit_v1(text,text,text,text,timestamptz,timestamptz,integer,text,jsonb,jsonb,jsonb,jsonb) to authenticated;
commit;
