import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { configured, createAuth, type Env } from "./auth.ts";
import { allowed } from "./access.ts";
import { drafts } from "./references.ts";
import { catalog, change, upload, CmsError } from "./cms.ts";
import { parseFields } from "../shared.ts";
import { blocks, modify } from "./content.ts";
import { catalogStore, Conflict } from "./catalog.ts";
import { Invalid } from "../catalog.ts";
import { releases } from "./releases.ts";

const app = new Hono<{ Bindings: Env; Variables: { editor: string } }>();
app.onError((err, c) => {
  if (err instanceof HTTPException && err.status === 413)
    return c.json({ message: "Túl nagy adatmennyiség. Csökkentsd a feltöltés méretét." }, 413);
  return err instanceof Invalid || err instanceof Conflict
    ? c.json({ message: err.message }, err instanceof Conflict ? 409 : 400)
    : err instanceof CmsError
      ? c.json({ message: err.message }, err.status)
      : c.json({ error: "unavailable" }, 503);
});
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
app.get("/api/admin/session", (c) =>
  c.json({
    email: c.get("editor"),
    cms: Boolean(c.env.DATO_READ_TOKEN && c.env.DATO_WRITE_TOKEN),
  }),
);
app.get("/api/admin/releases", async (c) =>
  c.json(await releases(c.env.DB).history()),
);
app.get("/api/admin/releases/current", async (c) =>
  c.json(await releases(c.env.DB).current()),
);
app.post("/api/admin/releases", bodyLimit({ maxSize: 1024 }), async (c) =>
  c.json(await releases(c.env.DB).change(
    await c.req.json().catch(() => null), c.get("editor"),
  )),
);
app.get("/api/admin/catalog", async (c) =>
  c.json(await catalogStore(c.env.DB).list()),
);
app.get("/api/admin/catalog/history/:id", async (c) =>
  c.json(await catalogStore(c.env.DB).history(c.req.param("id"))),
);
app.post(
  "/api/admin/catalog/:operation",
  bodyLimit({ maxSize: 512 * 1024 }),
  async (c) => {
    const store = catalogStore(c.env.DB);
    const value = await c.req.json().catch(() => null);
    switch (c.req.param("operation")) {
      case "category":
        await store.category(value);
        break;
      case "remove":
        await store.removeCategory(value);
        break;
      case "category-order":
        await store.reorderCategories(value);
        break;
      case "move":
        await store.move(value, c.get("editor"));
        break;
      case "products":
        await store.save(value, c.get("editor"));
        break;
      default:
        return c.notFound();
    }
    return c.json({ ok: true });
  },
);
app.use("/api/admin/*", async (c, next) => {
  // Reference PUT/DELETE only touch the D1 draft store.
  if (c.req.method === "PUT" || c.req.method === "DELETE") return next();
  if (!c.env.DATO_READ_TOKEN || !c.env.DATO_WRITE_TOKEN)
    return c.json(
      { message: "A tesztprojekt CMS-kapcsolata még nincs beállítva." },
      503,
    );
  await next();
});
app.get("/api/admin/content", async (c) => c.json(await blocks(c.env)));
app.post(
  "/api/admin/content/:id/:action",
  bodyLimit({ maxSize: 128 * 1024 }),
  async (c) =>
    c.json(
      await modify(
        c.env,
        c.req.param("id"),
        c.req.param("action"),
        await c.req.json().catch(() => null),
        c.get("editor"),
      ),
    ),
);
app.get(path, async (c) => {
  const data = await catalog(c.env.DATO_WRITE_TOKEN, c.env.DATO_READ_TOKEN);
  return c.json({
    ...data,
    email: c.get("editor"),
    rows: await drafts(c.env.DB).list({ list: async () => data.rows }),
  });
});
app.post(
  "/api/admin/images",
  bodyLimit({ maxSize: 8 * 1024 * 1024 + 8192 }),
  async (c) => {
    const file = (await c.req.formData()).get("file");
    if (!(file instanceof File)) return c.json({ error: "file" }, 400);
    return c.json(await upload(c.env.DATO_WRITE_TOKEN, file));
  },
);
app.use(path + "/*", bodyLimit({ maxSize: 16384 }));
app.post(path + "/:id/:action", async (c) => {
  const row = await c.req.json().catch(() => null);
  const action = c.req.param("action") ?? "";
  if (
    !row ||
    row.id !== c.req.param("id") ||
    !Number.isSafeInteger(row.revision) ||
    row.revision < 0 ||
    !["save", "publish", "unpublish", "delete"].includes(action)
  )
    return c.json({ error: "invalid" }, 400);
  const local = await c.env.DB.prepare(
    "SELECT revision FROM reference_draft WHERE id=?",
  )
    .bind(row.id)
    .first<{ revision: number }>();
  if ((local?.revision ?? 0) !== row.revision || (local && action !== "save"))
    return c.json({ error: "conflict" }, 409);
  const result = await change(
    c.env.DATO_WRITE_TOKEN,
    c.env.DATO_READ_TOKEN,
    action,
    row,
  );
  const retained =
    local && !(await drafts(c.env.DB).discard(row.id, row.revision));
  return c.json({
    id: result.id,
    version: result.meta.current_version,
    retained: !!retained,
  });
});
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
    const body = await c.req.json().catch(() => null);
    const data = parseFields(body);
    if (!data) return c.json({ error: "invalid" }, 400);
    saved = await repo.save(
      id,
      { ...data, brandId: body.brandId, version: body.version },
      revision,
      c.get("editor"),
    );
  }
  return saved ? c.json({ ok: true }) : c.json({ error: "conflict" }, 409);
});
export default app;
