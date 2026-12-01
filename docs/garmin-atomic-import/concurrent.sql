set role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
select workout_session_id,duplicate from public.commit_garmin_fit_v1(repeat('c',64),'Concurrent','training','strength_training','2026-12-01 10:00Z','2026-12-01 11:00Z',3600,'2026-11-30','[{"exerciseName":"Bench","exerciseOrder":1,"setIndex":1,"metricType":"reps","reps":8,"weightKg":20}]');
