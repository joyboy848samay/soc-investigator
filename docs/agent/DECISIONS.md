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

## F025-001 — Stage the Query System through an isolated property prototype

- **Context:** Query System is approved as a four-stage roadmap, but only the dedicated Query property data type is authorized now.
- **Decision:** Prototype Query inside the existing Event Editor layout before production integration. Use a structured Query value in the prototype with language, optional custom language name and multiline literal text; keep future Query Library and `/query` insertion documentation-only.
- **Rationale:** The analyst can review the editing and read-mode workflow without changing durable domain data. A structured value preserves language and text semantics and avoids silently coercing query content into ordinary strings.
- **Compatibility concerns:** Production integration must extend `DataType`, validation, property definitions, templates, duplication, search, backup/restore, undo/redo and Analysis insertion deliberately. Query is not eligible for IOC marking as a whole; query text is untrusted literal content and must never execute or connect to an external SIEM.
- **Prototype:** `/tmp/soc-investigator-query-prototype/`; no production source, dependency, schema or deferred F003 stash was changed.
- **Status:** Prototype ready; awaiting explicit user design approval.

## F025-002 — Embed Query values in existing property records

- **Context:** Stage 1 requires a dedicated Query data type while preserving existing persistence, backups, revisions, undo/redo and case isolation.
- **Decision:** Add `query` to `DataType` and store a JSON-safe `{ language, customLanguage, text }` value in the existing `PropertyInstance.value`; keep `null` as the empty draft state. No database schema or repository subsystem is introduced.
- **Rationale:** Existing node validation, graph patches, backup/restore, duplication, deletion and revision locking already operate on complete property records. Embedding the value gives stable property IDs and automatic case ownership with the smallest compatibility surface.
- **Compatibility safeguards:** Query values are validated as supported languages, bounded custom names and bounded nonempty text; Query cannot be an observation or IOC. Search renders name/language/text, pivot and `@` autocomplete exclude Query values, extraction cannot create Query values, and `/event` renders language plus literal text without live references.
- **Trade-off:** Existing scalar consumers required explicit display handling; they now use structured-value helpers rather than `String(object)`. A future `/query` command can consume the same structured snapshot without changing this representation.
- **Status:** Implemented; awaiting practical acceptance.

## F025-003 — Stage 2 Global Query Library prototype boundary

- **Context:** Stage 1 production Query integration is engineering-verified, but the user deferred practical acceptance until the complete Query System is available. Dependent Stage 2 design work is authorized without accepting Stage 1.
- **Decision:** Prototype a global, case-independent Query Library as a two-pane local UI. Reuse the Stage 1 `{ language, customLanguage, text }` value shape and add library metadata for name, description, category and tags. Keep library records separate from case properties; future exchange actions remain out of scope.
- **Prototype:** `/tmp/soc-investigator-query-library-prototype/`. It uses synthetic records, localStorage only, and no production source, schema or dependency changes.
- **Storage recommendation:** Production should add a dedicated versioned library record/store rather than embedding queries in cases. Validate IDs, names, supported/custom languages, bounded descriptions/tags and bounded literal text at the command/repository boundary. Store independent snapshots when future exchange is added.
- **Backup/migration recommendation:** Include the global library in an explicitly versioned backup section, preserve unknown sections on restore where possible, and provide a one-time migration only if an earlier prototype format is ever persisted. Do not infer global queries from case-owned Query properties or silently overwrite name collisions.
- **Security:** Query text is untrusted literal content; never execute, translate or send it to external services.
- **Status:** Prototype approved; production implementation recorded under F025-004. Stage 3 and library-to-event exchange are not authorized.

## F025-004 — Dedicated versioned global Query Library store

- **Context:** The approved Stage 2 prototype needs durable records independent of investigation cases while preserving the existing Dexie, command and backup boundaries.
- **Decision:** Add an additive Dexie v5 `queryLibrary` store and a `QueryLibraryRecord` containing stable metadata, a revision, embedded Stage 1 `QueryValue`, description, category and unique tags. Expose it through the existing workspace/repository command path; do not create a parallel persistence subsystem.
- **Concurrency:** Updates and deletes require the stored record revision. The existing exclusive workspace lock remains the normal tab boundary, while the revision check rejects stale drafts rather than silently overwriting them.
- **Backup:** Version 5 includes `queryLibrary` and validates it before the existing atomic restore transaction. Versions 1–4 remain readable and preserve the current library when they lack the optional section; a version-5 restore explicitly replaces it.
- **Migration:** Dexie migration v5 only creates the new store. It does not infer records from case properties, rewrite cases or touch dormant F003 data.
- **Status:** Implemented and engineering-verified; practical acceptance deferred until the complete Query System.

## F025-005 — Prototype library exchange as independent snapshots

