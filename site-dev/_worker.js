const backend = "https://szegedkerites-admin-dev.szegedkerites.workers.dev";
const allowed = /^\/api\/(site\/current|catalog\/(current|images\/[0-9a-f]{64}))$/;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405});
    if (pathname.startsWith("/api/")) {
      if (!allowed.test(pathname)) return new Response(null,{status:404});
      // Do not pass incoming cookies, credentials, query strings or host headers.
      return env.BACKEND.fetch(new Request(backend + pathname,{method:request.method}));
    }
    return env.ASSETS.fetch(request);
  },
};
