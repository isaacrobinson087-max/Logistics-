import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {onRequestPost} from "../functions/api/bookings.js";
import {onRequestGet} from "../functions/api/track/[ref].js";
import {enforcePracticeQuota,readPracticeJson} from "../functions/api/_practice-auth.js";
const key="synthetic-test-only-key-not-a-real-secret";
const base="https://kinetic-logistics.pages.dev/api/";
const payload={pickup:"Demo Zone A",dropoff:"Demo Zone B",parcel:"Sample parcel"};
function setup(t,withQuota=true){
 const sqlite=new DatabaseSync(":memory:");
 // Keep the SQL window deterministic, even if CI runs across a minute boundary.
 sqlite.function("unixepoch",()=>1800000000);
 t.after(()=>sqlite.close());
 sqlite.exec(readFileSync(new URL("../migrations/0001_practice.sql",import.meta.url),"utf8"));
 if(withQuota)sqlite.exec(readFileSync(new URL("../migrations/0002_practice_rate_limits.sql",import.meta.url),"utf8"));
 const DB={
   prepare(sql){return {bind(...args){return {
     async first(){return sqlite.prepare(sql).get(...args)??null},
     async all(){return {results:sqlite.prepare(sql).all(...args)}},
     exec(){return sqlite.prepare(sql).run(...args)}
   }}}},
   async batch(rows){sqlite.exec("BEGIN");try{for(const row of rows)row.exec();sqlite.exec("COMMIT")}catch(e){sqlite.exec("ROLLBACK");throw e}}
 };
 return {sqlite,env:{DB,DEMO_API_ENABLED:"true",DEMO_API_KEY:key}};
}
const booking=(env,body=JSON.stringify(payload),headers={})=>onRequestPost({env,request:new Request(base+"bookings",{method:"POST",headers:{"content-type":"application/json","X-Kinetic-Practice-Key":key,...headers},body})});
const tracking=(env,ref,token=key)=>onRequestGet({env,params:{ref},request:new Request(base+"track/"+ref,{headers:{"X-Kinetic-Practice-Key":token}})});
test("real SQLite schema: create fictional booking and retrieve tracking event",async t=>{
 const {env,sqlite}=setup(t);
 const res=await booking(env);assert.equal(res.status,201);
 const created=await res.json();
 const read=await tracking(env,created.ref);assert.equal(read.status,200);
 const data=await read.json();assert.equal(data.booking.ref,created.ref);assert.equal(data.booking.pickup_label,payload.pickup);assert.equal(data.events.length,1);assert.equal(data.events[0].status,"Request received");
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM bookings").get().n,1);
 assert.equal((await tracking(env,created.ref,"wrong")).status,401);
 assert.equal((await tracking(env,"KNT-0000000000000000")).status,404);
});
test("quota limits concurrent submissions, persists in DB and resets after window",async t=>{
 const {env,sqlite}=setup(t);
 const results=await Promise.all(Array.from({length:8},()=>booking(env)));
 assert.equal(results.filter(x=>x.status===201).length,5);
 assert.equal(results.filter(x=>x.status===429).length,3);
 assert.equal(results.find(x=>x.status===429).headers.get("Retry-After"),"60");
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM bookings").get().n,5);
 sqlite.exec("UPDATE practice_rate_limits SET window_start=window_start-1 WHERE scope='bookings'");
 assert.equal((await booking(env)).status,201);
});
test("tracking has separate persistent quota",async t=>{
 const {env}=setup(t);
 for(let i=0;i<30;i++)assert.equal(await enforcePracticeQuota(env,"tracking"),null);
 assert.equal((await tracking(env,"KNT-0000000000000000")).status,429);
 assert.equal((await booking(env)).status,201);
});
test("missing quota migration fails closed without booking writes",async t=>{
 const {env,sqlite}=setup(t,false);
 assert.equal((await booking(env)).status,503);
 assert.equal((await tracking(env,"KNT-0000000000000000")).status,503);
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM bookings").get().n,0);
});
test("unauthorized requests never consume database quota",async t=>{
 const {env,sqlite}=setup(t);
 assert.equal((await booking(env,JSON.stringify(payload),{"X-Kinetic-Practice-Key":"wrong"})).status,401);
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM practice_rate_limits").get().n,0);
});
test("strict content type and invalid UTF8, chunked oversized bodies",async t=>{
 const {env}=setup(t);
 assert.equal((await booking(env,"{}",{"content-type":"application/jsonx"})).status,415);
 assert.equal((await booking(env,"{}",{"content-encoding":"gzip"})).status,415);
 assert.equal((await booking(env,"{}",{"content-length":"9999"})).status,413);
 const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(1024));c.enqueue(new Uint8Array(1025));c.close()}});
 const request=new Request(base+"bookings",{method:"POST",headers:{"content-type":"application/json"},body:stream,duplex:"half"});
 assert.equal((await readPracticeJson(request)).error.status,413);
 const invalid=new Request(base+"bookings",{method:"POST",headers:{"content-type":"application/json"},body:new Uint8Array([0xff])});
 assert.equal((await readPracticeJson(invalid)).error.status,400);
});
test("batch rollback prevents orphan bookings when event insertion fails",async t=>{
 const {env,sqlite}=setup(t);
 sqlite.exec("CREATE TRIGGER reject_event BEFORE INSERT ON tracking_events BEGIN SELECT RAISE(ABORT,'test failure'); END;");
 assert.equal((await booking(env)).status,503);
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM bookings").get().n,0);
});
