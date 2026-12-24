# SOC Investigator agent guide

SOC Investigator is a local-first, analyst-controlled SOC investigation workspace. Preserve its approved product scope, architecture and user data.

## Start here

1. Check `git status --short` and the current commit. Preserve unrelated user changes.
2. Read the relevant sections of [docs/agent/SYSTEM.md](docs/agent/SYSTEM.md).
3. Use [CODEBASE_MAP.md](docs/agent/CODEBASE_MAP.md), [FEATURE_MAP.md](docs/agent/FEATURE_MAP.md), [UI_MAP.md](docs/agent/UI_MAP.md), and [HANDOVER.md](docs/agent/HANDOVER.md) to navigate; read only relevant source and authority docs.
4. For UI-related work, activate `.agents/skills/soc-investigator-ui/SKILL.md` and read only its relevant references. Consult `.agents/skills/frontend-design/SKILL.md` when the UI is substantial or visual direction is open; do not load it for routine non-UI tasks. For significant choices, consult [DECISIONS.md](docs/agent/DECISIONS.md).

For an approved website-first UI pilot, follow the project's `soc-investigator-ui` workflow from requirements through live interaction, visual correction and repeated checks. Deploy the shared Vite application to GitHub Pages only with explicit user authorization. Keep the preview local-first, and defer final extension acceptance until the user accepts the website implementation.

## Authority and scope

`docs/FEATURES.md`, `docs/DATA_MODEL.md`, and `docs/ARCHITECTURE.md` are product and technical authority. User-approved requirements outrank suggestions in maps or agent notes. Implement only the assigned task. Do not add dependencies, external services, telemetry, broad permissions, WXT, a backend, or unrelated refactoring.

Commands mediate mutations and Dexie is durable truth. Preserve case isolation, validation, revision safety, undo/redo, local-only operation and analyst control. Never fabricate or silently discard investigation information.

## Safety and verification

Edit source, not generated `dist/` output. Do not overwrite user work, commit, push, or perform destructive Git operations unless explicitly authorized. Add focused regression tests for behavior changes. Run the applicable lint, tests, type checking and builds; run `git diff --check`. Report what actually ran, manual Brave checks still needed, limitations and blockers. Never claim user acceptance without user confirmation.

Detailed operating policy, role sequence, task depth, context checkpoints, recovery format and future automation boundaries live in `docs/agent/SYSTEM.md`.

## Engineering controls

Use `scripts/agent-usage.sh --json` for a read-only, advisory usage snapshot; it uses `CODEX_SESSION_ID` when available, while `--session-file` or `--session-id` remain explicit overrides. Use reliable identity for telemetry when available; cloud checkpoints support unavailable telemetry. Use `scripts/agent-commit.sh --dry-run` to inspect a proposed controlled local commit. A real commit requires explicit task, message, baseline, file list, verification profile and `--authorize`; this is not blanket authorization to commit unrelated work.

Use `scripts/agent-state.sh` and `docs/agent/TASK_STATE.json` for approved task records, compact checkpoints, requirement traceability and read-only recovery. Validate state before recovery; never infer acceptance from engineering verification.


## ADW-009 cloud batches

Execute explicitly approved tasks in batch_order, resuming interrupted work first.
Retain the seven responsibilities. Work sequentially and checkpoint after planning,
implementation, review and verification. Continue independent eligible tasks when
another task is blocked. Awaiting acceptance preserves engineering dependency
readiness. Acceptance always requires explicit user authorization.

When design authority is delegated in the approved task, implement and refine UI
independently within requirements and these standards. Separate prototypes are
optional. Inspect rendered changes, interact with them, correct defects and verify
the result. Request design approval only where the approved task reserves it.

Local session telemetry is optional. Unknown, missing or stale observations are
recorded as unavailable and never block cloud development. Use native context
management and checkpoint at meaningful stage and feature boundaries.
Record uncertainty. After two substantial unsuccessful correction cycles, record
attempts and block the affected task, then continue independent work.

Recovery must compare the actual checkout revision with durable checkpoint commits.
Path-only commit classification is unconfirmed and requires diff inspection.
Never assume local stashes, temporary files, screenshots or processes survived.
Record revision, verification commands/results, correction attempts, blockers and
the next safe action in task state. Preserve prior approval and acceptance records.
A deferred requirement needs explicit authorization and a reason.

Scoped checkpoint commits are permitted when batch authorization includes them.
Use the existing commit safeguards and explicit file lists. Do not push or merge.
Finish with each task engineering verified, awaiting user acceptance, or explicitly
blocked. Provide a practical extension acceptance checklist and durable commit IDs.
