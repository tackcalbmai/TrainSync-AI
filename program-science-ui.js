import { translate as t, getLanguage, exerciseLabel, labelCount } from "./lib/i18n.mjs";
import "./program-missed-session-ui.js";
import "./program-adjustment-explain-ui.js";
import { currentUser } from "./lib/supabase-client.js";
import { listProgramAdjustments, listPrograms } from "./lib/program-client.js";
import { CLAIMS, SOURCES } from "./lib/scientific-framework.mjs";
import { ADAPTATION_CLAIMS, ADAPTATION_SOURCES } from "./lib/adaptation-evidence.mjs";

const ALL_CLAIMS = { ...CLAIMS, ...ADAPTATION_CLAIMS };
const ALL_SOURCES = { ...SOURCES, ...ADAPTATION_SOURCES };

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>\"]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[char]));
}
function titleCase(value) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}
function evidenceLabel(item) {
  const claims = Array.isArray(item?.evidence_claim_ids) ? item.evidence_claim_ids : [];
  if (item?.evidence_level === "heuristic") return claims.length ? "EVIDENCE-INFORMED HEURISTIC" : "PRODUCT HEURISTIC";
  return `${String(item?.evidence_level || "unknown").toUpperCase()} EVIDENCE`;
}
function sourceList(claimIds = []) {
  const ids = new Set();
  for (const claimId of claimIds) {
    const claim = ALL_CLAIMS[claimId];
    for (const sourceId of claim?.sourceIds || []) ids.add(sourceId);
  }
  return [...ids].map((id) => ({ id, ...ALL_SOURCES[id] })).filter((item) => item.title);
}
function confidenceLabel(value) {
  if (value == null || !Number.isFinite(Number(value))) return "NOT SCORED";
  return "RULE-BASED SCORE · NOT A PROBABILITY";
}
function traceMarkup(item) {
  const claimIds = Array.isArray(item.evidence_claim_ids) ? item.evidence_claim_ids : [];
  const ruleKeys = Array.isArray(item.evidence_rule_keys) ? item.evidence_rule_keys : [];
  const sources = sourceList(claimIds);
  const claims = claimIds.map((id) => ALL_CLAIMS[id]).filter(Boolean);
  const sourceMarkup = sources.length
    ? sources.slice(0, 5).map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer"><strong>${escapeHtml(source.title)}</strong><small>${escapeHtml(String(source.year || ""))} · ${escapeHtml(t("Original publication title"))}</small></a>`).join("")
    : `<div class="science-empty">${t("No external evidence claim is attached to this exact rule. It is a product guardrail.")}</div>`;
  const claimMarkup = claims.length
    ? claims.map((claim) => `<li>${escapeHtml(t(claim.statement))}${claim.applicability ? `<p>${escapeHtml(t(claim.applicability))}</p>` : ""}</li>`).join("")
    : `<li>${t("This exact implementation is intentionally classified as a product heuristic.")}</li>`;
  return `<div class="science-trace-main">
    <div class="science-trace-badges"><span>${escapeHtml(t(evidenceLabel(item)))}</span><span>${escapeHtml(t(confidenceLabel(item.decision_confidence)))}</span></div>
    <strong>${escapeHtml(t(({progress_load:"LOAD PROGRESSED",progress_reps:"REPS PROGRESSED",progress_duration:"TIME PROGRESSED",progress_variant:"VARIANT PROGRESSED",reduce_volume:"VOLUME REDUCED",restore_volume:"VOLUME RESTORED",hold:"PRESCRIPTION HELD",reduce_or_review:"REVIEW REQUIRED"})[item.adjustment_type]||titleCase(item.adjustment_type)))}</strong>
    <p>${escapeHtml(t(item.reason_text))}</p>
    <details class="science-trace-details">
      <summary>${t("WHY THIS CHANGED")}</summary>
      <dl>
        <div><dt>${t("Decision source")}</dt><dd>${escapeHtml(t(item.decision_source || "deterministic"))}</dd></div>
        <div><dt>${t("Science contract")}</dt><dd>${escapeHtml(item.science_version || "legacy")}</dd></div>
        <div><dt>${t("Rule")}</dt><dd>${escapeHtml(ruleKeys.length ? ruleKeys.map(titleCase).join(" · ") : t("Unbound / manual"))}</dd></div>
      </dl>
      <div class="science-trace-claims"><b>${t("WHAT THE EVIDENCE ACTUALLY SUPPORTS")}</b><ul>${claimMarkup}</ul></div>
      <div class="science-trace-sources"><b>${t("SOURCES")}</b>${sourceMarkup}</div>
    </details>
  </div>`;
}

async function loadScienceTrace() {
  const side = document.querySelector(".program-side");
  if (!side || !currentUser()) return;
  try {
    const programs = await listPrograms(20);
    const program = programs.find((item) => item.status === "active") || programs.find((item) => item.status === "draft") || programs[0];
    if (!program) return;
    const adjustments = await listProgramAdjustments(program.id, 20);
    const latest = adjustments?.[0];
    if (!latest) return;
    let card = document.querySelector("#scienceTraceCard");
    if (!card) {
      card = document.createElement("article");
      card.id = "scienceTraceCard";
      card.className = "side-program-card science-trace-card";
      const philosophy = side.querySelector(".philosophy-card");
      side.insertBefore(card, philosophy || null);
    }
    card.innerHTML = `<div class="mini-head"><span>${t("SCIENCE TRACE")}</span><span>${t("LATEST CHANGE")}</span></div>${traceMarkup(latest)}`;
  } catch {
    // Science trace is explanatory UI only; it must never block the Program workspace.
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(loadScienceTrace, 250));
else setTimeout(loadScienceTrace, 250);
