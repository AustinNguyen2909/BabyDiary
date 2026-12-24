import { relativeTime } from "./dates";
import { html, raw } from "./html";
import { layout } from "./layout";
import { chip, LABEL, page, STATUSES } from "./reports";

type Row = Record<string, string | number | null>;

// "asked" = this report plus the reports marked duplicate of it. shortcut: 500-row limit, no paging.
const SELECT = `SELECT r.code, r.title, r.priority, r.app_version, r.fixed_in, r.status, r.created_at,
  1 + (SELECT COUNT(*) FROM report d WHERE d.duplicate_of = r.id) AS asked
  FROM report r WHERE r.kind = ? AND r.duplicate_of IS NULL AND r.status != 'duplicate'`;
const PRIORITY_ORDER = "CASE r.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 WHEN 'low' THEN 2 ELSE 3 END";

// Open statuses first, so closed bugs never push new ones past the row limit.
const OPEN_FIRST = "CASE WHEN r.status IN ('fixed', 'wont_do') THEN 1 ELSE 0 END";

const rows = async (env: Env, kind: string, order: string) =>
  (await env.DB.prepare(`${SELECT} ORDER BY ${OPEN_FIRST}, ${order}, r.created_at DESC LIMIT 500`).bind(kind).all<Row>()).results;

const codeCell = (r: Row) => html`<th scope="row"><a href="/r/${r.code}">${r.code}</a></th>`;

export async function bugs(url: URL, env: Env): Promise<Response> {
  const sort = url.searchParams.get("sort") === "count" ? "count" : "priority";
  const list = await rows(env, "problem", sort === "count" ? "asked DESC" : PRIORITY_ORDER);
  const now = Date.now();
  const link = (s: string, label: string) => html`<a href="/bugs?sort=${s}"${s === sort ? raw(' aria-current="true"') : ""}>${label}</a>`;
  const sections = STATUSES.filter((s) => s !== "duplicate").map((s) => {
    const rs = list.filter((r) => r.status === s);
    if (!rs.length) return "";
    const fixed = s === "fixed";
    return html`<h2>${LABEL(s)} (${rs.length})</h2><table><thead><tr><th scope="col">Code</th><th scope="col">Title</th><th scope="col">Priority</th><th scope="col">Asked</th><th scope="col">Version</th>${fixed ? html`<th scope="col">Fixed in</th>` : ""}<th scope="col">Age</th></tr></thead><tbody>${rs.map(
      (r) => html`<tr>${codeCell(r)}<td>${r.title}</td><td>${r.priority}</td><td>${r.asked}</td><td>${r.app_version}</td>${fixed ? html`<td>${r.fixed_in}</td>` : ""}<td>${relativeTime(r.created_at as string, now)}</td></tr>`,
    )}</tbody></table>`;
  });
  const body = html`<h1>Bugs</h1><p class="caption">Sort by: ${link("priority", "Priority")} · ${link("count", "Times asked")}</p>${list.length ? sections : html`<p>No bugs.</p>`}`;
  return page(layout("Bugs", body, "/bugs"));
}

export async function features(env: Env): Promise<Response> {
  const list = await rows(env, "feature", "asked DESC");
  const now = Date.now();
  const body = html`<h1>Feature requests</h1>${
    list.length
      ? html`<table><thead><tr><th scope="col">Code</th><th scope="col">Title</th><th scope="col">Asked</th><th scope="col">Status</th><th scope="col">Age</th></tr></thead><tbody>${list.map(
          (r) => html`<tr>${codeCell(r)}<td>${r.title}</td><td>${r.asked}</td><td>${chip(r.status as string)}</td><td>${relativeTime(r.created_at as string, now)}</td></tr>`,
        )}</tbody></table>`
      : html`<p>No feature requests.</p>`
  }`;
  return page(layout("Feature requests", body, "/features"));
}
