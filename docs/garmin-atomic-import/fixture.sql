-- Synthetic schema for isolated tests only; does not establish live schema compatibility.
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,public to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
create table public.workout_sessions(id uuid primary key default gen_random_uuid(),user_id uuid not null,title text,started_at timestamptz,completed_at timestamptz,duration_seconds integer,status text,notes text,total_sets integer,total_volume_kg numeric,source text,updated_at timestamptz);
create table public.set_results(id uuid primary key default gen_random_uuid(),user_id uuid not null,session_id uuid references public.workout_sessions(id) on delete cascade,exercise_name text,exercise_key text,exercise_order integer,set_index integer,metric_type text,reps integer,duration_seconds integer,weight_kg numeric,rpe numeric,rir numeric,is_warmup boolean,completed_at timestamptz,unique(session_id,exercise_order,set_index));
create table public.garmin_activity_imports(id uuid primary key default gen_random_uuid(),user_id uuid not null,provider text,provider_activity_id text,fit_file_hash text,sport text,sub_sport text,started_at timestamptz,completed_at timestamptz,status text,workout_session_id uuid references public.workout_sessions(id),metadata jsonb);
alter table public.workout_sessions enable row level security;
alter table public.set_results enable row level security;
alter table public.garmin_activity_imports enable row level security;
create policy own_sessions on public.workout_sessions to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy own_sets on public.set_results to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy own_imports on public.garmin_activity_imports to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
grant select,insert,update on public.workout_sessions,public.set_results,public.garmin_activity_imports to authenticated;
