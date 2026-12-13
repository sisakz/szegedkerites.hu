import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { configured, createAuth, type Env } from "./auth.ts";
import { allowed } from "./access.ts";
import { datoSource, drafts } from "./references.ts";
import { parseFields } from "../shared.ts";

const app = new Hono<{ Bindings: Env; Variables: { editor: string } }>();
app.onError((_, c) => c.json({ error: "unavailable" }, 503));
app.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  if (!configured(c.env)) return c.json({ error: "configuration" }, 503);
  if (
    new URL(c.req.url).origin !== c.env.APP_ORIGIN ||
    (c.req.method !== "GET" && c.req.header("Origin") !== c.env.APP_ORIGIN)
  )
    return c.json({ error: "origin" }, 403);
  await next();
});

app.on(["GET", "POST"], "/api/auth/*", (c) => {
  const endpoint = c.req.method + " " + c.req.path;
  if (
    ![
      "POST /api/auth/sign-in/social",
      "GET /api/auth/callback/google",
      "POST /api/auth/sign-out",
    ].includes(endpoint)
  )
    return c.notFound();
  return createAuth(c.env).handler(c.req.raw);
});

app.use("/api/admin/*", async (c, next) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  });
  if (!session) return c.json({ error: "login" }, 401);
  if (!allowed(c.env.ADMIN_EMAILS, session.user))
    return c.json({ error: "denied" }, 403);
  c.set("editor", session.user.email);
  await next();
});

const path = "/api/admin/references";
app.get(path, async (c) =>
  c.json({
    email: c.get("editor"),
    rows: await drafts(c.env.DB).list(datoSource(c.env.DATO_READ_TOKEN)),
  }),
);
app.use(path + "/*", bodyLimit({ maxSize: 16384 }));
app.on(["PUT", "DELETE"], path + "/:id", async (c) => {
  const id = c.req.param("id") ?? "";
  const revision = Number(c.req.header("If-Match"));
  if (
    !/^[\w-]{1,80}$/.test(id) ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  )
    return c.json({ error: "invalid" }, 400);
  const repo = drafts(c.env.DB);
  let saved: boolean;
  if (c.req.method === "DELETE") saved = await repo.discard(id, revision);
  else {
    const data = parseFields(await c.req.json().catch(() => null));
    if (!data) return c.json({ error: "invalid" }, 400);
    saved = await repo.save(id, data, revision, c.get("editor"));
  }
  return saved ? c.json({ ok: true }) : c.json({ error: "conflict" }, 409);
});
export default app;
