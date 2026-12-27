# Dev Workflow — Planner / Worker / Reviewer

| Role | Who | Does | Never |
|---|---|---|---|
| **Planner** | Claude Opus 5.5 (main Claude Code session) | Splits `docs/phase2_plan.md` into small tasks, briefs the Worker, reads the review, decides, commits | Writes feature code itself (except tiny fixes) |
| **Worker** | `worker` subagent, Claude Sonnet (`.claude/agents/worker.md`) | Implements one task, runs lint/typecheck/tests | Commits, expands scope |
| **Reviewer** | `agy` with Gemini Helium High (`scripts/review.sh`) | Reviews uncommitted diff vs task, returns JSON verdict | Edits files, runs commands |

## Loop (one task at a time)

```
 Planner ──brief──▶ Worker ──report──▶ Planner ──run──▶ Reviewer
    ▲                                                     │
    └──────────────── JSON verdict + findings ◀───────────┘
 Planner decides: ACCEPT → commit │ REWORK → back to Worker │ ESCALATE → ask user
```

1. **Plan** — Planner picks the next task from the build order in `docs/phase2_plan.md`. A task = one feature slice that fits in one diff (e.g. "age engine + test", not "Home screen").
2. **Brief** — Planner spawns the `worker` agent with: task goal, acceptance criteria (from the spec), files to touch, relevant section of `phase2_plan.md`, what's out of scope.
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
6. **Validate** — before commit, Planner runs every applicable check in the touched folder's `VALIDATION.md` (e.g. `mobile/VALIDATION.md`), plus the cross-platform checks in `VALIDATION.md`, itself (the Planner alone does native builds + E2E) and appends a row to its history table. A failing check = not done (back to step 5 REWORK).
7. **Record** — Planner updates the folder's `PROGRESS.md` (status, commit, notes), and the row in the root `PROGRESS.md` when a platform's status changes, and gives the user a one-line status: task · verdict · rounds · commit.

## Definition of done for UI work (every feature task)

Put these in every Worker brief that touches UI, and check them yourself before ACCEPT. The Reviewer prompt checks them too.

**Design system** (`mobile/DESIGN.md`, visual reference `docs/babydiary_dusk_lullaby_design_system_ui_component_kit.html`)
- Colors only from theme tokens: `makeStyles((t) => …)` / `useTheme()` from `mobile/src/theme.ts`. No hex/rgba in `mobile/src/app/**` or `mobile/src/components/**`.
- Reuse `mobile/src/components/ui.tsx` (`Button`, `Chip`, `Input`, `Label`, `Hint`, `Row`, `Switch`, `Icon`) before writing a new control. Icons come from `Icon` (SF Symbols on iOS, Material Symbols on Android); no emoji or text glyphs as icons.
- Works in **dark and light mode with each colour (orange, pink, green)**: check all six on a device. Use `type.*` text styles, `radius.*`, and 48 px tap targets.
- Motion uses the shared press spring and respects Reduce Motion.
- Keep every existing `testID` and accessibility prop.

**Localization** (`mobile/src/i18n/`)
- No user-visible string in code: text, `accessibilityLabel`/`Hint`, placeholders, `Alert`, notifications and permission prompts all go through `t("key")` (`mobile/src/i18n/device.ts`).
- Add each new key to `mobile/src/i18n/locales/en.ts` **and** to `vi`, `es`, `ja`, `ko`, `zh-Hans` in the same task. `tsc` and `mobile/src/i18n/i18n.test.ts` fail on a missing key or placeholder. Plurals use `key_one` / `key_other` with a `count` param.
- Dates and months use `fmtDate` (`Intl.DateTimeFormat`). Never show a raw ISO date or English month name.
- Content in `mobile/src/content/` has a translation in `mobile/src/content/i18n/<lang>/`; new or changed content updates every language, and its parity test must pass.
- iOS permission strings live in `mobile/locales/<lang>.json` (referenced from `mobile/app.json` `locales`).
- English copy that Maestro matches on (`mobile/e2e/*.yaml`) stays the same. E2E runs with the device in English.
- Check at least one non-Latin language (ja/ko/zh-Hans) and Vietnamese on a device for overflow and truncation.

## Setup notes
- Requires a baseline commit first so the Reviewer only sees the current task's diff (right now the whole scaffold is untracked).
- Reviewer model can be changed: `REVIEW_MODEL=gemini-helium-xhigh scripts/review.sh "..."` (see `agy models`).
- The Reviewer runs headless with shell commands denied; it reviews the diff and may read files.
- Lock files and images are excluded from the review diff.
