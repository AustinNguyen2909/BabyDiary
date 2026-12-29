import { html, raw, type Safe } from "./html";

const NAV: [string, string][] = [
  ["/", "Inbox"],
  ["/bugs", "Bugs"],
  ["/features", "Feature requests"],
  ["/health", "Health"],
  ["/config", "Config"],
];

// Tokens copied from web/src/styles/global.css; denser sizes per DESIGN.md section 2.
const CSS = raw(`
:root{--bg:#F7F4F1;--surface:#FFFDFA;--surface-alt:#EFEAE5;--surface-high:#FFFFFF;--border:#E4DDD6;--text:#252134;--text-muted:#635D74;--primary:#E49D83;--on-primary:#252134;--primary-soft:rgba(217,136,107,.15);--secondary-soft:rgba(109,156,137,.14);--danger:#B64E46;--cat-milestone:#C48F2D;--radius-sm:12px;--radius-md:16px;--radius-pill:9999px;--space-xs:4px;--space-sm:8px;--space-md:12px;--space-lg:16px;--space-xl:20px;--space-2xl:24px;--font:'Plus Jakarta Sans',system-ui,sans-serif;color-scheme:light dark}
@media(prefers-color-scheme:dark){:root{--bg:#171524;--surface:#221F34;--surface-alt:#1C192C;--surface-high:#2B2740;--border:#312D48;--text:#ECE7F5;--text-muted:#A8A1BE;--primary:#EBB096;--on-primary:#1E1826;--primary-soft:rgba(235,176,150,.14);--secondary-soft:rgba(143,184,166,.15);--danger:#D97C75;--cat-milestone:#E8C27A}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:400 14px/20px var(--font)}
a{color:inherit}
:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
.skip{position:absolute;left:-9999px}
.skip:focus{left:var(--space-lg);top:var(--space-lg);background:var(--surface-high);padding:var(--space-sm) var(--space-lg);border-radius:var(--radius-pill);z-index:10}
header{border-bottom:1px solid var(--border);background:var(--surface)}
nav{display:flex;flex-wrap:wrap;gap:var(--space-lg);padding:0 var(--space-xl);align-items:center}
nav b{margin-right:var(--space-lg)}
nav a{text-decoration:none;color:var(--text-muted);min-height:44px;display:inline-flex;align-items:center}
nav a:hover,nav a[aria-current]{color:var(--text);text-decoration:underline}
main a[aria-current]{color:var(--text);font-weight:700}
main{max-width:1120px;margin:0 auto;padding:var(--space-xl)}
h1{font:700 22px/30px var(--font);margin:0 0 var(--space-lg)}
h2{font:700 16px/24px var(--font);margin:var(--space-2xl) 0 var(--space-sm)}
.caption{font:500 12px/16px var(--font);color:var(--text-muted)}
.panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md);padding:var(--space-lg);margin-bottom:var(--space-lg)}
table{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md)}
th,td{text-align:left;padding:0 var(--space-md);height:40px;border-bottom:1px solid var(--border)}
th{font:700 12px/16px var(--font);color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px}
.chip{display:inline-block;padding:0 var(--space-md);border-radius:var(--radius-pill);font:600 12px/20px var(--font);background:var(--surface-high);border:1px solid var(--border)}
.chip-new{background:var(--secondary-soft)}.chip-planned,.chip-in_progress{background:var(--primary-soft)}.chip-fixed{background:var(--cat-milestone);color:var(--on-primary)}.chip-wont_do,.chip-duplicate{background:var(--surface-alt)}
form.row{display:flex;flex-wrap:wrap;gap:var(--space-md);align-items:end}
label{display:flex;flex-direction:column;gap:var(--space-xs);font:600 12px/16px var(--font)}
input,select,textarea{font:inherit;color:inherit;background:var(--surface-high);border:1px solid var(--border);border-radius:var(--radius-sm);padding:var(--space-sm) var(--space-md);min-height:36px}
label.check{flex-direction:row;align-items:center}
textarea{width:100%;min-height:80px}
button,.btn{font:600 14px/20px var(--font);min-height:36px;padding:0 var(--space-xl);border:0;border-radius:var(--radius-pill);background:var(--primary);color:var(--on-primary);cursor:pointer}
button.danger{background:transparent;border:1px solid var(--danger);color:var(--danger)}
pre.text{white-space:pre-wrap;font:inherit;margin:0;overflow-wrap:anywhere}
img.shot{max-width:480px;width:100%;height:auto;border-radius:var(--radius-sm)}
dl{display:grid;grid-template-columns:max-content 1fr;gap:var(--space-xs) var(--space-lg);margin:0}
dt{color:var(--text-muted)}dd{margin:0}
`);

export function layout(title: string, body: Safe, current = ""): Safe {
  return html`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · BabyDiary admin</title><style>${CSS}</style></head>
<body><a class="skip" href="#main">Skip to content</a>
<header><nav aria-label="Main"><b>BabyDiary admin</b>${NAV.map(
    ([href, label]) => html`<a href="${href}"${href === current ? raw(' aria-current="page"') : ""}>${label}</a>`,
  )}</nav></header>
<main id="main">${body}</main></body></html>`;
}
