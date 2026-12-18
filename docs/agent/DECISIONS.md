# Agent decisions

This log records durable operating or architectural decisions, not routine implementation choices. Product requirements remain in `docs/FEATURES.md`; technical authority remains in `docs/DATA_MODEL.md` and `docs/ARCHITECTURE.md`.

## ADW-004-001 — Single-agent sequential perspectives

- **Context:** Autonomous work needs consistent analysis without multiplying context or agents.
- **Decision:** One agent performs Product Manager, Senior SOC Analyst, Software Architect, UI/UX Designer, Software Engineer, Code Reviewer and Release Manager responsibilities sequentially for substantial work.
- **Rationale:** Preserves independent checks while keeping state and authority in one controlled session.
- **Consequences:** Reports may remain concise; evidence from later review can reopen an earlier concern. Two additional substantial correction cycles are the default limit.
- **Status:** Approved.

## ADW-004-002 — Adaptive depth

- **Context:** Minor fixes should not incur heavyweight process, while schema and cross-cutting changes need compatibility analysis.
- **Decision:** Classify tasks as light, medium, heavy or architectural and apply only the relevant lifecycle depth.
- **Rationale:** Controls context use without weakening review for risky work.
- **Consequences:** The classification and skipped perspectives should be evident in the handoff when material.
- **Status:** Approved.

## ADW-004-003 — Local-only autonomy boundary

- **Context:** Investigation data is sensitive and the product is local-first.
- **Decision:** No new external services, telemetry, network transmission, dependencies, broad permissions, destructive data operations, remote pushes or automatic model switching without explicit approval.
- **Rationale:** Preserves analyst control, privacy and recoverability.
- **Consequences:** Ambiguous irreversible work pauses for direction; reversible scoped decisions may proceed and be recorded.
- **Status:** Approved.

## ADW-004-004 — Engineering verification is not acceptance

- **Context:** Automated checks cannot replace practical analyst review in Brave.
- **Decision:** Report engineering verification and user acceptance separately. Never mark manual acceptance without user confirmation.
- **Rationale:** Keeps release status honest while allowing verified local commits to await acceptance.
- **Consequences:** Handoffs must name remaining manual checks and limitations.
- **Status:** Approved.

## ADW-004-005 — Automation deferred to ADW-005

- **Context:** Usage monitoring, Git safeguards and future task-state automation are useful but out of this documentation task's scope.
- **Decision:** Document intended policies only; implement scripts and enforcement in ADW-005.
- **Rationale:** Avoids expanding ADW-004 into an automation framework.
- **Consequences:** Context and Git safeguards are currently procedural, not automatically enforced.
- **Status:** Approved for ADW-004; implementation deferred.

## ADW-008-001 — Presentation preview stays a derived canvas view

- **Context:** F001 needs an analyst-controlled presentation workspace while the approved durable foundation already stores only stable selections.
- **Decision:** Keep the Presentation Window as a non-modal derived view over the active `CaseSnapshot`; route all selection mutations through `Graph.presentation`, and leave the existing complete Timeline tab unchanged.
- **Rationale:** Preserves one durable source of truth, existing revision/history/cleanup behavior and clear separation between selected preview content and the full case timeline.
- **Consequences:** Collapsed state is a UI preference for the current canvas session; presentation content remains case-owned and backup-compatible. Complex browser acceptance is still required.
- **Status:** Implemented, awaiting user acceptance.
