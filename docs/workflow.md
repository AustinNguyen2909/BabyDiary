# Dev Workflow — Planner / Worker / Reviewer

| Role | Who | Does | Never |
|---|---|---|---|
| **Planner** | Claude Opus 5.5 (main Claude Code session) | Splits `docs/mvp_plan.md` into small tasks, briefs the Worker, reads the review, decides, commits | Writes feature code itself (except tiny fixes) |
| **Worker** | `worker` subagent, Claude Sonnet (`.claude/agents/worker.md`) | Implements one task, runs lint/typecheck/tests | Commits, expands scope |
| **Reviewer** | `agy` with Gemini 4 Neon (`scripts/review.sh`) | Reviews uncommitted diff vs task, returns JSON verdict | Edits files, runs commands |

## Loop (one task at a time)

```
 Planner ──brief──▶ Worker ──report──▶ Planner ──run──▶ Reviewer
    ▲                                                     │
    └──────────────── JSON verdict + findings ◀───────────┘
 Planner decides: ACCEPT → commit │ REWORK → back to Worker │ ESCALATE → ask user
```

1. **Plan** — Planner picks the next task from the build order in `docs/mvp_plan.md`. A task = one feature slice that fits in one diff (e.g. "age engine + test", not "Home screen").
2. **Brief** — Planner spawns the `worker` agent with: task goal, acceptance criteria (from the spec), files to touch, relevant section of `mvp_plan.md`, what's out of scope.
3. **Implement** — Worker codes, runs `npx expo lint` + `npx tsc --noEmit`, reports.
4. **Review** — Planner runs:
   ```bash
   scripts/review.sh "<same task text + acceptance criteria>"
   ```
   On a rework, the review text must say "rework round N" and list the required fixes. Run the review in parallel with the Planner's own checks (step 6). After the Worker reports, check `pgrep -fl "expo|gradle|metro|pod"` for stray processes.
   Output: `{"verdict": "approve|changes_requested", "summary": "...", "findings": [{severity, file, line, issue, fix}]}`
5. **Decide** — Planner reads verdict **and** checks every finding itself; the Reviewer can be wrong, and can rate a severity too low (in W1.3 it rated a data-loss gap as minor):
   - **ACCEPT**: approve, or only `minor` findings → commit (`feat: <task>`), next task.
   - **REWORK**: valid `blocker`/`major` → send those findings back to the **same** Worker (SendMessage), then re-review.
   - **REJECT finding**: Planner disagrees with a finding → note why in the commit body, accept.
   - **ESCALATE**: still failing after **2 rework rounds**, or a product decision is needed → ask the user.
6. **Validate** — before commit, Planner runs every applicable check in `VALIDATION.md` itself (the Planner alone does native builds + E2E) and appends a row to its history table. A failing check = not done (back to step 5 REWORK).
7. **Record** — Planner updates `PROGRESS.md` (status, commit, notes) and gives the user a one-line status: task · verdict · rounds · commit.

## Setup notes
- Requires a baseline commit first so the Reviewer only sees the current task's diff (right now the whole scaffold is untracked).
- Reviewer model can be changed: `REVIEW_MODEL=gemini-4-neon-xhigh scripts/review.sh "..."` (see `agy models`).
- The Reviewer runs headless with shell commands denied; it reviews the diff and may read files.
- Lock files and images are excluded from the review diff.
