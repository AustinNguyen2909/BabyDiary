import { configPage, configPreview, configSave, healthPage } from "./config";
import { previewReply, sendReply } from "./email";
import { bugs, features } from "./lists";
import { addNote, deleteReport, markDuplicate, BadRequest, badRequest, inbox, notFound, reportPage, screenshot, updateStatus } from "./reports";

const HOSTS = ["127.0.0.1:8788", "localhost:8788"];
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'";

const forbidden = () => new Response("Forbidden", { status: 403 });

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/r\/([A-Za-z0-9-]+)(?:\/(status|notes|duplicate|delete|screenshot|reply\/preview|reply\/send))?$/);
  if (request.method === "GET" || request.method === "HEAD") {
    if (url.pathname === "/") return inbox(url, env);
    if (url.pathname === "/bugs") return bugs(url, env);
    if (url.pathname === "/health") return healthPage(env);
    if (url.pathname === "/config") return configPage(url, env);
    if (url.pathname === "/features") return features(env);
    if (m?.[2] === "screenshot") return screenshot(m[1], env);
    if (m && !m[2]) return reportPage(m[1], env);
  } else if (request.method === "POST" && url.pathname === "/config/preview") {
    return configPreview(request, env);
  } else if (request.method === "POST" && url.pathname === "/config/save") {
    return configSave(request, env);
  } else if (request.method === "POST" && m?.[2]) {
    const act = { status: updateStatus, notes: addNote, duplicate: markDuplicate, delete: deleteReport, "reply/preview": previewReply, "reply/send": sendReply }[m[2]];
    if (!act) return notFound();
    return (await act(m[1], request, env)) ?? notFound();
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
    // Not "no-referrer": browsers then send "Origin: null" on our own form posts and the guard above refuses them.
    res.headers.set("Referrer-Policy", "same-origin");
    return res;
  },
} satisfies ExportedHandler<Env>;
