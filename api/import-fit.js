import { parseGarminFitActivity } from "../lib/garmin-fit.mjs";
import { matchGarminActivityToWorkout } from "../lib/garmin-activity-ingestion.mjs";

import { runProgramAdaptation } from "../lib/adaptation-service.mjs";
import { methodNotAllowed } from "../lib/http.mjs";

const SUPABASE_URL = "https://sjihbrpbhfttuyzmbfku.supabase.co";
const SUPABASE_KEY = "sb_publishable_bdSY8_XqGMnc5BylaWLROw_8ObfQkwI";
const MAX_FIT_BYTES = 3 * 1024 * 1024;
const MAX_FIT_BASE64_CHARS = Math.ceil(MAX_FIT_BYTES / 3) * 4;
function bearerToken(req) { const match = /^Bearer\s+(.+)$/i.exec(req.headers?.authorization || ""); return match?.[1] || null; }
function headers(token, extra = {}) { return { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...extra }; }
async function parseResponse(response) { const text = await response.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; } if (!response.ok) { const error = new Error(data?.message || data?.error || `Supabase request failed (${response.status})`); error.status = response.status; throw error; } return data; }
async function authenticate(token) { if (!token) return null; try { const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }); if (!response.ok) return null; const user = await response.json(); return user?.id ? user : null; } catch { return null; } }
async function rest(token, path, options = {}) { const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...options, headers: headers(token, options.headers || {}), signal: AbortSignal.timeout(12000) }); return parseResponse(response); }
function decodeBase64Fit(value) { if (typeof value !== "string" || !value.trim()) throw new Error("FIT_FILE_REQUIRED"); const clean = value.includes(",") ? value.slice(value.indexOf(",") + 1) : value; if (clean.length > MAX_FIT_BASE64_CHARS) throw new Error("FIT_FILE_TOO_LARGE"); const bytes = Buffer.from(clean, "base64"); if (!bytes.length) throw new Error("FIT_FILE_EMPTY"); if (bytes.length > MAX_FIT_BYTES) throw new Error("FIT_FILE_TOO_LARGE"); return new Uint8Array(bytes); }
function fitParseMessage(error) { if (error?.message === "FIT_FILE_REQUIRED") return "Choose a FIT file to import."; if (error?.message === "FIT_FILE_EMPTY") return "The FIT file is empty."; if (error?.message === "FIT_FILE_TOO_LARGE") return "FIT files must be 3 MB or smaller."; return "TrainSync could not read this FIT file."; }
async function recentImports(token, userId) { const query = new URLSearchParams({ select: "id,provider_activity_id,sport,sub_sport,started_at,completed_at,status,error_code,metadata,created_at,updated_at", user_id: `eq.${userId}`, order: "created_at.desc", limit: "10" }); return rest(token, `garmin_activity_imports?${query}`); }
async function plannedWorkouts(token, userId) { const query = new URLSearchParams({ select: "id,title,sport,status,scheduled_date,timezone,estimated_duration_minutes,payload,revision,created_at,updated_at", user_id: `eq.${userId}`, order: "scheduled_date.desc.nullslast,created_at.desc", limit: "30" }); const rows = await rest(token, `workouts?${query}`); return (Array.isArray(rows) ? rows : []).filter((row) => !["completed", "archived"].includes(row.status)).map((row) => ({ ...row, matchSource: "workout" })); }
async function athleteTimezone(token, userId) { const q = new URLSearchParams({ select:"timezone", user_id:`eq.${userId}`, limit:"1" }); const rows = await rest(token, `athlete_profiles?${q}`); return rows?.[0]?.timezone || "UTC"; }
async function activeProgramSessions(token, userId) {
  const pq = new URLSearchParams({ select:"id", user_id:`eq.${userId}`, status:"eq.active", order:"updated_at.desc", limit:"1" });
  const programs = await rest(token, `training_programs?${pq}`);
  const programId = programs?.[0]?.id;
  if (!programId) return [];
  const timezone = await athleteTimezone(token, userId).catch(() => "UTC");
  const q = new URLSearchParams({ select:"id,program_id,title,status,scheduled_date,workout_id,payload,rationale,revision,created_at,updated_at", user_id:`eq.${userId}`, program_id:`eq.${programId}`, status:"in.(planned,generated)", order:"scheduled_date.asc", limit:"40" });
  const rows = await rest(token, `program_sessions?${q}`);
  return (Array.isArray(rows) ? rows : []).map((row) => ({ ...row, timezone, sport:"strength", matchSource:"program_session" }));
}
function providerState() { return { provider: "garmin", automaticSync: false, officialAccess: "waiting_for_garmin_access", ingestion: "ready", manualFitTest: true }; }
function adaptationSummary(result) {
  if (!result) return null;
  return {
    status: result.status || "unknown",
    reasonCode: result.reasonCode || null,
    proposalCount: Array.isArray(result.plan?.proposals) ? result.plan.proposals.length : 0,
    appliedProposalCount: Array.isArray(result.plan?.proposals) ? result.plan.proposals.filter((item) => item?.applied).length : 0,
    bundleCount: Number(result.bundleCount || result.bundles?.length || 0),
    appliedBundleCount: Array.isArray(result.appliedBundles) ? result.appliedBundles.length : 0,
    conflictCount: Array.isArray(result.conflicts) ? result.conflicts.length : 0,
  };
}

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) return methodNotAllowed(res, ["GET", "POST"]);
  const token = bearerToken(req); const user = await authenticate(token); if (!user) return res.status(401).json({ error: "SIGN_IN_REQUIRED" });
  if (req.method === "GET") {
    try { return res.status(200).json({ ...providerState(), imports:await recentImports(token,user.id) }); }
    catch { return res.status(503).json({error:"IMPORT_LOOKUP_FAILED",message:"Could not check Garmin import history."}); }
  }

  if (req.body?.consentVersion !== "2026-11-30") return res.status(400).json({ error: "CONSENT_REQUIRED", message: "Confirm the current FIT import privacy notice before uploading." });
  let activity;
  try { const bytes = decodeBase64Fit(req.body?.fitBase64); activity = parseGarminFitActivity(bytes); }
  catch (error) { return res.status(400).json({ error: error?.message === "FIT_FILE_TOO_LARGE" ? "FIT_FILE_TOO_LARGE" : "FIT_PARSE_FAILED", message: fitParseMessage(error) }); }

  const providerActivityId = activity.providerActivityId;
  if (!activity.isStrength) return res.status(422).json({error:"NOT_STRENGTH_ACTIVITY",activity});
  if (!activity.sets.length) return res.status(422).json({error:"NO_STRENGTH_SETS_FOUND",activity});
  if (!activity.startedAt || !activity.completedAt) return res.status(422).json({error:"SESSION_TIME_INVALID",message:"The FIT file does not contain valid session timestamps."});

  let candidates;
  try {
    const [programs,workouts] = await Promise.all([activeProgramSessions(token,user.id),plannedWorkouts(token,user.id)]);
    const programWorkoutIds=new Set(programs.map(row=>row.workout_id).filter(Boolean));
    candidates=[...programs,...workouts.filter(row=>!programWorkoutIds.has(row.id))];
  } catch { return res.status(503).json({error:"IMPORT_LOOKUP_FAILED",message:"Could not check Garmin import history."}); }
  const match=matchGarminActivityToWorkout(activity,candidates);
  const proposed=match.matched?candidates.find(row=>row.id===match.best?.workoutId):null;
  // A legacy name-only plan, or ambiguous warmup positioning, is a suggestion
  // only. The import remains standalone rather than guessing a prescription.
  const safeTarget=proposed && Number.isInteger(proposed.revision) &&
    proposed.payload?.exercises?.every(e=>e.exerciseKey && Array.isArray(e.sets) && !e.sets.some(s=>s.isWarmup)) &&
    !activity.sets.some(s=>s.isWarmup) ? proposed : null;
  const target=safeTarget?{kind:safeTarget.matchSource,id:safeTarget.id,revision:safeTarget.revision,
    payload:safeTarget.payload,scheduledDate:safeTarget.scheduled_date,workoutId:safeTarget.workout_id||null}:null;
  const confirmedMatch={...match,matched:Boolean(target)};
  let committed;
  try {
    const rows=await rest(token,"rpc/commit_garmin_fit_v1",{method:"POST",body:JSON.stringify({
      p_file_hash:activity.fileHash,p_title:activity.title,p_sport:activity.sport,p_sub_sport:activity.subSport,
      p_started_at:activity.startedAt,p_completed_at:activity.completedAt,p_duration_seconds:activity.durationSeconds,
      p_consent_version:req.body.consentVersion,p_sets:activity.sets,p_summary:activity.summary,p_target:target,p_match:confirmedMatch,
    })});
    committed=Array.isArray(rows)?rows[0]:rows;
    if (!committed?.workout_session_id || !committed?.import_id) throw new Error("IMPORT_RESULT_UNCONFIRMED");
  } catch(error) {
    if (error.message==="FIT_TARGET_CHANGED") return res.status(409).json({error:"FIT_TARGET_CHANGED",message:"The matched training plan changed. Reload and review before importing again."});
    if (error.message==="LEGACY_IMPORT_REVIEW_REQUIRED") return res.status(409).json({error:"LEGACY_IMPORT_REVIEW_REQUIRED",message:"An older import needs review. No duplicate training session was created."});
    if (["SESSION_TIME_INVALID","SET_TIME_INVALID","SESSION_DURATION_INVALID","SET_POSITION_INVALID","SET_METRIC_INVALID","ACTUAL_REPS_INVALID","ACTUAL_DURATION_INVALID","ACTUAL_WEIGHT_INVALID","COMPLETED_SET_COUNT_INVALID","SESSION_TITLE_INVALID","DUPLICATE_ACTUAL_SET_POSITION"].includes(error.message)) return res.status(422).json({error:"FIT_MEASUREMENTS_INVALID",message:"The FIT measurements do not meet the supported import format."});
    // A timeout may happen after a committed transaction. Never clean up or
    // fall back to separate writes; retrying the same bytes resolves the hash.
    return res.status(503).json({error:"IMPORT_RESULT_UNCONFIRMED",message:"Import result could not be confirmed. Retry the same FIT file safely."});
  }
  const metadata=committed.import_metadata||{};
  let adaptation=metadata.adaptation||null;
  if (!committed.duplicate && metadata.matchedProgramSessionId) {
    try { adaptation=adaptationSummary(await runProgramAdaptation({token,userId:user.id,workoutSessionId:committed.workout_session_id,apply:true})); }
    catch { adaptation={status:"error",reasonCode:"ADAPTATION_POST_IMPORT_FAILED"}; }
    try { await rest(token,`garmin_activity_imports?id=eq.${encodeURIComponent(committed.import_id)}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({metadata:{...metadata,adaptation},updated_at:new Date().toISOString()})}); }
    catch { /* The workout is already committed. Never report that it was lost. */ }
  }
  return res.status(200).json({imported:true,duplicate:Boolean(committed.duplicate),providerActivityId,
    workoutSessionId:committed.workout_session_id,matchedProgramSessionId:metadata.matchedProgramSessionId||null,
    matchedWorkoutId:metadata.matchedWorkoutId||null,workoutStatusUpdated:Boolean(metadata.workoutStatusUpdated),
    programSessionStatusUpdated:Boolean(metadata.programSessionStatusUpdated),adaptation,match:metadata.match||null,activity});
}
