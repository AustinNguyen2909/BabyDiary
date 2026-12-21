import { formatDate, relativeTime } from "./dates";
import { html, raw, type Safe } from "./html";
import { layout } from "./layout";

export const STATUSES = ["new", "triaged", "planned", "in_progress", "fixed", "wont_do", "duplicate"];
export const PRIORITIES = ["high", "normal", "low"];
const KINDS = ["problem", "feature"];
const LABEL = (s: string) => s.replace("_", " ").replace(/^./, (c) => c.toUpperCase());
const DIRECTIONS: Record<string, string> = { internal: "Internal", out: "Sent", in: "Received" };

export class BadRequest extends Error {}
const bad = (m: string) => new BadRequest(m);

const chip = (status: string) => html`<span class="chip chip-${status}">${LABEL(status)}</span>`;

const options = (values: (string | null)[], selected: string, any: string) => [
  html`<option value="">${any}</option>`,
  values.filter(Boolean).map((v) => html`<option value="${v}"${v === selected ? raw(" selected") : ""}>${v}</option>`),
];

const likeEscape = (s: string) => s.replace(/[\\%_]/g, "\\$&");

export async function inbox(url: URL, env: Env): Promise<Response> {
  const p = url.searchParams;
  const kind = p.get("kind") ?? "";
  const status = p.get("status") ?? "";
  const version = p.get("version") ?? "";
  const lang = p.get("lang") ?? "";
  const q = (p.get("q") ?? "").trim();
  const hasEmail = p.get("has_email") === "1";

  const where: string[] = [];
  const args: string[] = [];
  if (kind) (where.push("kind = ?"), args.push(kind));
  if (status === "all") {
    // no status filter
  } else if (STATUSES.includes(status)) (where.push("status = ?"), args.push(status));
  else where.push("status IN ('new', 'triaged')");
  if (version) (where.push("app_version = ?"), args.push(version));
  if (lang) (where.push("lang = ?"), args.push(lang));
  if (hasEmail) where.push("email IS NOT NULL");
  if (q) (where.push("(title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')"), args.push(`%${likeEscape(q)}%`, `%${likeEscape(q)}%`));

  // shortcut: fixed 200-row limit, no paging; add paging if the inbox ever outgrows it.
  const rows = (
    await env.DB.prepare(
      `SELECT code, kind, title, app_version, os, lang, status, created_at FROM report
       ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT 200`,
    )
      .bind(...args)
      .all<Record<string, string | null>>()
  ).results;
  const distinct = async (col: string) =>
    (await env.DB.prepare(`SELECT DISTINCT ${col} AS v FROM report WHERE ${col} IS NOT NULL ORDER BY v`).all<{ v: string }>()).results.map((r) => r.v);
  const [versions, langs] = [await distinct("app_version"), await distinct("lang")];

  const now = Date.now();
  const body = html`<h1>Inbox</h1>
<form class="row panel" method="get" action="/" aria-label="Filters">
  <label>Kind<select name="kind">${options(KINDS, kind, "All kinds")}</select></label>
  <label>Status<select name="status"><option value="">New and triaged</option><option value="all"${status === "all" ? raw(" selected") : ""}>All statuses</option>${STATUSES.map((s) => html`<option value="${s}"${s === status ? raw(" selected") : ""}>${LABEL(s)}</option>`)}</select></label>
  <label>Version<select name="version">${options(versions, version, "All versions")}</select></label>
  <label>Language<select name="lang">${options(langs, lang, "All languages")}</select></label>
  <label class="check"><input type="checkbox" name="has_email" value="1"${hasEmail ? raw(" checked") : ""}> Has email</label>
  <label>Search<input type="search" name="q" value="${q}"></label>
  <button type="submit">Filter</button>
</form>
${
  rows.length === 0
    ? html`<p>No reports match.</p>`
    : html`<table><thead><tr><th scope="col">Code</th><th scope="col">Kind</th><th scope="col">Title</th><th scope="col">Version</th><th scope="col">OS</th><th scope="col">Lang</th><th scope="col">Age</th></tr></thead><tbody>${rows.map(
        (r) => html`<tr><th scope="row"><a href="/r/${r.code}">${r.code}</a></th><td>${r.kind}</td><td>${r.title}</td><td>${r.app_version}</td><td>${r.os}</td><td>${r.lang}</td><td>${relativeTime(r.created_at!, now)}</td></tr>`,
      )}</tbody></table>`
}`;
  return page(layout("Inbox", body, "/"));
}

const maskEmail = (e: string) => {
  const [local, domain] = [e.slice(0, e.lastIndexOf("@")), e.slice(e.lastIndexOf("@"))];
  return `${[...local][0] ?? ""}•••${domain}`;
};

function deviceRows(json: string | null): Safe {
  let d: Record<string, unknown> = {};
  try {
    const v = json ? JSON.parse(json) : null;
    if (v && typeof v === "object" && !Array.isArray(v)) d = v;
  } catch {
    // Unparseable device info: show none.
  }
  const entries = Object.entries(d);
  return entries.length ? html`<dl>${entries.map(([k, v]) => html`<dt>${k}</dt><dd>${String(v)}</dd>`)}</dl>` : html`<p class="caption">No device info.</p>`;
}

