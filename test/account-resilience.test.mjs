import test from "node:test";
import assert from "node:assert/strict";
import { accountFetch, authorizedFetch, getSession, refreshSession, requestPasswordReset, saveProfile, signIn, signOut } from "../lib/supabase-client.js";

const key = "trainsync:supabase-session";
const oldSession = { access_token:"old-access", refresh_token:"old-refresh", user:{id:"user-a",email:"a@example.invalid"} };
const newSession = {...oldSession,access_token:"new-access",refresh_token:"new-refresh"};
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
function setup(t, session=oldSession) {
  const values = new Map(session ? [[key,JSON.stringify(session)]] : []);
  const storage = { getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k) };
  const descriptors = ["localStorage","sessionStorage","fetch"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
  Object.defineProperty(globalThis,"localStorage",{configurable:true,writable:true,value:storage});
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,writable:true,value:storage});
  t.after(()=>{for(const [k,d] of descriptors){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
  return storage;
}

test("unreachable account service has an actionable error and keeps the existing session",async t=>{
  setup(t); globalThis.fetch=async()=>{throw new TypeError("Failed to fetch");};
  await assert.rejects(accountFetch("https://example.invalid"),{code:"ACCOUNT_SERVICE_UNREACHABLE"});
  await assert.rejects(refreshSession(),{code:"ACCOUNT_SERVICE_UNREACHABLE"});
  assert.equal(getSession().user.id,"user-a");
});

test("recovery uses canonical production origin as the redirect query, not preview or body",async t=>{
  setup(t,null); globalThis.fetch=async(url,options)=>{
    assert.equal(new URL(url).pathname,"/auth/v1/recover");
    assert.equal(new URL(url).searchParams.get("redirect_to"),"https://trainsyncai.vercel.app");
    assert.deepEqual(JSON.parse(options.body),{email:"a@example.invalid"}); return json({});
  };
  await requestPasswordReset(" a@example.invalid ","https://untrusted.example");
});

test("concurrent refreshes share one request",async t=>{
  setup(t);let calls=0;globalThis.fetch=async()=>{calls++;return json(newSession);};
  const results=await Promise.all([refreshSession(),refreshSession(),refreshSession()]);
  assert.equal(calls,1); assert.ok(results.every(s=>s.access_token==="new-access"));
});

test("invalid refresh clears stale session instead of repeating requests",async t=>{
  setup(t);globalThis.fetch=async()=>json({error_code:"refresh_token_not_found"},400);
  await assert.rejects(refreshSession(),{code:"SIGN_IN_REQUIRED"});
  assert.equal(getSession(),null);
});

test("unauthorized request never retries as another account",async t=>{
  const storage=setup(t);let calls=0;
  globalThis.fetch=async()=>{calls++;storage.setItem(key,JSON.stringify({...newSession,user:{id:"user-b"}}));return json({},401);};
  await assert.rejects(authorizedFetch("https://example.invalid/rest"),{code:"SIGN_IN_REQUIRED"});
  assert.equal(calls,1);assert.equal(getSession().user.id,"user-b");
});

test("profile save requires returned row for the current account",async t=>{
  setup(t);globalThis.fetch=async()=>json([]);
  await assert.rejects(saveProfile({timezone:"Europe/Riga",default_workout_minutes:50}),/Profile save was not confirmed/);
  globalThis.fetch=async()=>json([{user_id:"user-a"}]);
  assert.equal((await saveProfile({timezone:"Europe/Riga",default_workout_minutes:50})).user_id,"user-a");
});

test("sign-in rejects incomplete responses without replacing the session",async t=>{
  setup(t);globalThis.fetch=async()=>json({access_token:"incomplete"});
  await assert.rejects(signIn("a@example.invalid","test-only"),/Sign-in was not confirmed/);
  assert.equal(getSession().access_token,"old-access");
});

test("sign-out clears local session immediately even if backend is unavailable",async t=>{
  const storage=setup(t);storage.setItem("trainsync:lastWorkout","cached");
  globalThis.fetch=async()=>{assert.equal(getSession(),null);throw new TypeError("offline");};
  await signOut();assert.equal(storage.getItem("trainsync:lastWorkout"),null);
});
