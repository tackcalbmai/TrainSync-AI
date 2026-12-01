import { translate as t, getLanguage, exerciseLabel, labelCount } from "./lib/i18n.mjs";
import { listProgramAdjustments, listPrograms } from "./lib/program-client.js";
import { explainProgramAdjustment } from "./lib/adaptation-explanation.mjs";

const list = document.querySelector("#adjustmentList");
const count = document.querySelector("#adjustmentCount");
let adjustments = [];
let rendering = false;

function ensureStylesheet() {
  if (document.querySelector('link[data-adaptation-explain-style]')) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/program-adjustment-explain.css";
  link.dataset.adaptationExplainStyle = "true";
  document.head.appendChild(link);
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>\"]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[char]));
}
function dateLabel(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getLanguage(), { day:"numeric", month:"short", year:"numeric" }).format(date);
}
function auditDetails(model) {
  const meta = [
    model.scienceVersion ? `SCIENCE ${model.scienceVersion}` : null,
    model.reasonCode ? model.reasonCode.replaceAll("_", " ") : null,
    model.rules.length ? `${model.rules.length} RULE${model.rules.length === 1 ? "" : "S"}` : null,
    model.claims.length ? `${model.claims.length} CLAIM${model.claims.length === 1 ? "" : "S"}` : null,
  ].filter(Boolean).join(" · ");
  return `<details class="adjustment-audit"><summary>${t("SCIENTIFIC AUDIT")}</summary>${model.reasonText ? `<p>${escapeHtml(model.reasonText)}</p>` : ""}${meta ? `<small>${escapeHtml(meta)}</small>` : ""}</details>`;
}
function card(item) {
  const model = explainProgramAdjustment(item);
  const confidence = model.confidencePct == null ? "NOT SCORED" : "RULE-BASED SCORE · NOT A PROBABILITY";
  const meta = [t(confidence),t(model.evidenceLevel==="heuristic"?(model.claims.length?"EVIDENCE-INFORMED HEURISTIC":"PRODUCT HEURISTIC"):`${model.evidenceLevel.toUpperCase()} EVIDENCE`), dateLabel(model.createdAt)].filter(Boolean).join(" · ");
  return `<article class="adjustment adjustment-explained">
    <div class="adjustment-head"><strong>${escapeHtml(t(model.title))}</strong><span>${t("WHY THIS CHANGED")}</span></div>
    <p>${escapeHtml(t(model.why))}</p>
    <div class="adjustment-change">${escapeHtml(t(model.change))}</div>
    <small>${escapeHtml(meta)}</small>
    ${auditDetails(model)}
  </article>`;
}
function render() {
  if (!list || !count) return;
  rendering = true;
  count.textContent = labelCount(adjustments.length,"changes");
  list.innerHTML = adjustments.length
    ? adjustments.slice(0, 8).map(card).join("")
    : `<div class="empty-program">${t("No adaptations yet. The program changes after real performance data, not because a calendar page turned.")}</div>`;
  queueMicrotask(() => { rendering = false; });
}
async function refresh() {
  if (!list || !count) return;
  const programs = await listPrograms(20);
  const program = programs.find((item) => item.status === "active") || programs.find((item) => item.status === "draft") || programs[0] || null;
  adjustments = program ? await listProgramAdjustments(program.id, 100).catch(() => []) : [];
  render();
}

ensureStylesheet();
if (list) {
  const observer = new MutationObserver(() => {
    if (!rendering && adjustments.length) render();
  });
  observer.observe(list, { childList:true });
}

refresh().catch(() => {});
