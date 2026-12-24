# Autonomous development system

This document defines the permanent operating policy for a single coding agent working on SOC Investigator. It is an execution guide, not a product roadmap or an orchestration framework.

## Operating principles

- Keep the product local-first and analyst-controlled. It is not a SIEM, general-purpose log index, automatic investigator, threat classifier or automatic conclusion engine.
- Treat `docs/FEATURES.md`, `docs/DATA_MODEL.md`, and `docs/ARCHITECTURE.md` as authority for scope, schema and boundaries.
- Use the navigation maps to locate work. Read only relevant sections and files; do not repeatedly reload unchanged documentation.
- Preserve original evidence and user data. Make uncertainty and incomplete telemetry explicit.
- Prefer a small extension of existing architecture over a rewrite, abstraction or new dependency.

## Sequential reasoning responsibilities

For substantial work, perform these perspectives in order. They are checks performed by one agent, not separate agents or mandatory reports.

1. **Product Manager** — identify approved requirements, purpose, scope, dependencies, acceptance criteria and exclusions. Separate explicit requirements, delegated decisions and suggestions.
2. **Senior SOC Analyst** — test practical value against threat hunting, incident response and investigation workflows, including incomplete telemetry, repeated activity, conflicting evidence, accidental actions and evidence preservation. Do not infer unsupported conclusions.
3. **Software Architect** — inspect state, commands, persistence, validation, migration, backup/restore, undo/redo, revision conflicts, case isolation, performance and integration. Reuse existing boundaries.
4. **UI/UX Designer** — design a spacious, minimal, accessible, analyst-first interaction consistent with [UI_STANDARDS.md](UI_STANDARDS.md). Use a lightweight HTML/SVG reference only when it clarifies a substantial interface; use image generation only when genuinely available.
5. **Software Engineer** — implement the approved scope using existing conventions, components and tests. Avoid workarounds and unrelated changes.
6. **Code Reviewer** — inspect the actual diff against acceptance criteria and requirements. Challenge prior reasoning and look for defects, integrity risks, usability problems, performance issues and unnecessary complexity.
7. **Release Manager** — verify engineering behavior, prepare deterministic synthetic acceptance scenarios when useful, update documentation, record limitations and hand off for user acceptance.

Later roles may return to an earlier concern when evidence requires it, but use at most two additional substantial correction cycles by default.

## Development mode

For routine approved application work, prioritize functional feature implementation and delegate ordinary UI and interaction design decisions to Codex within the approved product scope and UI standards. Use lightweight visual design and rendered inspection when it materially reduces usability risk, but do not require multiple mockups for every UI task. Defer non-critical visual refinement and extensive manual acceptance to a dedicated testing phase. Engineering verification, architecture boundaries, data integrity, persistence safety and approved product behavior remain mandatory. Continue eligible independent approved tasks without waiting for routine UI feedback. A known browser infrastructure blocker leaves the affected verification requirement outstanding and does not block independent approved product development.

For future features with substantial UI changes, use a UI-first prototyping workflow: understand the approved requirements and analyst workflow; create an isolated interactive webpage prototype using existing styles, components and layout conventions where practical; include realistic synthetic data, surrounding panels and mock interactions; keep the prototype independent of persistence, real investigation data and domain mutations; let the user inspect it locally; refine it from feedback; obtain explicit design approval when design authority is reserved; then integrate the approved design into the application architecture and perform normal engineering verification and practical acceptance. This workflow applies to substantial new interfaces, not every minor UI correction. Do not create a new framework, install dependencies or make a permanent prototype subsystem without approval.

## Adaptive task depth

Classify before planning:

- **Light:** typo, documentation, isolated styling or small local fix. Use only relevant perspectives and focused verification.
- **Medium:** behavior spanning a feature area, persistence boundary or multiple components. Use the full relevant lifecycle and focused regression coverage.
- **Heavy:** substantial user-facing feature, cross-cutting behavior or complex workflow. Use all seven perspectives, synthetic acceptance data when useful, and full applicable verification.
- **Architectural:** schema, persistence, migration, public boundary, security or integration change. Use all seven perspectives with explicit compatibility, migration, rollback, case-isolation and backup analysis.

Do not inflate a light task into a design exercise. Do not treat a heavy or architectural task as a local patch.

## Decision authority and stop conditions

The agent may decide internal architecture within approved scope, compatible schema extensions, component organization, UI details, scoped usability fixes, implementation details, relevant bug fixes, reversible assumptions, focused tests and synthetic scenarios. Record material delegated decisions in [DECISIONS.md](DECISIONS.md) without requesting unnecessary confirmation.

Stop and ask for approval for a major product-direction change, destructive or irreversible data change, removal of capability, new external service/network transmission/telemetry, dependency or permission expansion, overwriting user changes, destructive Git operation, remote publishing/pushing, or an ambiguity with significant irreversible consequences.