- **Context:** Stage 3 needs to connect case-owned Query properties with the global Query Library without introducing live references or coupling the two collections.
- **Decision:** Prototype Save to Library at the existing Query property row and Insert from Library at the existing property-creation controls. Both flows use explicit dialogs, searchable selection and literal previews; each direction copies `{ language, customLanguage, text }` plus the relevant editable metadata into a new local snapshot.
- **Rationale:** This keeps the analyst in the Event Editor, makes the exchange direction explicit and gives cancellation a clear no-op boundary before production commands and revision checks are designed.
- **Production questions:** Integration must route save/insert through existing workspace/repository commands, require the global record revision where a library record is edited or deleted, preserve event graph undo/redo for inserted properties, respect active-case isolation and retain failure feedback without partially mutating either collection.
- **Boundary:** The prototype has no durable store, synchronized references, database migration, new dependency or production source change. `/query` insertion remains Stage 4.
- **Status:** Prototype implemented; awaiting explicit design approval.

## F025-006 — Route Stage 3 exchange through existing commands and graph patches

- **Context:** The approved exchange design needs to move literal Query snapshots between case-owned properties and the global library without coupling their lifecycles.
- **Decision:** Reuse `QueryLibraryDialog` and `QueryLibraryPicker` from the Event Editor. Save calls the existing `workspace.query(..., 'create')` command only; insert creates a fresh `PropertyInstance` and calls `graph.property` so event revision checks, persistence and graph undo/redo remain authoritative.
- **Consistency:** The picker uses the current workspace library collection. If the selected record disappears while the dialog is open, insertion is disabled. If it changes, the current record is previewed and cloned at confirmation. Source event properties and library records are never updated as a side effect of the opposite operation.
- **Trade-offs:** No provenance or synchronized-reference model is introduced. Save is intentionally outside event undo/redo because it is a global-library operation; insert is part of event history because it changes the active case. The existing workspace command reports repository failures without closing the form.
- **Boundary:** No database schema, dependency, store, external service or Stage 4 `/query` insertion was added. Practical acceptance remains deferred for all Query System stages.
- **Status:** Implemented and engineering-verified; rendered browser verification remains blocked by the known Chromium startup restriction.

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


## ADW-009 cloud adaptation

Approved cloud batches use existing state/workflow/commit helpers. Website verification uses playwright.website.config.ts and website-tests; extension tests remain separate. Cloud telemetry is optional and stale measurements are advisory only. See SYSTEM.md for sequential execution, delegated UI design, recovery and acceptance policy.

## BATCH-001-01 — Query insertion snapshots

- **Decision:** Reuse the native BlockNote slash-command path and derive a
  transient `/query` index from the active case snapshot plus the current global
  Query Library collection. Search matches name, language, literal text and
  source metadata; selected records remain independent snapshots.
- **Output:** Query only emits a native code block. Name and query prefixes it
  with the record name. Detailed includes name, language and source context
  before the same literal code block. Unsupported languages retain their
  metadata and literal text without execution or translation.
- **Verification:** `npm run lint`, focused insertion tests (5), full Vitest
  suite (88), TypeScript and production build passed. Browser automation remains
  blocked by the known Chromium SUID sandbox configuration; manual acceptance is
  still pending.

## BATCH-001-04 — Timeline insertion boundary

- **Decision:** Reuse `domain/timeline.ts` to derive a sorted transient index and
  expose `/timeline` in both document editors. Insertions are editable snapshots
  with UTC timestamps, event names/types and optional occurrence counts; event
  properties and observations are intentionally excluded.
- **Status:** Implementation in progress. B001-02 is blocked pending a safe
  standalone IOC persistence boundary rather than an unsafe partial model.

## BATCH-001-05 — Native image storage

- **Decision:** Enable BlockNote's installed native image block and route its
  upload callback through `Graph.attach`. Persist only `attachment:<id>` in the
  document; resolve it through the existing attachment repository to a local
  blob URL on render. This preserves case ownership, backup, revision checks,
  undo/redo and offline operation without adding a media subsystem.
- **Verification:** Full unit suite (90 tests), TypeScript and production build
  pass. Native browser acceptance remains pending.

## BATCH-001-02 — Standalone IOC architecture

- **Design:** Add a case-owned `StandaloneIndicator` record collection with
  stable identity, normalized data type/value, optional description/source,
  timestamps and revision. Keep it separate from event `PropertyInstance.ioc`
  markers; output grouping joins normalized pairs only at projection time and
  retains both source kinds.
- **Persistence:** Add a Dexie store and repository methods under the existing
  case revision transaction boundary. Include records in `CaseSnapshot`, backup
  format/version validation and case deletion cleanup. Graph patches carry
  standalone indicator changes so undo/redo and stale revision checks remain
  identical to event mutations.
- **Safety:** Case ownership is validated at every boundary. Event deletion
  never deletes standalone records; standalone deletion never clears event IOC
  markers. Normalization is type-aware and cannot merge unlike data types.
- **Status:** Architecture designed; implementation is the next recovery action.

## BATCH-001-06 — Missing telemetry markers

- **Decision:** Keep evidence gaps as a separate case-owned marker collection,
  rather than masquerading as events. This preserves event counts, timeline,
  IOC and event-only insertion semantics.
