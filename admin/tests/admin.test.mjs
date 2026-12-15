import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getPlatformProxy } from "wrangler";
import { makeSignature } from "better-auth/crypto";
import { googleAllowed, allowed } from "../worker/access.ts";
import { parseFields, empty } from "../shared.ts";
import app from "../worker/index.ts";
import { drafts, overlay } from "../worker/references.ts";

test("legacy draft preserves 2D and matches the cloned image and brand without modifying storage", () => {
  const old = {
    ...empty,
    brand: "Steelvent",
    fenceType: "2D kerítés",
    image: "https://www.datocms-assets.com/146857/photo.png",
  };
  const current = {
    ...old,
    id: "a",
    revision: 0,
    published: true,
    brandId: "b",
    version: "c",
    fenceType: "3D kerítés",
    image: "https://www.datocms-assets.com/240505/photo.png",
  };
  const merged = overlay("a", 2, old, current);
  assert.equal(merged.brandId, "b");
  assert.equal(merged.image, current.image);
  assert.equal(merged.version, "c");
  assert.equal(merged.fenceType, "2D kerítés");
  assert.deepEqual(merged.legacyChanges, ["3D kerítés → 2D kerítés"]);
  assert.equal(merged.revision, 2);
  assert.match(old.image, /146857/);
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
  for (const migration of ["0000_auth", "0001_drafts", "0005_catalog_release"]) {
    const sql = readFileSync("migrations/" + migration + ".sql", "utf8");
    for (const stmt of sql
      .replaceAll("--> statement-breakpoint", "")
      .split(";")) {
      if (stmt.trim()) await DB.prepare(stmt).run();
    }
  }
  const origin = "http://127.0.0.1:8787";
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
  assert.deepEqual(await (await req(releases, signed)).json(), []);
  const current = await req(releases + "/current", signed);
  assert.match(current.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await current.json(), { revision: 0, catalog: null });
  const publish = { ...options, method: "POST", body: '{"action":"withdraw","revision":0}' };
  assert.equal((await req(releases, publish)).status, 400);
  assert.equal((await req(releases, { ...publish, headers: { cookie } })).status, 403);
  assert.equal((await req(releases, { ...publish, body: "x".repeat(1025) })).status, 413);
  assert.equal((await req(releases, publish, { ...env, ADMIN_EMAILS: "other@example.com" })).status, 403);
  assert.equal((await req(path, { headers: { cookie } })).status, 503);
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
