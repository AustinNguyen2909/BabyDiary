import { html, type Safe } from "./html";
import { layout } from "./layout";
import { BadRequest, page } from "./reports";

const NOT_CONFIGURED = "Email not configured: set RESEND_API_KEY and FROM_EMAIL in admin/.dev.vars";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const emailConfigured = (env: Env) => Boolean(env.RESEND_API_KEY && env.FROM_EMAIL);

/** Reply form for the report page (or the not-configured notice). */
export const replyForm = (code: string, env: Env): Safe =>
  emailConfigured(env)
    ? html`<form class="panel" method="post" action="/r/${code}/reply/preview">
  <label>Reply by email<textarea name="text" required maxlength="5000"></textarea></label><p><button type="submit">Preview reply</button></p></form>`
    : html`<p class="panel">${NOT_CONFIGURED}</p>`;

async function load(code: string, request: Request, env: Env) {
  if (!emailConfigured(env)) throw new BadRequest(NOT_CONFIGURED);
  const f = await request.formData().catch(() => {
    throw new BadRequest("invalid form data");
  });
  const raw = f.get("text");
  const text = (typeof raw === "string" ? raw : "").trim();
  if (text.length < 1 || [...text].length > 5000) throw new BadRequest("reply must be 1-5000 characters");
  const r = await env.DB.prepare("SELECT id, email FROM report WHERE code = ?").bind(code).first<{ id: string; email: string | null }>();
  if (!r) return null;
  if (!r.email) throw new BadRequest("this report has no email address");
  return { f, text, r, email: r.email, subject: `Re: your BabyDiary report ${code}` };
}

export async function previewReply(code: string, request: Request, env: Env): Promise<Response | null> {
  const x = await load(code, request, env);
  if (!x) return null;
  return page(
    layout(
      "Preview reply",
      html`<h1>Preview reply</h1><div class="panel"><dl><dt>From</dt><dd>${env.FROM_EMAIL}</dd><dt>To</dt><dd>${x.email}</dd><dt>Subject</dt><dd>${x.subject}</dd></dl><pre class="text">${x.text}</pre></div>
<form method="post" action="/r/${code}/reply/send"><input type="hidden" name="text" value="${x.text}"><input type="hidden" name="key" value="${crypto.randomUUID()}"><button type="submit">Send</button> <a href="/r/${code}">Edit</a></form>`,
    ),
  );
}

export async function sendReply(code: string, request: Request, env: Env): Promise<Response | null> {
  const x = await load(code, request, env);
  if (!x) return null;
  const key = x.f.get("key");
  if (typeof key !== "string" || !UUID.test(key)) throw new BadRequest("invalid idempotency key");
  let status = 0;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ from: env.FROM_EMAIL, to: [x.email], subject: x.subject, text: x.text }),
    });
    status = res.status;
    await res.body?.cancel();
  } catch {
    // Network error: status stays 0. Nothing is logged (no address, no body).
  }
  if (status >= 200 && status < 300) {
    try {
      // The idempotency key is the note id, so a resubmitted form adds no second note.
      await env.DB.prepare("INSERT INTO report_note (id, report_id, direction, text, created_at) VALUES (?, ?, 'out', ?, ?) ON CONFLICT(id) DO NOTHING")
        .bind(key, x.r.id, x.text, new Date().toISOString())
        .run();
    } catch {
      return page(
        layout("Email sent, note not saved", html`<h1>Email sent, note not saved</h1><p>The email was sent. Do not send it again. Saving the note failed; add it by hand:</p><pre class="text">${x.text}</pre><p><a href="/r/${code}">Back to the report</a></p>`),
        500,
      );
    }
    return new Response(null, { status: 303, headers: { Location: `/r/${code}` } });
  }
  return page(
    layout("Email not sent", html`<h1>Email not sent</h1><p>${status ? `Resend answered ${status}.` : "Could not reach Resend."} No note was added. Your text:</p><pre class="text">${x.text}</pre><p><a href="/r/${code}">Back to the report</a></p>`),
    502,
  );
}
