import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getPlatformProxy } from "wrangler";
import { makeSignature } from "better-auth/crypto";
import { googleAllowed, allowed } from "../worker/access.ts";
import { parseFields, empty } from "../shared.ts";
import app from "../worker/index.ts";
import { drafts, overlay } from "../worker/references.ts";

test("legacy draft preserves 2D and matches the stored image and brand without modifying storage", () => {
  const old = {
    ...empty,
    brand: "Steelvent",
    fenceType: "2D kerítés",
    image: "/api/catalog/images/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  };
  const current = {
    ...old,
    id: "a",
    revision: 0,
    published: true,
    brandId: "b",
    version: "c",
    fenceType: "3D kerítés",
    image: "/api/catalog/images/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  };
  const merged = overlay("a", 2, old, current);
  assert.equal(merged.brandId, "b");
  assert.equal(merged.image, current.image);
  assert.equal(merged.version, "c");
  assert.equal(merged.fenceType, "2D kerítés");
  assert.deepEqual(merged.legacyChanges, ["3D kerítés → 2D kerítés"]);
  assert.equal(merged.revision, 2);
  assert.equal(old.image,"/api/catalog/images/"+"a".repeat(64));
  assert.equal(
    overlay("a", 2, { ...old, version: "stale" }, current).version,
    "stale",
  );
});

const email = "owner@example.com";
test("only verified Google addresses on the exact allowlist are admitted", () => {
  const profile = { email, email_verified: true };
  assert.ok(
    googleAllowed("another@example.com, OWNER@example.com", "google", profile),
  );
  assert.ok(!googleAllowed(email, "github", profile));
  assert.ok(!googleAllowed(email, "google", { email, email_verified: false }));
  assert.ok(
    !googleAllowed(email, "google", {
      email: "other@example.com",
      email_verified: true,
    }),
  );
  assert.ok(!allowed("", { email, emailVerified: true }));
});
test("draft validation", () => {
  const row = { ...empty, title: "  Kapu  " };
  assert.equal(parseFields(row).title, "Kapu");
  assert.equal(parseFields({ ...row, date: "2025-02-29" }), null);
  assert.equal(
    parseFields({ ...row, image: "https://other.invalid/image" }),
    null,
  );
  assert.equal(parseFields(empty), null);
});
test("local D1, OAuth redirect, session checks and draft lifecycle", async (t) => {
  const proxy = await getPlatformProxy({ persist: false });
  t.after(() => proxy.dispose());
  const DB = proxy.env.DB;
  for (const migration of ["0000_auth", "0001_drafts", "0005_catalog_release","0006_catalog_media","0007_site_snapshot","0008_site","0009_site_position"]) {
    const sql = readFileSync("migrations/" + migration + ".sql", "utf8");
    for (const stmt of sql
      .replaceAll("--> statement-breakpoint", "")
      .split(";")) {
      if (stmt.trim()) await DB.prepare(stmt).run();
    }
  }
  const [tables,trigger]=readFileSync("migrations/0010_members.sql","utf8").split("CREATE TRIGGER");
  for(const sql of tables.split(";")) if(sql.trim()) await DB.prepare(sql).run();
  await DB.prepare("CREATE TRIGGER"+trigger).run();
  const origin= "http://127.0.0.1:8787";
  const env = {
    DB,
    APP_ORIGIN: origin,
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "test",
    ADMIN_EMAILS: email,
    BETTER_AUTH_SECRET: crypto.randomUUID(),
  };
  const path = "/api/admin/references";
  const req = (url, options = {}, bindings = env) =>
    app.request(origin + url, options, bindings);
  assert.equal((await req(path, {}, {})).status, 503);
  assert.equal((await req(path)).status, 401);
  assert.equal(
    (await req(path + "/test", { method: "DELETE", headers: { origin } }))
      .status,
    401,
  );
  const login = await req("/api/auth/sign-in/social", {
    method: "POST",
    headers: {
      origin,
      "Content-Type": "application/json",
      "cf-connecting-ip": "192.0.2.1",
    },
    body: JSON.stringify({ provider: "google", callbackURL: origin + "/" }),
  });
  assert.equal(login.status, 200);
  const redirect = new URL((await login.json()).url);
  const pagesOrigin = "https://admin-dev.szegedkerites.hu";
  const pagesEnv = { ...env, PAGES_ORIGIN: pagesOrigin };
  const google = (o) => app.request(pagesOrigin + "/api/auth/sign-in/social", {
    method: "POST",
    headers: { origin: o, "Content-Type": "application/json", "cf-connecting-ip": "192.0.2.2" },
    body: JSON.stringify({ provider: "google", callbackURL: pagesOrigin + "/" }),
  }, pagesEnv);
  assert.equal((await google(origin)).status,403);
  const loginPages = await google(pagesOrigin);
  assert.equal(loginPages.status,200);
  assert.equal(new URL((await loginPages.json()).url).searchParams.get("redirect_uri"),
    pagesOrigin + "/api/auth/callback/google");
  assert.equal(pagesEnv.APP_ORIGIN,origin);
  assert.equal(redirect.origin, "https://accounts.google.com");
  assert.equal(
    redirect.searchParams.get("redirect_uri"),
    origin + "/api/auth/callback/google",
  );
  await DB.prepare(
    "INSERT INTO user(id,name,email,email_verified) VALUES('u','Admin',?,1)",
  )
    .bind(email)
    .run();
  const token = crypto.randomUUID();
  await DB.prepare(
    "INSERT INTO session(id,token,user_id,expires_at,updated_at) VALUES('s',?,'u',?,?)",
  )
    .bind(token, Date.now() + 60000, Date.now())
    .run();
  const cookie =
    "better-auth.session_token=" +
    encodeURIComponent(
      token + "." + (await makeSignature(token, env.BETTER_AUTH_SECRET)),
    );
  const options = {
    method: "PUT",
    headers: {
      origin,
      cookie,
      "If-Match": "0",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...empty, title: "Próba" }),
  };
  const url = path + "/example";
  const releases = "/api/admin/releases";
  assert.equal((await req(releases)).status, 401);
  assert.equal((await req(releases + "/current")).status, 401);
  const signed = { headers: { cookie } };
  const users="/api/admin/users";
  const postUser=(data,auth=cookie)=>req(users,{method:"POST",headers:{origin,cookie:auth,"Content-Type":"application/json"},body:JSON.stringify(data)});
  assert.equal((await req(users)).status,401);
  const owner=(await (await req(users,signed)).json())[0];
  assert.equal(owner.email,email);assert.ok(owner.lastLogin);
  assert.equal((await postUser({email,action:"revoke",version:"x"})).status,400);
  const member={email:"Editor@Example.com",role:"editor",action:"add"};
  const added=await postUser(member);assert.equal(added.status,200);
  const entry=(await added.json())[1];assert.equal(entry.lastLogin,null);
  assert.equal((await postUser(member)).status,409);
  await DB.prepare("INSERT INTO user(id,name,email,email_verified) VALUES(?,?,?,1)").bind("u2","Editor",entry.email).run();
  const t2=crypto.randomUUID();
  await DB.prepare("INSERT INTO session(id,token,user_id,expires_at,updated_at) VALUES(?,?,?,?,?)").bind("s2",t2,"u2",Date.now()+60000,Date.now()).run();
  const c2="better-auth.session_token="+encodeURIComponent(t2+"."+await makeSignature(t2,env.BETTER_AUTH_SECRET));
  const asMember=url=>req(url,{headers:{cookie:c2}});
  assert.equal((await asMember(path)).status,200);
  assert.equal((await asMember(users)).status,403);
  assert.equal((await postUser({...entry,role:"admin",action:"change"},c2)).status,403);
  const promoted=await postUser({...entry,role:"admin",action:"change"});
  const admin=(await promoted.json())[1];assert.ok(admin.lastLogin);
  assert.equal((await asMember(users)).status,200);
  assert.equal((await postUser({...entry,action:"revoke"})).status,409);
  assert.equal((await postUser({...admin,action:"revoke"})).status,200);
  assert.equal((await asMember(path)).status,401);
  assert.equal((await postUser(member)).status,200);
  assert.equal((await asMember(path)).status,401);
  assert.deepEqual(await (await req(releases, signed)).json(), []);
  const form=new FormData();
  form.append("file",new File([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64")],"sample.png"));
  const upload=await req("/api/admin/media",{method:"POST",headers:{origin,cookie},body:form});
  assert.equal(upload.status,200);
  const image=(await upload.json()).url;
  assert.equal((await req(image)).status,404);
  const id=crypto.randomUUID();
  const send=async (action,data)=>{
    const response=await req(path+"/"+id+"/"+action,{method:"POST",headers:options.headers,body:JSON.stringify(data)});
    assert.equal(response.status,200);
    return (await (await req(path,signed)).json()).rows.find(r=>r.id===id);
  };
  const site=async()=> (await (await req("/api/site/current")).json()).references;
  let row=await send("save",{...empty,id,image,title:"Minta",revision:0});
  assert.equal((await site()).length,0);
  row=await send("publish",row);
  assert.equal((await site())[0].name,"Minta");
  assert.equal((await req(image)).status,200);
  row=await send("unpublish",row);
  assert.equal((await site()).length,0);
  assert.equal((await req(image)).status,404);
  await send("delete",row);
  const current = await req(releases + "/current", signed);
  assert.match(current.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await current.json(), { revision: 0, catalog: null });
  const publish = { ...options, method: "POST", body: '{"action":"withdraw","revision":0}' };
  assert.equal((await req(releases, publish)).status, 400);
  assert.equal((await req(releases, { ...publish, headers: { cookie } })).status, 403);
  assert.equal((await req(releases, { ...publish, body: "x".repeat(1025) })).status, 413);
  assert.equal((await req(releases, publish, { ...env, ADMIN_EMAILS: "other@example.com" })).status, 403);
  assert.equal((await req(path, { headers: { cookie } })).status, 200);
  assert.equal((await req("/api/admin/session", { headers: { cookie } })).status, 200);
  assert.equal(
    (await req(url, options, { ...env, ADMIN_EMAILS: "other@example.com" }))
      .status,
    403,
  );
  assert.equal(
    (
      await req(url, {
        ...options,
        headers: { ...options.headers, origin: "https://other.invalid" },
      })
    ).status,
    403,
  );
  assert.equal((await req(url, options)).status, 200);
  assert.equal((await req(url, options)).status, 409);
  const source = {
    list: async () => [
      { id: "example", title: "Original", revision: 0, published: true },
    ],
  };
  const list = () => drafts(DB).list(source);
  assert.equal((await list())[0].title, "Próba");
  options.headers["If-Match"] = "1";
  assert.equal((await req(url, options)).status, 200);
  assert.equal((await req(url, { ...options, method: "DELETE" })).status, 409);
  options.headers["If-Match"] = "2";
  assert.equal((await req(url, { ...options, method: "DELETE" })).status, 200);
  assert.equal((await list())[0].title, "Original");
});
