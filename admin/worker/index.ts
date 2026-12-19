import {mediaStatus,migrateMedia} from "./migrate-media.ts";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { configured, createAuth, type Env } from "./auth.ts";
import { roleFor, members, manage } from "./members.ts";
import { drafts } from "./references.ts";
import { catalog, change, CmsError } from "./cms.ts";
import { parseFields } from "../shared.ts";
import { blocks, modify } from "./content.ts";
import { catalogStore, Conflict } from "./catalog.ts";
import { Invalid } from "../catalog.ts";
import { releases } from "./releases.ts";
import { siteImage, siteSnapshot } from "./site.ts";
import { listMedia, readMedia, saveMedia } from "./media.ts";
import { publicImage, publicPayload, sharedRevision, setSharing } from "./public.ts";

const app = new Hono<{ Bindings: Env; Variables: { editor: string; role:"admin"|"editor" } }>();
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
  const origin = new URL(c.req.url).origin;
  // Use a request-local auth configuration. Never trust a forwarded host.
  if (origin === c.env.PAGES_ORIGIN)
    c.env = { ...c.env, APP_ORIGIN: origin };
  if (
    new URL(c.req.url).origin !== c.env.APP_ORIGIN ||
    (c.req.method !== "GET" && c.req.header("Origin") !== c.env.APP_ORIGIN)
  )
    return c.json({ error: "origin" }, 403);
  await next();
});

app.get("/api/site/current", c => siteSnapshot(c.env));
app.use("/api/catalog/*", async (c, next) => {
  c.header("Access-Control-Allow-Origin", "*");
  await next();
});
app.get("/api/catalog/current", async c => {
  const payload = await publicPayload(c.env.DB);
  if (!payload) return c.json({error:"unpublished"},404);
  return c.body(payload,200,{"Content-Type":"application/json; charset=utf-8"});
});
app.get("/api/catalog/images/:id", async c => {
  const id = c.req.param("id");
  if (!await siteImage(c.env.DB,id) && !await publicImage(c.env.DB,id)) return c.notFound();
  return readMedia(c.env,id);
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
  const role=await roleFor(c.env,session.user);
  if (!role)
    return c.json({ error: "denied" }, 403);
  c.set("editor", session.user.email);
  c.set("role",role);
  await next();
});

app.get("/api/admin/users",async c=>c.get("role")==="admin" ? c.json(await members(c.env)) : c.json({error:"denied"},403));
app.post("/api/admin/users",bodyLimit({maxSize:2048}),async c=>c.get("role")==="admin" ? c.json(await manage(c.env,c.get("editor"),await c.req.json().catch(()=>null))) : c.json({error:"denied"},403));

const path = "/api/admin/references";
app.get("/api/admin/sharing", async c => c.json({revision:await sharedRevision(c.env.DB)}));
app.post("/api/admin/sharing", bodyLimit({maxSize:1024}), async c =>
  c.json(await setSharing(c.env.DB,await c.req.json().catch(()=>null),c.get("editor"))));
app.get("/api/admin/media-storage", async c=>c.json(await mediaStatus(c.env)));
app.post("/api/admin/media-storage",bodyLimit({maxSize:128}),async c=>{
  if(c.get("role")!=="admin")return c.json({error:"denied"},403);
  const body=await c.req.json().catch(()=>null);
  if(body?.action!=="copy" || !c.env.CATALOG_MEDIA) return c.json({error:"unavailable"},400);
  return c.json(await migrateMedia(c.env));
});
app.get("/api/admin/media/:id", async c => readMedia(c.env,c.req.param("id")));
app.post("/api/admin/media", bodyLimit({maxSize:1_500_000 + 8192}), async c => {
  const file = (await c.req.formData().catch(()=>null))?.get("file");
  if (!(file instanceof File)) return c.json({message:"Hiányzó képfájl."},400);
  return c.json(await saveMedia(c.env,file,c.get("editor")));
});
app.get("/api/admin/session", (c) =>
  c.json({
    email: c.get("editor"),
    role:c.get("role"),
    cms: true,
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
app.get("/api/admin/catalog", async (c) => {
  const [catalog,images] = await Promise.all([catalogStore(c.env.DB).list(),listMedia(c.env.DB)]);
  return c.json({...catalog,images});
});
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
  const data = await catalog(c.env.DB);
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
    return c.json(await saveMedia(c.env,file,c.get("editor")));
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
    c.env.DB,
    action,
    row,
  );
  const retained =
    local && !(await drafts(c.env.DB).discard(row.id, row.revision));
  return c.json({
    id: result.id,
    version: result.version,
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
