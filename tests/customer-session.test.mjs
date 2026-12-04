import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createCustomerSession,resolveCustomerSession,revokeCustomerSession,purgeExpiredSessions,readSessionCookie,clearSessionCookie,SESSION_TTL} from "../functions/api/_customer-session.js";
function setup(t){
 const sqlite=new DatabaseSync(":memory:");t.after(()=>sqlite.close());
 sqlite.exec(readFileSync(new URL("../migrations/0001_practice.sql",import.meta.url),"utf8"));
 sqlite.exec(readFileSync(new URL("../migrations/0003_customer_accounts.sql",import.meta.url),"utf8"));
 sqlite.exec("INSERT INTO customer_accounts(id,identity_provider,identity_subject,email,created_at) VALUES ('a','test','subject-a','a@example.invalid',1),('b','test','subject-b','b@example.invalid',1)");
 const db={prepare(sql){return {bind(...args){return {async first(){return sqlite.prepare(sql).get(...args)??null},async run(){return sqlite.prepare(sql).run(...args)}}}}}};
 return {sqlite,db};
}
test("customer sessions are unique, hashed at rest, and account scoped",async t=>{
 const {sqlite,db}=setup(t);
 const a=await createCustomerSession(db,"a",100),b=await createCustomerSession(db,"b",100);
 assert.notEqual(a.token,b.token);assert.equal(a.token.length,64);
 assert.equal((await resolveCustomerSession(db,a.token,101)).id,"a");
 assert.equal((await resolveCustomerSession(db,b.token,101)).id,"b");
 assert.equal(sqlite.prepare("SELECT count(*) n FROM customer_sessions WHERE token_hash=?").get(a.token).n,0);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM customer_sessions").get().n,2);
 assert.equal(await resolveCustomerSession(db,"0".repeat(64),101),null);
});
test("expiry, logout, disabled accounts and nonexistent accounts fail closed",async t=>{
 const {sqlite,db}=setup(t);
 const a=await createCustomerSession(db,"a",100);
 assert.equal(await resolveCustomerSession(db,a.token,100+SESSION_TTL),null);
 const b=await createCustomerSession(db,"b",100);
 await revokeCustomerSession(db,b.token);assert.equal(await resolveCustomerSession(db,b.token,101),null);
 sqlite.exec("UPDATE customer_accounts SET state='disabled' WHERE id='a'");
 assert.equal(await resolveCustomerSession(db,a.token,101),null);
 await assert.rejects(createCustomerSession(db,"a",100));
 await assert.rejects(createCustomerSession(db,"missing",100));
 await purgeExpiredSessions(db,100+SESSION_TTL);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM customer_sessions").get().n,0);
});
test("session cookies are host-only, secure, HttpOnly, and reject ambiguous values",async t=>{
 const {db}=setup(t);const s=await createCustomerSession(db,"a",100);
 for(const flag of ["__Host-kinetic_session=","Path=/","Secure","HttpOnly","SameSite=Lax","Max-Age=28800"])assert.ok(s.cookie.includes(flag));
 assert.ok(!s.cookie.includes("Domain="));
 const req=cookie=>new Request("https://kinetic-logistics.pages.dev",{headers:{Cookie:cookie}});
 const pair=s.cookie.split(";")[0];assert.equal(readSessionCookie(req(pair)),s.token);
 assert.equal(readSessionCookie(req(pair+"; "+pair)),null);
 assert.equal(readSessionCookie(req("__Host-kinetic_session=bad")),null);
 assert.ok(clearSessionCookie().includes("Max-Age=0"));
});
test("migration preserves existing fictional bookings and is repeatable",t=>{
 const {sqlite}=setup(t);
 sqlite.exec("INSERT INTO bookings VALUES ('KNT-0000000000000001','A','B','Demo','Request received','now','now')");
 sqlite.exec(readFileSync(new URL("../migrations/0003_customer_accounts.sql",import.meta.url),"utf8"));
 assert.equal(sqlite.prepare("SELECT count(*) n FROM bookings").get().n,1);
 assert.throws(()=>sqlite.exec("INSERT INTO customer_accounts(id,identity_provider,identity_subject,email,created_at) VALUES ('c','test','subject-a','c@example.invalid',1)"));
});