- **Persistence:** Store markers in the case record and carry changes through
  existing graph patches. Relationships accept marker IDs only after case
  ownership validation; case revision, backup and undo/redo remain shared.
- **UI:** Reuse the canvas context menu and React Flow handles. Render amber
  dashed cards with a compact required form; no automatic gap detection or
  management page is introduced.

## BATCH-001-07 — Shared workspace panel

- **Decision:** Convert the existing Presentation rail in place instead of
  introducing another floating window or page. A shared tab strip keeps the
  canvas, minimap, controls and Presentation selections stable.
- **Interaction:** The active tab collapses the rail; inactive tabs replace the
  content. Vertical labels remain available when collapsed and the existing
  scroll container is retained.

## BATCH-001-08 — MITRE event mapping

- **Catalogue:** Filter the official MITRE STIX bundle to Enterprise ATT&amp;CK
  20.1, retaining technique/tactic IDs, names and sub-technique flags. The
  bundle records CC BY 4.0 and MITRE attribution; no synthetic techniques are
  introduced.
- **Identity:** Persist case-owned mappings keyed by event, tactic and
  technique. A sub-technique remains independent from its parent and mapping a
  technique under one tactic does not assign other tactics.
- **Safety:** Graph patches enforce event ownership, duplicate identity checks,
  revision protection and undo/redo. Event deletion removes its mappings in the
  same patch.

## BATCH-001-09/10 — MITRE visualization and insertion

- **Projection:** Derive panel groups and counts from persisted mappings at
  render time; do not infer severity, confidence or coverage.
- **Insertion:** `/mitre` inserts editable document snapshots and never changes
  event mappings. Text, Inline and Table formats retain tactic-specific meaning.

## BATCH-001-11 — Combined verification

- **Verification boundary:** Treat the full Vitest/lint/production+development
  build run as engineering evidence. Keep website/extension Playwright and
  manual Brave acceptance separate; the website attempt stopped at the existing
  Vite command lock before browser startup.


## B001-02-UI — Standalone indicators share case graph and source grouping

- **Context:** Standalone indicators must coexist with event-derived IOCs while preserving case isolation, revisions, history, backup and existing event markers.
- **Decision:** Keep standalone data on the existing case record and use the existing Graph patch path. Group event and standalone sources by normalized type/value in the IOC collection, but retain distinct source rows and standalone-only edit/delete actions.
- **Rationale:** Reuses the durable case transaction and source graph without introducing a parallel persistence path. Shared dialog/control primitives keep the form consistent with working application interfaces.
- **Verification boundary:** Native live UI interaction and engineering checks are recorded in `HANDOVER.md`; automated website Playwright remains unexecuted because the existing Vite process lock prevented runner startup. User website acceptance remains pending.
- **Status:** Implemented; website acceptance pending.


## BATCH-001 quality correction — native slash discovery

- **Decision:** Use BlockNote's `SuggestionMenuController` for partial `/`
  discovery, built-in slash menu integration and keyboard navigation. Keep the
  existing project-specific insertion dialogs as command destinations.
- **Reason:** Manual acceptance found commands required full exact input and
  were undiscoverable. Native suggestion behavior is already part of the
  installed editor and avoids a parallel menu/trigger implementation.
- **Verification:** Native cloud UI showed `/eve` filtering to Insert event
  snapshot and Enter opened the existing event picker; lint, TypeScript, 97
  unit tests and production build passed. Automated Playwright remains blocked
  by the Chromium SUID sandbox configuration.

## BATCH-001 quality correction — IOC insertion

- **Decision:** Preserve separate event and standalone source identities in the
  insertion index and expose explicit source filters. Keep selection IDs
  stable across filtering, and preview literal output before insertion.
- **Output:** Optional source context is available for Text/Key-value/Table;
  text output remains a comma-separated editable snapshot. Bound the popover
  with internal scrolling so its insert action stays reachable.
- **Verification:** Native cloud UI showed mixed event and standalone rows,
  retained a selected standalone item after switching to its source filter,
  and wrapped a long value without horizontal overflow. Lint, TypeScript and
  focused insertion tests passed; Playwright remains sandbox-blocked.

## BATCH-001 quality correction — missing telemetry

- **Decision:** Persist an evidence gap's approved affected period using the
  existing `EventTime` domain: Unknown, Exact UTC, or Approximate UTC range.
  Render graph relationships touching markers as dashed. Keep markers on their
  current case-owned graph patch/history path.
- **Reason:** The old editor hard-coded every saved period to Unknown, and
  canvas relationship styling did not distinguish evidence-gap associations.
- **Verification:** Native cloud UI created a marker and observed it render
  immediately, then deleted and restored it with Undo. The edit dialog showed
  exact and approximate controls. The reported delayed-visibility defect did
  not reproduce in this runtime check. Website Playwright assertions were added
  but remain unexecuted because Chromium SUID sandbox setup blocks startup.
