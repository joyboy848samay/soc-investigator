# Agent decisions

This log records durable operating or architectural decisions, not routine implementation choices. Product requirements remain in `docs/FEATURES.md`; technical authority remains in `docs/DATA_MODEL.md` and `docs/ARCHITECTURE.md`.

## ADW-004-001 — Single-agent sequential perspectives

- **Context:** Autonomous work needs consistent analysis without multiplying context or agents.
- **Decision:** One agent performs Product Manager, Senior SOC Analyst, Software Architect, UI/UX Designer, Software Engineer, Code Reviewer and Release Manager responsibilities sequentially for substantial work.
- **Rationale:** Preserves independent checks while keeping state and authority in one controlled session.
- **Consequences:** Reports may remain concise; evidence from later review can reopen an earlier concern. Two additional substantial correction cycles are the default limit.
- **Status:** Approved.

## F024-001 — Unify free-form investigation writing

- **Context:** The product owner replaced separate notebook, hypotheses and findings proposals with a single case-level writing workspace.
- **Decision:** Evaluate two independent free-form documents, Analysis and Rough Work, in an Investigation Analysis workspace. Rough Work persists but is excluded from future reports by default. Analyst Conclusion and Recommendations remain separate; Investigation Statistics is removed from the current roadmap; query properties and the global Query Library remain separate work.
- **Consequences:** No predefined analytical structure, custom event/timeline/IOC blocks or report generation are part of this task. Production integration remains gated on explicit approval after an isolated prototype review.
- **Status:** Approved product direction; isolated prototype is ready for practical review. Production integration remains unapproved.

## F024-002 — Embed native analysis documents in the case record

- **Context:** Analysis and Rough Work need case isolation, revision safety, backup compatibility and deletion cleanup without introducing a second persistence authority.
- **Decision:** Store native BlockNote JSON arrays as optional `InvestigationCase.analysisDocuments`, normalize legacy cases to empty paragraphs, validate a restricted safe schema and route edits through `GraphPatch.documents` and `commitGraph`.
- **Rationale:** Embedded case data reuses the existing Dexie case transaction, workspace lock, revision conflict handling, backup and deletion flows. No Dexie migration or parallel document store is needed.
- **Trade-offs:** Documents contribute to the case/backup size and are bounded at 5 MiB per pair. Unsupported media/file blocks are intentionally unavailable. Native BlockNote undo/redo remains separate; document patches do not create graph history entries.
- **Status:** Implemented, awaiting practical acceptance.

## F024-003 — Restrict BlockNote media and lazy-load the editor

- **Context:** The MV3 extension has no approved local asset boundary for editor media and BlockNote materially increases bundle size.
- **Decision:** Construct a BlockNote schema from safe built-in text/list/table/code/toggle specs only, excluding image/file/audio/video, and lazy-load the Investigation Analysis page.
- **Rationale:** This prevents active external media/upload behavior while preserving the approved writing capabilities; lazy loading keeps the normal application entry chunk small.
- **Consequences:** The Analysis chunk is approximately 1.03 MB uncompressed / 315 KB gzip and still emits a chunk warning, but normal application startup avoids it. Media blocks remain an explicit limitation.
- **Status:** Implemented, awaiting practical acceptance.

## UI-002 — Approved future theme palette

- **Decision:** Record Ivory Light (`#F5F3EB`, `#FCFAF4`, `#ECE9DF`, `#D9D5C9`, `#292824`, `#6E6B63`) and Charcoal Dark (`#121212`, `#1B1B1B`, `#181818`, `#363636`, `#E6E6E6`, `#999999`) as the next dedicated theme task.
- **Boundary:** F024 only keeps the editor compatible with future tokenization. No global theme implementation or preference persistence is included.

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

## F023-001 — Embed checklist tasks in the case record

