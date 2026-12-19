const canonical = "https://admin-dev.szegedkerites.hu";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== canonical) {
      if (url.hostname === "szegedkerites-admin-dev.pages.dev" &&
          ["GET", "HEAD"].includes(request.method) && !url.pathname.startsWith("/api/")) {
        return Response.redirect(canonical + url.pathname + url.search, 302);
      }
      return new Response("Not found", { status: 404 });
    }
    if (url.pathname.startsWith("/api/")) return env.BACKEND.fetch(request);
    return env.ASSETS.fetch(request);
  },
};
