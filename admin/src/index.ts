import { addNote, BadRequest, badRequest, inbox, notFound, reportPage, updateStatus } from "./reports";

const HOSTS = ["127.0.0.1:8788", "localhost:8788"];
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'";

const forbidden = () => new Response("Forbidden", { status: 403 });

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/r\/([A-Za-z0-9-]+)(?:\/(status|notes))?$/);
  if (request.method === "GET" || request.method === "HEAD") {
    if (url.pathname === "/") return inbox(url, env);
    if (m && !m[2]) return reportPage(m[1], env);
  } else if (request.method === "POST" && m?.[2]) {
    return m[2] === "status" ? updateStatus(m[1], request, env) : addNote(m[1], request, env);
  }
  return notFound();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // This Worker writes production data from the owner's computer: block DNS rebinding and cross-site posts.
    if (!HOSTS.includes(url.host)) return forbidden();
    const safe = request.method === "GET" || request.method === "HEAD";
    if (!safe && request.headers.get("origin") !== url.origin) return forbidden();

    let res: Response;
    try {
      res = await route(request, env);
    } catch (e) {
      if (e instanceof BadRequest) res = badRequest(e.message);
      else {
        console.error("internal error:", e instanceof Error ? e.name : "unknown");
        res = new Response("Internal error", { status: 500 });
      }
    }
    res = new Response(res.body, res);
    res.headers.set("Content-Security-Policy", CSP);
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  },
} satisfies ExportedHandler<Env>;