export async function reportPage(code: string, env: Env): Promise<Response> {
  const r = await env.DB.prepare("SELECT * FROM report WHERE code = ?").bind(code).first<Record<string, string | null>>();
  if (!r) return notFound();
  const notes = (
    await env.DB.prepare("SELECT direction, text, created_at FROM report_note WHERE report_id = ? ORDER BY created_at, rowid")
      .bind(r.id)
      .all<Record<string, string>>()
  ).results;
  const tz = env.TIME_ZONE;
  const sel = (name: string, label: string, values: string[], cur: string | null, blank?: string) =>
    html`<label>${label}<select name="${name}">${blank === undefined ? "" : html`<option value="">${blank}</option>`}${values.map((v) => html`<option value="${v}"${v === cur ? raw(" selected") : ""}>${LABEL(v)}</option>`)}</select></label>`;

  const body = html`<h1>${r.title}</h1>
<p>${r.code} · ${r.kind} · ${chip(r.status!)}</p>
<div class="panel"><h2>Description</h2><pre class="text">${r.body}</pre>
${r.steps ? html`<h2>Steps</h2><pre class="text">${r.steps}</pre>` : ""}</div>
<div class="panel"><h2>Details</h2><dl><dt>App version</dt><dd>${r.app_version}</dd><dt>OS</dt><dd>${r.os}</dd><dt>Language</dt><dd>${r.lang}</dd><dt>Created</dt><dd>${formatDate(r.created_at!, tz)}</dd><dt>Updated</dt><dd>${formatDate(r.updated_at!, tz)}</dd></dl>
<h2>Device</h2>${deviceRows(r.device_json)}
${r.email ? html`<h2>Email</h2><details><summary>${maskEmail(r.email)} (show)</summary><p>${r.email}</p></details>` : ""}</div>
<form class="row panel" method="post" action="/r/${r.code}/status">
  ${sel("status", "Status", STATUSES, r.status)}${sel("priority", "Priority", PRIORITIES, r.priority, "None")}
  <label>Fixed in version<input name="fixed_in" maxlength="40" value="${r.fixed_in}"></label>
  <button type="submit">Save</button>
</form>
<h2>Notes</h2>
${notes.length ? html`<ul>${notes.map((n) => html`<li><span class="caption">${DIRECTIONS[n.direction]} · ${formatDate(n.created_at, tz)}</span><pre class="text">${n.text}</pre></li>`)}</ul>` : html`<p>No notes yet.</p>`}
<form class="panel" method="post" action="/r/${r.code}/notes">
  <label>Add note<textarea name="text" required maxlength="5000"></textarea></label><p><button type="submit">Add note</button></p>
</form>`;
  return page(layout(r.code!, body));
}

async function form(request: Request) {
  try {
    return await request.formData();
  } catch {
    throw bad("invalid form data");
  }
}

const field = (f: FormData, k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");

export async function updateStatus(code: string, request: Request, env: Env): Promise<Response> {
  const f = await form(request);
  const status = field(f, "status");
  const priority = field(f, "priority");
  const fixedIn = field(f, "fixed_in").trim();
  if (!STATUSES.includes(status)) throw bad("invalid status");
  if (priority !== "" && !PRIORITIES.includes(priority)) throw bad("invalid priority");
  if ([...fixedIn].length > 40) throw bad("fixed in version too long");
  const res = await env.DB.prepare("UPDATE report SET status = ?, priority = ?, fixed_in = ?, updated_at = ? WHERE code = ?")
    .bind(status, priority || null, status === "fixed" && fixedIn ? fixedIn : null, new Date().toISOString(), code)
    .run();
  return res.meta.changes ? back(code) : notFound();
}

export async function addNote(code: string, request: Request, env: Env): Promise<Response> {
  const text = field(await form(request), "text").trim();
  if (text.length < 1 || [...text].length > 5000) throw bad("note must be 1-5000 characters");
  const r = await env.DB.prepare("SELECT id FROM report WHERE code = ?").bind(code).first<{ id: string }>();
  if (!r) return notFound();
  await env.DB.prepare("INSERT INTO report_note (id, report_id, direction, text, created_at) VALUES (?, ?, 'internal', ?, ?)")
    .bind(crypto.randomUUID(), r.id, text, new Date().toISOString())
    .run();
  return back(code);
}

const back = (code: string) => new Response(null, { status: 303, headers: { Location: `/r/${code}` } });
const page = (h: Safe, status = 200) => new Response(h.value, { status, headers: { "content-type": "text/html; charset=utf-8" } });
export const notFound = () => page(layout("Not found", html`<h1>Not found</h1><p>Nothing here.</p>`), 404);
export const badRequest = (m: string) => page(layout("Bad request", html`<h1>Bad request</h1><p>${m}</p>`), 400);