- **Context:** F-023 needs a small, ordered, case-specific checklist with the existing persistence and history guarantees.
- **Decision:** Store validated checklist tasks as an optional ordered array on `InvestigationCase`, normalize missing data to an empty array, and mutate the array through `GraphPatch`.
- **Rationale:** This reuses the existing case/revision/backup/undo pipeline without a new Dexie store, schema migration or parallel persistence authority. Stable UUID task IDs preserve identity while array order represents task order.
- **Consequences:** Checklist data is included in ordinary case backup/restore and deletion flows. Playbook architecture remains undecided and no automatic task generation is introduced.
- **Status:** Implemented, awaiting user acceptance.

## F023-002 — Use an external floating checklist panel

- **Context:** The approved UI is a compact canvas toolbar action, while React Flow interaction must remain available around it.
- **Decision:** Render a transient, initially closed panel beside the toolbar rather than a React Flow node or graph state. Isolate its controls with scoped event handling and React Flow interaction classes.
- **Rationale:** The panel is workspace chrome, not investigation data; keeping it outside the graph avoids remounts, selection interference and accidental persistence of visibility state.
- **Consequences:** Panel visibility resets closed when the canvas mounts, while task data remains durable and case-owned. Layout rules account for Search/Pivot coexistence and narrow windows.
- **Status:** Implemented, awaiting user acceptance.

## F023-003 — Scope navigation CSS and establish panel layout boundaries

- **Context:** The first checklist render exposed the app-wide `aside button` rule: the checklist Add task button expanded to full row width and squeezed its input.
- **Decision:** Scope navigation selectors to `.workspace-sidebar`, keep feature panels responsible for their own layout, and give the checklist an explicit `border-box` and contained control reset. Add focused rendered assertions for dimensions, containment, overflow and task creation.
- **Rationale:** This removes the confirmed leakage without redesigning unrelated CSS, preserves Search/Pivot/Presentation component overrides, and makes the layout contract testable.
- **Consequences:** Other semantic `<aside>` panels no longer inherit navigation dimensions. Rendered verification remains distinct from code verification and must be reported separately when browser infrastructure is unavailable.
- **Status:** Implemented, awaiting user acceptance.

## F020-001 — Embed the analyst conclusion in the case record

- **Context:** F-020 needs one editable conclusion per case with revision safety, backup compatibility and safe defaults for older cases.
- **Decision:** Store the validated conclusion as an optional embedded field on `InvestigationCase`, normalize it to an empty default when loading older records, and mutate it through the existing `GraphPatch` queue.
- **Rationale:** This is the smallest compatible extension: no new Dexie store, migration, repository subsystem or parallel UI state is required. Existing workspace locking, revisions, autosave, undo/redo and backup flows remain authoritative.
- **Consequences:** Conclusions are plain text only and are included with case backup data. Legacy backups/cases without the field remain restorable. F003’s v4 dormant group store and backup preservation are untouched.
- **Status:** Implemented, awaiting user acceptance.

## F020-002 — Place the conclusion in case management

- **Context:** The Analyst Conclusion describes a case outcome rather than a separate investigation workspace view.
- **Decision:** Remove the dedicated navigation entry. Show the current verdict and a one-line summary/reasoning preview on dashboard cards, and place the complete editor in the existing case edit dialog.
- **Rationale:** This keeps case-level information visible where cases are managed, preserves the compact canvas workspace, and provides one editing surface for active and non-active cases.
- **Consequences:** Dashboard edits to a non-active case use the workspace-owned locked `GraphPatch` command with the current revision; active-case edits use the graph queue. Both update the same embedded case field. No new store, schema or persistence authority is introduced.
- **Status:** Implemented, awaiting user acceptance.

## F023-004 — Reuse FloatingWindow for checklist and event editors

- **Context:** The approved F023 prototype requires independent movable Checklist and Event Editor windows with a shared dock, while existing event editors already use `FloatingWindow`.
- **Decision:** Extend `src/components/FloatingWindow.tsx` with feature-specific class/body/initial-bound/close-label props and render the Checklist through the same shell. `Canvas` owns only transient open/minimized/layer state; `FloatingWindow` owns geometry and maximized state; `Graph.checklist` remains the sole durable checklist authority.
- **Rationale:** Reusing the established window boundary keeps focus, resize, minimization and viewport constraints consistent without creating a parallel window-management or persistence subsystem.
- **Trade-offs:** Window geometry is session-local and resets when the Canvas mounts. Hidden windows remain mounted during minimization to preserve local editing state. The bottom dock is a lightweight projection of minimized window state rather than a persisted workspace preference.
- **Status:** Implemented and practically accepted at feature level.