## Context and resource policy

At task start, after substantial planning, after implementation, after review, and before another task, checkpoint:

- task and approved scope;
- current stage and next action;
- completed work and modified files;
- decisions, assumptions and blockers;
- verification completed and manual checks remaining;
- last stable Git checkpoint.

Distinguish optional context-window estimates, token counts and subscription allowance. These may be delayed, missing or unreliable; never invent measurements. Rely on native context management and platform limits. Checkpoint at meaningful stage and feature boundaries. Missing or stale telemetry never blocks cloud development.

## Self-review and correction

Define objective acceptance criteria before implementation. Classify failures before correcting them as application defect, requirement-interpretation error, architecture defect, test defect, environment/infrastructure failure, or incorrect expectation. Never weaken a valid test to make it pass. If the correction budget is exhausted, record the blocker and preserve recoverable progress.

## Verification and acceptance status

Retain the existing browser infrastructure, but do not make browser automation expansion or repeated browser runs mandatory for every feature. The user performs complex practical UI and investigation acceptance after development. The agent remains responsible for relevant unit/integration tests, lint, type checking, production builds and development builds.

Use these status terms precisely: **Approved**, **In development**, **Implemented**, **Engineering verified**, **Awaiting user acceptance**, **Accepted**, and **Blocked**. Manual acceptance requires actual user confirmation. Developer Tools scenarios must be deterministic and synthetic when they are prepared.

## Git policy

For future explicitly approved local commits, use `scripts/agent-commit.sh`: inspect status, identify a stable baseline, preserve unrelated work, stage only the explicit file list, review staged changes, require the applicable verification profile, and record the commit hash and results. Use `--dry-run` first. A real commit requires `--authorize`; this does not authorize unrelated changes. Never push without explicit approval and never perform destructive Git operations automatically. The helper never resets, cleans, stashes, amends, force-pushes, bypasses hooks or rewrites history.

`scripts/agent-usage.sh` is read-only and advisory. It parses only session metadata, token usage and rate-limit records, supports explicit session selection, and uses `CODEX_SESSION_ID` by default when present. Runtime identity never falls back to another session; without runtime identity, cwd-based newest-session discovery is retained only for manual terminal diagnostics and is explicitly advisory. Telemetry checks use reliable identity when available; cloud checkpoints can record unavailable telemetry. The tool reports unknown or stale values and never claims exact context use or real-time allowance. It does not poll, modify Codex configuration, switch models or expose conversation content.

Persistent task state lives in `docs/agent/TASK_STATE.json` and is maintained with `scripts/agent-state.sh`. Checkpoint after planning, implementation, review and verification; validate before recovery; compare the recorded baseline and working tree; and identify the next safe action. Requirement traceability is independent of test results, and user acceptance requires explicit authorization.

## Boundaries of this task

ADW-004 changes agent instructions and documentation only. It does not implement application features, modify production source, expand browser tests, add dependencies, create orchestration, implement usage/Git automation, create commits or perform unrelated refactoring.

ADW-005 correction: agent-usage reads observed token_count metadata when available. Context occupancy uses the latest request total against the reported model capacity; cumulative session totals are reported separately and never used as context occupancy.

ADW-006 is operational state only. It does not execute tasks, orchestrate agents, add a database or run background services; those concerns remain outside this task.

ADW-007 autonomous execution uses `scripts/agent-workflow.sh` as a thin decision layer over the existing state, usage and verification helpers. Admission requires an approved, in-scope task whose dependencies are engineering verified or accepted. An awaiting-acceptance task does not block independent approved work. Local telemetry is optional under the ADW-009 cloud batch policy below. Use native context management and platform limits, with checkpoints at meaningful boundaries. Keep the seven responsibilities adaptive, limit substantial correction to two cycles before escalating, preserve explicit user acceptance boundaries, classify expected task commits separately from unexpected HEAD advancement, and never restart sessions automatically.

`scripts/agent-state.sh authorize-batch --batch ID` persists execution authorization
and releases only preparation-gated blocked tasks whose dependencies are already
engineering-ready. Blocked tasks with explicit blocker evidence remain blocked.
After every checkpoint, run `scripts/agent-workflow.sh admit --batch ID`; do not
interpret a commit or publication as batch completion. Before voluntarily ending
an authorized batch, run `scripts/agent-workflow.sh complete --batch ID`. It
refuses completion while eligible work remains, reports genuine blocked work
separately, and returns ready only when no eligible or blocked tasks remain.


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
For UI tasks, activate `.agents/skills/soc-investigator-ui/SKILL.md`. Consult
`.agents/skills/frontend-design/SKILL.md` only for substantial UI or open visual
direction; project requirements and UI standards take precedence.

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
