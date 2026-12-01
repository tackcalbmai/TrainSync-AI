-- PROTOTYPE ONLY. Not a production migration. Requires schema/RLS audit.
-- Manual, standalone FIT import; plan linking and adaptation are deliberately excluded.
-- Existing duplicates must be reconciled explicitly, not deleted by migration.
begin;
create unique index if not exists garmin_import_user_hash_unique
  on public.garmin_activity_imports(user_id,fit_file_hash)
  where fit_file_hash is not null;

create or replace function public.commit_standalone_garmin_fit(
  p_file_hash text, p_title text, p_sport text, p_sub_sport text,
  p_started_at timestamptz, p_completed_at timestamptz, p_duration_seconds integer,
  p_consent_version text, p_sets jsonb
) returns table(workout_session_id uuid, duplicate boolean)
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
begin
  if v_user is null then raise exception 'SIGN_IN_REQUIRED'; end if;
  if p_file_hash is null or p_file_hash !~ '^[0-9a-f]{64}$' then raise exception 'FIT_HASH_INVALID'; end if;
  if p_consent_version is distinct from '2026-11-30' then raise exception 'CONSENT_REQUIRED'; end if;
  if p_started_at is null or p_completed_at is null or p_completed_at < p_started_at then raise exception 'SESSION_TIME_INVALID'; end if;
  if p_duration_seconds is null or p_duration_seconds < 0 or p_duration_seconds > 86400 then raise exception 'SESSION_DURATION_INVALID'; end if;
  if p_sets is null or jsonb_typeof(p_sets) <> 'array' then raise exception 'COMPLETED_SETS_REQUIRED'; end if;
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
      return query select v_existing.workout_session_id,true;
      return;
    end if;
    -- The legacy non-atomic importer may have left orphan rows. Do not retry blindly.
    raise exception 'LEGACY_IMPORT_REVIEW_REQUIRED';
  end if;

  insert into public.workout_sessions(user_id,title,started_at,completed_at,duration_seconds,status,notes,total_sets,total_volume_kg,source,updated_at)
  values(v_user,coalesce(nullif(trim(p_title),''),'Garmin Strength Training'),p_started_at,p_completed_at,p_duration_seconds,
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
    if v_order is null or v_order<1 or v_index is null or v_index<1 or v_name is null then raise exception 'SET_POSITION_INVALID'; end if;
    if v_metric is null or v_metric not in ('reps','duration_seconds') then raise exception 'SET_METRIC_INVALID'; end if;
    if v_metric='reps' and (v_reps is null or v_reps<1 or v_reps>500 or v_seconds is not null) then raise exception 'ACTUAL_REPS_INVALID'; end if;
    if v_metric='duration_seconds' and (v_seconds is null or v_seconds<1 or v_seconds>7200 or v_reps is not null) then raise exception 'ACTUAL_DURATION_INVALID'; end if;
    if v_weight is not null and (v_weight<0 or v_weight>10000 or v_weight::text in ('NaN','Infinity','-Infinity')) then raise exception 'ACTUAL_WEIGHT_INVALID'; end if;
    if v_key is null then v_key := 'garmin_unresolved_'||substr(p_file_hash,1,24)||'_'||v_order; end if;
    if v_metric='reps' and v_weight is not null then v_volume := v_volume + v_reps*v_weight; end if;

    insert into public.set_results(user_id,session_id,exercise_name,exercise_key,exercise_order,set_index,metric_type,reps,duration_seconds,weight_kg,rpe,rir,is_warmup,completed_at)
      values(v_user,v_session,v_name,v_key,v_order,v_index,v_metric,v_reps,v_seconds,v_weight,null,null,
        coalesce((v_item->>'isWarmup')::boolean,false),p_completed_at);
  end loop;

  update public.workout_sessions ws set total_volume_kg=v_volume,updated_at=now() where ws.id=v_session and ws.user_id=v_user;
  if not found then raise exception 'SESSION_UPDATE_NOT_CONFIRMED'; end if;

  insert into public.garmin_activity_imports(user_id,provider,provider_activity_id,fit_file_hash,sport,sub_sport,started_at,completed_at,status,workout_session_id,metadata)
    values(v_user,'garmin','fit_'||substr(p_file_hash,1,24),p_file_hash,p_sport,p_sub_sport,p_started_at,p_completed_at,'imported',v_session,
      jsonb_build_object('consentVersion',p_consent_version,'title',p_title,'setCount',v_count,'summary',jsonb_build_object('totalSets',v_count,'totalVolumeKg',v_volume),'source','manual_fit'));
  return query select v_session,false;
end;
$$;
revoke all on function public.commit_standalone_garmin_fit(text,text,text,text,timestamptz,timestamptz,integer,text,jsonb) from public,anon;
grant execute on function public.commit_standalone_garmin_fit(text,text,text,text,timestamptz,timestamptz,integer,text,jsonb) to authenticated;
commit;
