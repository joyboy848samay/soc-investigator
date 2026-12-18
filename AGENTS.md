# SOC Investigator agent guide

SOC Investigator is a local-first, analyst-controlled SOC investigation workspace. Preserve its approved product scope, architecture and user data.

## Start here

1. Check `git status --short` and the current commit. Preserve unrelated user changes.
2. Read the relevant sections of [docs/agent/SYSTEM.md](docs/agent/SYSTEM.md).
3. Use [CODEBASE_MAP.md](docs/agent/CODEBASE_MAP.md), [FEATURE_MAP.md](docs/agent/FEATURE_MAP.md), [UI_MAP.md](docs/agent/UI_MAP.md), and [HANDOVER.md](docs/agent/HANDOVER.md) to navigate; read only relevant source and authority docs.
4. For UI work, read [UI_STANDARDS.md](docs/agent/UI_STANDARDS.md). For significant choices, consult [DECISIONS.md](docs/agent/DECISIONS.md).

## Authority and scope

`docs/FEATURES.md`, `docs/DATA_MODEL.md`, and `docs/ARCHITECTURE.md` are product and technical authority. User-approved requirements outrank suggestions in maps or agent notes. Implement only the assigned task. Do not add dependencies, external services, telemetry, broad permissions, WXT, a backend, or unrelated refactoring.

Commands mediate mutations and Dexie is durable truth. Preserve case isolation, validation, revision safety, undo/redo, local-only operation and analyst control. Never fabricate or silently discard investigation information.

## Safety and verification

Edit source, not generated `dist/` output. Do not overwrite user work, commit, push, or perform destructive Git operations unless explicitly authorized. Add focused regression tests for behavior changes. Run the applicable lint, tests, type checking and builds; run `git diff --check`. Report what actually ran, manual Brave checks still needed, limitations and blockers. Never claim user acceptance without user confirmation.

Detailed operating policy, role sequence, task depth, context checkpoints, recovery format and future automation boundaries live in `docs/agent/SYSTEM.md`.

## Engineering controls

Use `scripts/agent-usage.sh --json` for a read-only, advisory usage snapshot; it uses `CODEX_SESSION_ID` when available, while `--session-file` or `--session-id` remain explicit overrides. Autonomous checks and checkpoints require reliable identity; cwd-based automatic selection is for manual diagnostics only. Use `scripts/agent-commit.sh --dry-run` to inspect a proposed controlled local commit. A real commit requires explicit task, message, baseline, file list, verification profile and `--authorize`; this is not blanket authorization to commit unrelated work.

Use `scripts/agent-state.sh` and `docs/agent/TASK_STATE.json` for approved task records, compact checkpoints, requirement traceability and read-only recovery. Validate state before recovery; never infer acceptance from engineering verification.
