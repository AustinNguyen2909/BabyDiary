#!/usr/bin/env bash
# Reviewer: runs agy (Gemini Helium High) read-only on the uncommitted changes and prints a JSON verdict.
# Usage: scripts/review.sh "<task description from a plan in docs/>"
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

TASK="${1:?usage: scripts/review.sh \"<task description>\"}"
MODEL="${REVIEW_MODEL:-gemini-helium-high}"

EXCLUDE=(':!package-lock.json' ':!bun.lock' ':!*.png' ':!*.jpg')
# tracked changes + new untracked files, without touching the git index
DIFF="$(git diff HEAD -- . "${EXCLUDE[@]}"
  git ls-files --others --exclude-standard -- . "${EXCLUDE[@]}" | while read -r f; do git diff --no-index /dev/null "$f" || true; done)"
[ -z "$DIFF" ] && { echo '{"verdict":"approve","summary":"No changes to review.","findings":[]}'; exit 0; }

SCHEMA='{"type":"object","required":["verdict","summary","findings"],"properties":{
 "verdict":{"enum":["approve","changes_requested"]},
 "summary":{"type":"string"},
 "findings":{"type":"array","items":{"type":"object","required":["severity","file","issue","fix"],"properties":{
  "severity":{"enum":["blocker","major","minor"]},"file":{"type":"string"},"line":{"type":"integer"},
  "issue":{"type":"string"},"fix":{"type":"string"}}}}}}'

PROMPT="You are the Reviewer for BabyDiary, a workspace: mobile/ (Expo SDK 58, React Native, Expo Router, offline-first, expo-sqlite), backend/ (Cloudflare Worker), admin/, web/ (Astro).
Read AGENTS.md, the AGENTS.md or README.md of the folder the diff touches, and the plan in docs/ that the task names, for project rules. Review ONLY the diff below against this task:

TASK: $TASK

Check: does it fully do the task; correctness bugs and edge cases; data loss (DB rows/photo/audio files); Expo SDK 58 / Cloudflare API misuse; privacy (no diary content, photos, baby details or health data sent off the phone);
offline (no network in core flows); scope creep (code the task did not ask for); missing test for non-trivial logic.
Mobile UI rules (docs/workflow.md \"Definition of done for UI work\"): colors only from mobile/src/theme.ts tokens (no hex in mobile/src/app or mobile/src/components), shared controls from mobile/src/components/ui.tsx,
every user-visible string (text, accessibility labels, alerts, notifications) through t() with the key present in all six mobile/src/i18n/locales files, dates via fmtDate, testIDs preserved.
Do not edit files and do not run shell commands (they are denied); read files with your file tools if you need more context. Only 'blocker'/'major' findings justify verdict changes_requested.

DIFF:
$DIFF"

OUT="$(agy -p "$PROMPT" --model "$MODEL" --mode plan --output-format json --json-schema "$SCHEMA" --print-timeout 600s)"
# print only the verdict JSON; fail loudly if the reviewer produced none
python3 -c 'import json,sys; o=json.load(sys.stdin); r=o.get("response") or ""
if not r.strip(): sys.exit("reviewer produced no verdict: "+json.dumps({k:o.get(k) for k in ("status","denied_actions")}))
print(r)' <<<"$OUT"
