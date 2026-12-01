import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, webkit } from "playwright";
import { createWorkoutFromIntent, validateWorkout, workoutSummary } from "../lib/workout.mjs";
import { translate, exerciseLabel } from "../lib/i18n.mjs";

const origin="http://127.0.0.1:4173";
const session={access_token:"browser-fixture-only",refresh_token:"fixture-refresh",user:{id:"11111111-1111-4111-8111-111111111111",email:"fixture@example.invalid"}};
const dbId="22222222-2222-4222-8222-222222222222";
const workout=createWorkoutFromIntent("45-minute upper-body workout, moderate intensity",{scheduledDate:"2026-12-01",timezone:"Europe/Riga"});
// Explicitly unknown working load; this is a fixture, not user data.
for(const exercise of workout.exercises)for(const set of exercise.sets)set.weightKg=null;
const server=spawn(process.execPath,["server.mjs"],{env:{...process.env,PORT:"4173"},stdio:"inherit"});
const failures=[];
let passed=0;
async function untilServer(){
  for(let i=0;i<60;i++){
    try { if((await fetch(origin+"/")).ok)return; }catch{}
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw Error("Local server did not start");
}
async function fixture(browser, language, viewport, authenticated=true){
  const context=await browser.newContext({viewport,deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:"en-US",timezoneId:"Europe/Riga",serviceWorkers:"block"});
  await context.addInitScript(({language,session,authenticated})=>{
    if(!localStorage.getItem("trainsync:language"))localStorage.setItem("trainsync:language",language);
    if(authenticated&&!localStorage.getItem("trainsync:supabase-session"))localStorage.setItem("trainsync:supabase-session",JSON.stringify(session));
  },{language,session,authenticated});
  let recoveryCount=0, saveAttempts=0, completionPayloads=[];
  const profile={user_id:session.user.id,timezone:"Europe/Riga",units:"metric",default_workout_minutes:45,equipment:["barbell","bench"]};
  const row={id:dbId,user_id:session.user.id,client_workout_id:workout.id,revision:workout.revision,title:workout.title,status:"draft",scheduled_date:workout.scheduledDate,payload:workout};
  await context.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
    const json=(data,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":origin,"access-control-allow-headers":"authorization, apikey, content-type, prefer, x-client-info, accept-profile, content-profile","access-control-allow-methods":"GET,POST,PATCH,OPTIONS"},body:JSON.stringify(data)});
    if(url.origin===origin){
      if(path==="/api/generate")return json({workout,validation:validateWorkout(workout),summary:workoutSummary(workout)});
      if(path==="/api/publish")return json({mode:"mock",connected:false,authorizationValid:false});
      if(path==="/api/import-fit")return json({mode:"manual",imports:[],connected:false});
      if(path.startsWith("/api/"))return json({ok:true});
      return route.continue();
    }
    if(url.hostname==="sjihbrpbhfttuyzmbfku.supabase.co"){
      if(method==="OPTIONS")return json({});
      if(path==="/auth/v1/user")return json(session.user);
      if(path==="/auth/v1/recover"){recoveryCount++;return json({});}
      if(path==="/auth/v1/token")return json(session);
      if(path==="/rest/v1/athlete_profiles")return json([profile]);
      if(path==="/rest/v1/workouts")return json([row]);
      if(path==="/rest/v1/rpc/complete_workout_session"){
        saveAttempts++;completionPayloads.push(req.postDataJSON());
        if(saveAttempts===1)return json({message:"Fixture network failure"},503);
        return json([{workout_session_id:"33333333-3333-4333-8333-333333333333"}]);
      }
      return json([]);
    }
    // Never access a real third-party service or use a real account during these tests.
    return route.abort();
  });
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",error=>errors.push(String(error)));
  page.on("dialog",dialog=>dialog.accept());
  return {context,page,errors,stats:()=>({recoveryCount,saveAttempts,completionPayloads})};
}
async function layout(page,lang,nav=true){
  await page.waitForFunction(lang=>document.documentElement.lang===lang,lang);
  const result=await page.evaluate(()=>{
    const visible=el=>el.getClientRects().length>0&&!el.closest("[hidden]")&&getComputedStyle(el).visibility!=="hidden";
    const tiny=[...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select')].filter(visible).filter(el=>parseFloat(getComputedStyle(el).fontSize)<16).map(el=>el.id||el.name||el.tagName);
    const nav=document.querySelector(".app-tabbar");
    return {width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,tiny,navVisible:nav&&visible(nav),tabCount:nav?.querySelectorAll("a").length,navBottom:nav?.getBoundingClientRect().bottom,height:window.innerHeight};
  });
  assert.ok(result.scrollWidth<=result.width+1, "Horizontal overflow: "+JSON.stringify(result));
  assert.deepEqual(result.tiny,[],"Inputs smaller than 16px");
  if(nav){assert.ok(result.navVisible,"Navigation hidden");assert.equal(result.tabCount,5);assert.ok(result.navBottom<=result.height+2);}
}
async function run(browser,name,fn,lang,viewport,authenticated=true){
  const f=await fixture(browser,lang,viewport,authenticated);
  try{await fn(f);assert.deepEqual(f.errors,[],"Uncaught JavaScript errors");passed++;console.log("PASS",name);}
  catch(error){failures.push({name,error:String(error)});console.error("FAIL",name,error);}
  finally{await f.context.close();}
}
try{
  await untilServer();
  for(const [name,engine] of [["Chromium",chromium],["WebKit",webkit]]){
    const browser=await engine.launch({headless:true});
    try{
      for(const lang of ["en","ru","lv"]){
        for(const width of [320,393]){
          await run(browser,name+" "+lang+" "+width+"px workspace",async({page})=>{
            for(const path of ["/","/program","/history","/progress","/profile","/integrations"]){
              await page.goto(origin+path);
              await page.locator("#appLanguage").waitFor();
              assert.equal(new URL(page.url()).pathname,path);
              assert.equal(await page.locator("#appLanguage").inputValue(),lang);
              if(path==="/"){await page.locator("#exerciseList .exercise-item").first().waitFor(); assert.equal((await page.locator("#workoutTitle").innerText()).trim(),translate(workout.title,lang));}
              if(path==="/profile")await page.waitForFunction(()=>!document.querySelector("#profileSave").disabled);
              await layout(page,lang);
              if(path==="/integrations"){await page.locator("#providerState").filter({hasText:translate("WAITING FOR GARMIN ACCESS",lang)}).waitFor();assert.equal((await page.locator("#importList").innerText()).trim(),translate("No Garmin activity imports yet.",lang));}
            }
          },lang,{width,height:852});
        }
      }
      await run(browser,name+" localized privacy notice",async({page})=>{
        await page.goto(origin+"/privacy");
        await page.locator("#appLanguage").waitFor();
        assert.equal((await page.locator("h1").innerText()).trim(),translate("Privacy policy","lv"));
        await layout(page,"lv",false);
        await page.locator("#appLanguage").selectOption("ru");
        await page.waitForFunction(()=>document.documentElement.lang==="ru");
        assert.equal((await page.locator("h1").innerText()).trim(),translate("Privacy policy","ru"));
        assert.equal(await page.locator("a[href^=mailto]").count(),1);
        await layout(page,"ru",false);
      },"lv",{width:320,height:852},false);
      await run(browser,name+" language switching and password recovery",async({page,stats})=>{
        await page.goto(origin+"/");
        await page.locator("#appLanguage").selectOption("lv");
        await page.waitForFunction(()=>document.documentElement.lang==="lv");
        await page.locator("#accountButton").click();
        await page.locator("#authForgot").click();
        await page.locator("#authEmail").fill("fixture@example.invalid");
        await page.locator("#authSubmit").click();
        await page.locator("#authFeedback.success").waitFor();
        assert.equal(stats().recoveryCount,1);
        assert.equal(await page.locator("#authFeedback").innerText(),translate("If an account exists for that email, a reset link has been requested. Check your inbox and spam folder.","lv"));
        await layout(page,"lv");
        await page.locator("#authClose").click();
        assert.equal(await page.locator("#authModal").isVisible(),false);
      },"en",{width:393,height:852},false);
      await run(browser,name+" actual workout and retry after reload",async({page,stats})=>{
        await page.goto(origin+"/");
        await page.locator("#exerciseList .exercise-item").first().waitFor();
        await page.waitForLoadState("networkidle");
        await page.locator("#startWorkoutButton").click();
        await page.waitForURL("**/workout");
        await page.locator("#actualMetric").waitFor();
        await page.locator("#exerciseName").filter({hasText:exerciseLabel(workout.exercises[0].exerciseKey,workout.exercises[0].name,"ru")}).waitFor();
        assert.equal(await page.locator("#actualWeight").inputValue(),"","Unknown weight must stay blank");
        assert.equal(await page.locator("#exerciseName").innerText(),exerciseLabel(workout.exercises[0].exerciseKey,workout.exercises[0].name,"ru"));
        await layout(page,"ru",false);
        await page.locator("#actualMetric").fill("8");
        await page.locator("#actualWeight").fill("30");
        await page.locator("#actualRir").fill("2");
        await page.locator("#completeSet").click();
        if(await page.locator("#restOverlay").isVisible())await page.locator("#skipRest").click();
        await page.locator("#finishEarly").click();
        await page.locator("#finishSave").click();
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem("trainsync:live-workout:v1")||"null")?.uploadState==="pending");
        await page.locator("#finishSave").filter({hasText:translate("RETRY SAVE →","ru")}).waitFor();
        await page.reload();
        await page.locator("#finishSave").filter({hasText:translate("RETRY SAVE →","ru")}).waitFor();
        await page.locator("#finishSave").click();
        await page.waitForURL(origin+"/");
        await page.waitForLoadState("networkidle");
        const {saveAttempts,completionPayloads}=stats();
        assert.equal(saveAttempts,2);
        assert.equal(completionPayloads[0].p_completion_key,completionPayloads[1].p_completion_key);
        assert.deepEqual(completionPayloads[0].p_actual_sets,completionPayloads[1].p_actual_sets);
        assert.equal(completionPayloads[1].p_actual_sets.length,1);
        assert.equal(completionPayloads[1].p_actual_sets[0].weightKg,30);
        assert.equal(completionPayloads[1].p_actual_sets[0].rir,2);
      },"ru",{width:393,height:852});
    }finally{await browser.close();}
  }
  console.log("BROWSER RESULTS",JSON.stringify({passed,failed:failures.length,failures}));
  if(failures.length)process.exitCode=1;
}finally{server.kill();}
