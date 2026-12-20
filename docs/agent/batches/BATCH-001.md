# BATCH-001 — Preparation and Registration

## Purpose and execution gate

BATCH-001 is the first approved autonomous product-development batch for the
`work` branch. This preparation records requirements and tasks only. It does not
implement application features. Every registered task is execution-gated until
the user separately authorizes batch execution.

The batch targets the local-first Manifest V3 extension. The website runtime is
used for development, visual inspection and functional checks. The production
extension remains the user acceptance target. Batch 1 preserves existing Query,
IOC, Timeline, graph, editor, storage, Presentation and backup behavior.

The `/timeline` insertion is available in both Analysis and Rough Work. Its
output contains timestamps, event names and optional occurrence counts, without
observation or property columns.

## Ordered tasks and dependencies

| Order | Task | Dependencies |
| ---: | --- | --- |
| 1 | B001-01 Query insertion — F025 Stage 4 | Existing Query System |
| 2 | B001-02 Standalone IOC management | Existing IOC collection |
| 3 | B001-03 IOC editor integration | B001-02 |
| 4 | B001-04 Timeline insertion | Existing Timeline |
| 5 | B001-05 Native BlockNote image support | Existing editor and storage |
| 6 | B001-06 Missing telemetry nodes — F022 | Existing graph architecture |
| 7 | B001-07 Shared workspace panel | Existing Presentation panel |
| 8 | B001-08 MITRE ATT&CK event mapping — F005 | Existing event editor |
| 9 | B001-09 MITRE ATT&CK visualization | B001-07, B001-08 |
| 10 | B001-10 MITRE ATT&CK editor integration | B001-08 |
| 11 | B001-11 Combined integration verification | B001-01 through B001-10 |

Tasks are registered with `batch_id: BATCH-001`, explicit `batch_order`, and
`status: blocked` with an execution-gate reason. The records remain approved
task definitions, while admission excludes them until the user authorizes
execution and transitions the selected task into development.

## Execution policy

When separately authorized, use the existing ADW-009 workflow. Execute tasks in
order, resume interrupted work first, and respect dependencies. Use the seven
professional responsibilities with adaptive depth. Delegated authority covers
routine implementation, compatible architecture extensions, component
organization, UI refinement within these specifications, defect correction,
focused tests, synthetic scenarios, documentation and scoped checkpoint commits.
Individual prototype or feature approval is unnecessary for this batch.

Inspect rendered UI and interactions where available. Correct identified defects
independently. After two substantial unsuccessful correction cycles, record the
blocker and continue independent eligible work. Awaiting user acceptance does
not block engineering-ready dependents. Manual acceptance always requires the
user's explicit confirmation.

Ask before material scope changes, destructive data operations, new services,
dependency or permission expansion, or major architecture changes outside these
boundaries. Do not merge into `main`. Automatic scoped checkpoint commits and
normal publication of verified checkpoints to the GitHub `work` branch are
authorized throughout BATCH-001. Do not force-push or rewrite history.

## Verification and recovery

Run relevant unit and integration tests, lint, TypeScript checks, production and
development builds, dependency audit, Git diff validation, native cloud UI
inspection, and the existing browser suites where the environment permits.
Keep website and extension automation results separate. The known Chromium
sandbox blocker remains an infrastructure limitation and must not be weakened or
used to block independent approved product work.

At every planning, implementation, review and verification boundary record the
task, stage, requirements, files, decisions, verification results, correction
attempts, blockers, last stable commit and next safe action. Recovery compares
actual Git history and working-tree state with durable task records. Temporary
files, screenshots, uncommitted changes and processes do not survive by
assumption.

## Deliverables

Future execution must produce source changes on `work`, scoped checkpoint
commits, updated documentation and task state, a production extension build, an
extension ZIP when artifact export is available, a manual acceptance checklist,
a batch completion report, and known limitations. The proposed artifact name is
`soc-investigator-batch-001.zip`, containing production extension files with
`manifest.json` at the extension root and no source secrets, development tools,
unrelated files or `node_modules`.

## Exclusions

Batch 1 excludes global Light/Dark/System themes, broad UI refinement, canvas
screenshot export, relationship confidence, investigation grouping, playbooks,
QRadar automation, bulk log import, automatic timeline arrangement, other SIEM
integrations, a full report builder, a full ATT&CK matrix, and automatic
investigation or threat classification. Existing completed features must not be
reimplemented.

## Current preparation result

This document, the requirements document, the UI document and the eleven task
records are the complete preparation deliverable. The next action requires
explicit user authorization to execute BATCH-001.