## F023-005 — Keep checklist task interaction outside React Flow

- **Context:** Checklist task editing and drag reordering must not compete with node selection, panning, zooming, connections or node dragging.
- **Decision:** Keep the Checklist as workspace chrome inside `FloatingWindow`, stop pointer/wheel/keyboard propagation at the panel, use `nodrag`/`nopan`/`nowheel`, and use a dedicated draggable handle plus before/after indicators for task ordering. Keyboard move-up/down actions remain available in the contextual menu.
- **Rationale:** This follows React Flow interaction boundaries while making reordering explicit and accessible; completion changes only the task flag and never changes array order.
- **Known limitation:** The prototype and implementation use native HTML drag events for pointer reordering; touch-specific drag affordances remain a future refinement if required by practical acceptance.
- **Status:** Implemented and practically accepted at feature level.

## UI-001 — UI-first prototyping for substantial interfaces

- **Context:** Practical rendered review found that source-level checks alone can miss important layout and workflow problems in new analyst-facing interfaces.
- **Decision:** For future substantial UI features, create an isolated interactive webpage prototype first. Base it on approved requirements and analyst workflow, reuse existing visual conventions where practical, include realistic synthetic data and surrounding mock interactions, keep it independent of persistence and real investigation data, allow local inspection, refine from feedback, obtain explicit design approval, and only then integrate the approved design into production architecture.
- **Rationale:** This gives the analyst an early, low-risk way to evaluate interaction and visual hierarchy before domain mutations and persistence are introduced.
- **Consequences:** Prototyping is required for substantial new interfaces but not minor UI corrections. Existing Playwright regression infrastructure remains retained. Further Chrome DevTools MCP integration experiments are deferred until explicitly authorized. No new prototype framework, dependency or permanent subsystem is authorized by this decision.
- **Status:** Approved.

## UI-002 — Global Ivory Light and Charcoal Dark themes

- **Decision:** The global Ivory Light and Charcoal Dark theme implementation is the next approved product task.
- **Boundary:** This task is recorded for prioritization only and was not started during F024 finalization.
- **Status:** Approved next task; not implemented.

## TOOLING-001 — Persistent Node REPL plus Playwright experiment

- **Decision:** Record a persistent Node REPL plus Playwright browser experiment as a separate proposed tooling task.
- **Boundary:** It is not approved for implementation and does not authorize browser tooling changes or experiments.
- **Status:** Proposed; not authorized.

## F024-004 — Prototype event/property insertion before production integration

- **Context:** Analysts need to retrieve existing event properties while writing without leaving the BlockNote workspace.
- **Decision:** Prototype a lightweight `@` property suggestion flow and a `/event` structured snapshot flow in an isolated webpage before changing production code. Insertions are editable snapshots, case-specific, and available in Analysis and Rough Work.
- **Boundary:** Query insertion, IOC/observation/timeline/attachment insertion, live references and report generation remain out of scope. No production source, persistence or dependencies are changed by this prototype.
- **Status:** Prototype design explicitly approved; production integration recorded under F024-005.

## F024-005 — Derive insertion suggestions from the current case snapshot

- **Context:** Analysts need evidence values while writing, but suggestions must remain case-isolated and must not create a read or live-reference subsystem.
- **Decision:** Build an in-memory insertion index from `CaseSnapshot.nodes` and use it for value-first `@` autocomplete and searchable `/event` insertion. Recompute from the current snapshot rather than reading persistence on every keystroke.
- **Trade-offs:** The index is rebuilt when the node snapshot changes and long values remain bounded by the popover’s wrapping/scroll rules. Inserted text and native blocks are snapshots; later event edits or deletion do not mutate existing writing.
- **Status:** Implemented and engineering verified; awaiting practical acceptance.
