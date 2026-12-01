import { translate as t, getLanguage, exerciseLabel, labelCount } from "./lib/i18n.mjs";
import { getProfile, getSession } from "./lib/supabase-client.js";
import { listPrograms, listProgramSessions } from "./lib/program-client.js";
import { findMissedProgramSessions, missedSessionOptions } from "./lib/missed-session-policy.mjs";
import { localIsoDate } from "./lib/program-session-workout.mjs";

const side = document.querySelector(".program-side");
const toast = document.querySelector("#toast");
let currentProgram = null;
let currentSessions = [];
let todayIso = null;

if (!document.querySelector('link[href="/program-missed-session.css"]')) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/program-missed-session.css";
  document.head.appendChild(link);
}

function esc(value) { return String(value ?? "").replace(/[&<>\"]/g,(char)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[char])); }
function show(message, success = false) { if(!toast)return; toast.textContent=t(message); toast.className=`toast show${success?" success":""}`; clearTimeout(show.timer); show.timer=setTimeout(()=>{toast.className="toast";},3600); }
async function api(payload) { const session=getSession(); if(!session?.access_token)throw new Error("SIGN_IN_REQUIRED"); const response=await fetch("/api/adapt-session",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify(payload)}); const data=await response.json().catch(()=>null); if(!response.ok)throw Object.assign(new Error(data?.message||data?.error||"Missed-session update failed."),{data}); return data; }
function labelDate(value) { const d=new Date(`${value}T12:00:00Z`); return new Intl.DateTimeFormat(getLanguage(),{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"}).format(d).toUpperCase(); }
function ensureCard() { let card=document.querySelector("#missedSessionCard"); if(card||!side)return card; card=document.createElement("article"); card.id="missedSessionCard"; card.className="side-program-card missed-session-card"; side.insertBefore(card,side.firstElementChild||null); return card; }
function warningText(option) { const codes=(option.warnings||[]).map((item)=>item.code); if(codes.includes("ADJACENT_SHARED_FATIGUE"))return"Back-to-back days share a limiting fatigue demand. The move is allowed, not automatically preferred."; if(codes.includes("ADJACENT_SESSION"))return"This creates back-to-back training days, but substantial direct muscle overlap was not detected."; return"Spacing checks passed."; }
function render() {
  const card=ensureCard(); if(!card)return;
  const missed=findMissedProgramSessions(currentSessions,todayIso);
  card.hidden=missed.length===0;
  if(!missed.length){card.innerHTML="";return;}
  card.innerHTML=`<div class="mini-head"><span>${t("MISSED SESSION")}</span><span>${missed.length} OPEN</span></div><p class="missed-session-intro">${t("Move it only when the remaining schedule still makes sense, or skip it and continue. TrainSync never adds catch-up volume automatically.")}</p><div id="missedSessionList"></div>`;
  const list=card.querySelector("#missedSessionList");
  list.innerHTML=missed.map((item)=>{
    const options=missedSessionOptions({missedSession:item,sessions:currentSessions,todayIso,maxSearchDays:3});
    const moves=options.moveOptions.map((option)=>`<button type="button" data-action="move" data-id="${esc(item.id)}" data-date="${esc(option.candidateDate)}" title="${esc(warningText(option))}">MOVE · ${esc(labelDate(option.candidateDate))}</button>`).join("");
    const noMove=!options.moveOptions.length?'<p class="missed-session-warning">No safe automatic move exists before the next planned session.</p>':"";
    return `<section class="missed-session-item"><div class="missed-session-head"><strong>${esc(t(item.title))}</strong><span>MISSED ${esc(labelDate(item.scheduled_date))}</span></div>${noMove}<div class="missed-move-options">${moves}<button class="skip" type="button" data-action="skip" data-id="${esc(item.id)}">${t("SKIP & CONTINUE")}</button></div><small class="missed-session-note">${t("A move changes only this session. A skip does not add replacement sets elsewhere.")}</small></section>`;
  }).join("");
}
async function refresh() {
  const programs=await listPrograms(20);
  currentProgram=programs.find((item)=>item.status==="active")||null;
  if(!currentProgram){currentSessions=[];const card=ensureCard();if(card)card.hidden=true;return;}
  const profile=await getProfile().catch(()=>null);
  todayIso=localIsoDate(profile?.timezone||"UTC",new Date());
  currentSessions=await listProgramSessions(currentProgram.id);
  render();
}
side?.addEventListener("click",async(event)=>{
  const button=event.target.closest("#missedSessionCard button[data-action]"); if(!button)return;
  const id=button.dataset.id,action=button.dataset.action;
  for(const el of document.querySelectorAll(`#missedSessionCard button[data-id="${CSS.escape(id)}"]`))el.disabled=true;
  try{
    const payload={action:"resolve_missed_session",programSessionId:id,resolution:action==="move"?"move":"skip"};
    if(action==="move")payload.candidateDate=button.dataset.date;
    const result=await api(payload);
    show(action==="move"?`Session moved to ${labelDate(result.result?.scheduled_date||button.dataset.date)} ✓`:"Missed session skipped. Program continues without catch-up volume ✓",true);
    await refresh();
    setTimeout(()=>location.reload(),350);
  }catch(error){show(error.message);for(const el of document.querySelectorAll(`#missedSessionCard button[data-id="${CSS.escape(id)}"]`))el.disabled=false;}
});
refresh().catch(()=>{const card=ensureCard();if(card)card.hidden=true;});
