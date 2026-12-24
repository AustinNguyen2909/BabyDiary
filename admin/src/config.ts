import { type Config, ConfigError, DEFAULT_CONFIG, LANGS, PLATFORMS, appJson, changedKeys, flagLines, parseFlagLines, validateConfig } from "./configLogic";
import { html, type Safe } from "./html";
import { layout } from "./layout";
import { BadRequest, page } from "./reports";

const KEYS = ["minVersion", "updateMessage", "announcement", "flags"] as const;

export async function loadConfig(env: Env): Promise<Config> {
  const rows = (await env.DB.prepare("SELECT key, value_json FROM config").all<{ key: string; value_json: string }>()).results;
  const raw: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      raw[r.key] = JSON.parse(r.value_json);
    } catch {
      // Unreadable row: fall back to the default for that key.
    }
  }
  try {
    return validateConfig({ ...DEFAULT_CONFIG, ...raw });
  } catch {
    return DEFAULT_CONFIG;
  }
}

const guard = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ConfigError) throw new BadRequest(e.message);
    throw e;
  }
};

const formToRaw = (f: FormData) => {
  const s = (k: string) => (typeof f.get(k) === "string" ? (f.get(k) as string) : "");
  return {
    minVersion: { ios: s("min_ios"), android: s("min_android") },
    updateMessage: Object.fromEntries(LANGS.map((l) => [l, s("update_" + l)])),
    announcement: Object.fromEntries(LANGS.map((l) => [l, s("ann_" + l)])),
    flags: parseFlagLines(s("flags")),
  };
};

export async function configPage(url: URL, env: Env): Promise<Response> {
  const c = await loadConfig(env);
  const lang = (name: string, prefix: string, vals: Record<string, string | undefined>) =>
    html`<fieldset><legend>${name}</legend>${LANGS.map((l) => html`<label>${l}<textarea name="${prefix}${l}" maxlength="300" rows="2">${vals[l] ?? ""}</textarea></label>`)}</fieldset>`;
  const body = html`<h1>Config</h1>${url.searchParams.get("saved") ? html`<p class="panel" role="status">Saved.</p>` : ""}
<form class="panel" method="post" action="/config/preview">
  <div class="row"><label>Minimum version iOS<input name="min_ios" required value="${c.minVersion.ios}"></label><label>Minimum version Android<input name="min_android" required value="${c.minVersion.android}"></label></div>
  ${lang("Update message", "update_", c.updateMessage)}${lang("Announcement", "ann_", c.announcement)}
  <label>Flags (one name=true or name=false per line)<textarea name="flags" rows="4">${flagLines(c.flags)}</textarea></label>
  <p><button type="submit">Preview</button></p>
</form>`;
  return page(layout("Config", body, "/config"));
}

const readForm = (request: Request) =>
  request.formData().catch(() => {
    throw new BadRequest("invalid form data");
  });

export async function configPreview(request: Request, env: Env): Promise<Response> {
  const f = await readForm(request);
  const next = guard(() => validateConfig(formToRaw(f)));
  const cur = await loadConfig(env);
  const view = (p: (typeof PLATFORMS)[number]): Safe => {
    const diff = changedKeys(cur, next, p);
    return html`<h2>${p}</h2><pre class="text">${JSON.stringify(appJson(next, p), null, 2)}</pre>${
      diff.length
        ? html`<table><thead><tr><th scope="col">Key</th><th scope="col">Current</th><th scope="col">New</th></tr></thead><tbody>${diff.map((d) => html`<tr><th scope="row">${d.key}</th><td>${d.from}</td><td>${d.to}</td></tr>`)}</tbody></table>`
        : html`<p class="caption">No change for ${p}.</p>`
    }`;
  };
  const body = html`<h1>Config preview</h1><p>This is what the app will get.</p>${PLATFORMS.map(view)}
<form method="post" action="/config/save"><input type="hidden" name="data" value="${JSON.stringify(next)}"><button type="submit">Save</button> <a href="/config">Back</a></form>`;
  return page(layout("Config preview", body, "/config"));
}

export async function configSave(request: Request, env: Env): Promise<Response> {
  const f = await readForm(request);
  const c = guard(() => {
    try {
      return validateConfig(JSON.parse(String(f.get("data"))));
    } catch (e) {
      if (e instanceof SyntaxError) throw new ConfigError("invalid config data");
      throw e;
    }
  });
  const now = new Date().toISOString();
  await env.DB.batch(
    KEYS.map((k) =>
      env.DB.prepare("INSERT INTO config (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at").bind(k, JSON.stringify(c[k]), now),
    ),
  );
  return new Response(null, { status: 303, headers: { Location: "/config?saved=1" } });
}

const LINKS = (project: string) => {
  const fb = (path: string) => (project ? `https://console.firebase.google.com/project/${encodeURIComponent(project)}/${path}` : "https://console.firebase.google.com/");
  return [
    ["Firebase Crashlytics", fb("crashlytics")],
    ["Firebase Performance", fb("performance")],
    ["Firebase Analytics", fb("analytics")],
    ["Google Play Console", "https://play.google.com/console"],
    ["App Store Connect", "https://appstoreconnect.apple.com/"],
  ];
};

export async function healthPage(env: Env): Promise<Response> {
  const c = await loadConfig(env);
  const body = html`<h1>Health</h1>
<ul>${LINKS(env.FIREBASE_PROJECT).map(([n, u]) => html`<li><a href="${u}" target="_blank" rel="noreferrer">${n}</a></li>`)}</ul>
<h2>Current config</h2><dl><dt>Minimum iOS</dt><dd>${c.minVersion.ios}</dd><dt>Minimum Android</dt><dd>${c.minVersion.android}</dd><dt>Announcement (en)</dt><dd>${c.announcement.en ?? "none"}</dd></dl><p><a href="/config">Edit config</a></p>
<h2>Weekly check</h2><ul><li>Crash-free users at least 99.5%</li><li>No new top crash</li><li>All reports triaged</li><li>Store ratings answered</li></ul>`;
  return page(layout("Health", body, "/health"));
}
