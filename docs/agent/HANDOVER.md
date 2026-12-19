# SOC Investigator handover

## Product overview

SOC Investigator is a local-first cybersecurity investigation workbench designed to help analysts reconstruct, understand, organize and document security incidents.

The product supports two investigation workflows in the same workspace:

- Manual investigation: analysts create investigation events, enter properties, record observations, mark IOCs and establish relationships. Events can also be captured from supported SIEM interfaces.
- Automated investigation: analysts upload supported log files; records are processed into editable investigation nodes and an initial timestamp-based timeline. Analysts can review, correct, rearrange, aggregate and connect generated events.

Automation assists with repetitive organization. Interpretation, relationships, hypotheses, IOC decisions and final conclusions remain under analyst control.

The target user is an analyst who needs controlled, auditable investigation notes and relationships while keeping investigation data in the local browser workspace. The product principles are local only operation, analyst controlled data entry, case isolation, durable local persistence, validation at boundaries, revision conflict protection and explicit handling of unsaved changes.

The product is not intended to become a SIEM. It is not a general-purpose log index/search engine, query-language system, raw-log filtering system, dedicated time-range filtering system, real-time collector, continuous monitoring platform, automated detection-rule engine, automatic malicious-event classifier, automatic incident-conclusion system or complete automated report writer. Log processing exists to generate editable investigation events and assist timeline reconstruction. It does not send investigation data to external services.

The implementation uses React 19, TypeScript, Vite, native MV3 packaging, Zustand, Dexie, React Flow, Tailwind CSS, Lucide icons, Vitest and Oxlint. The main persistence path is IndexedDB through Dexie with an exclusive Web Lock around the writable workspace.

## How to navigate the code

Start with [SYSTEM.md](SYSTEM.md), then use [CODEBASE_MAP.md](CODEBASE_MAP.md), [FEATURE_MAP.md](FEATURE_MAP.md), [UI_MAP.md](UI_MAP.md), and this handover before opening source files. Read [UI_STANDARDS.md](UI_STANDARDS.md) for UI work and [DECISIONS.md](DECISIONS.md) for durable choices. Use the maps to select only the relevant source area. `src/main.tsx` starts the application, `src/app/bootstrap.ts` wires the workspace, `src/application/workspace.ts` owns session and page state, `src/application/graph.ts` mediates case mutations, and `src/persistence/repositories.ts` is the durable repository boundary.

The application shell and sidebar are in `src/App.tsx`. Domain structures and validation are in `src/domain/`. Case and canvas features are in `src/features/`. IndexedDB schema and repositories are in `src/persistence/`. Browser file and lock adapters are in `src/platform/`.

## Feature tracking

| ID | Feature | Requirements and current state | Status |
| --- | --- | --- | --- |
| NAV-001 | Navigation investigation | Trace startup, tab switching, disabled conditions, active-case state, IndexedDB, Web Locks, recovery and source/build differences. Make ordinary disabled states visible and recoverable. | Implemented and verified. The shell explains temporary gates. Graph conflicts have confirmed reload recovery. Brave manual verification remains pending. |
| NAV-002 | Graph conflict recovery | Offer a simple action that explicitly confirms discarding unsaved conflicted edits, reloads the active case from durable storage, and restores navigation without bypassing locking or revision checks. | Implemented and verified by focused tests. UI confirmation and manual Brave flow remain to be checked. |
| DOC-001 | Source navigation maps | Create comprehensive codebase, feature and UI maps for future coding agents using current `src/` behavior. | Implemented. The three maps are modified in the working tree. |
| NET-001 | Network property library | Add the requested addressing, transport, traffic, connection, HTTP, DNS, TLS, packet capture, firewall and IDS/IPS properties. Reuse compatible definitions, validate generated records and leave IOC marking to analysts. | Implemented and verified. Forty two definitions are present after initialization. |
| NET-002 | Built-in network templates | Add Network Connection, Network Flow, DNS Query, HTTP Request, TLS Connection, Firewall Event, Packet Observation and IDS/IPS Alert with relevant reusable fields. Avoid duplicate names and preserve customized templates. | Implemented and verified. Eight templates are reconciled idempotently. |
| NET-003 | Existing-installation compatibility | Reconcile missing network records inside the locked persistence bootstrap. Reuse compatible name and type definitions, validate generated records, preserve user records, register built-in event types, and repair malformed IDs from the earlier failed seed while updating references transactionally. | Implemented and verified by persistence tests. Behavior on unusual manually corrupted records outside known built-ins is not covered. |
| BACK-001 | Local backup and restore | Export and restore validated workspace data, including attachments, event types and legacy evidence references, with size and ownership limits. | Implemented. Existing automated coverage passes. |
| CASE-001 | Case and canvas workflow | Create, edit, delete, resume and open cases. Add, edit, connect, copy, duplicate and remove visual investigation events with queued durable graph writes and undo/redo. | Implemented. Existing automated coverage passes. |
| LIB-001 | Property and template editing | Search, create, edit and delete property definitions and node templates through the existing library UI. | Implemented. Built-in network records use this existing UI and remain editable when their names do not collide with an existing template. |
| ATT-001 | Local attachments | Add, preview, download, describe and remove case or node attachments, including graph history and backup content. | Implemented. Browser behavior still needs manual acceptance in the extension. |
| EXT-001 | Payload extraction and timestamps | Parse supported JSON, XML and text payload forms into validated fields. Edit event timestamps with timezone handling. | Implemented. Runtime and browser compatibility are covered only by existing automated checks and need normal UI acceptance. |

### Requested future features

These are approved requirements, not claims of implementation. Status remains requested unless the implemented feature records above establish otherwise.

| ID | Feature | Requested capability and known boundary | Status |
| --- | --- | --- | --- |
| F-001 | Presentation window | Expanded readable event view for properties, observations, IOCs and attachments; exact layout undecided. | Implemented and accepted after practical UI review. |
| F-002 | Event count and occurrence time range | Represent repeated activity with occurrence count, first/last timestamps; manual entry and derived duration. Individual occurrence storage and automatic aggregation remain out of scope. | Implemented and verified. Manual Brave acceptance remains pending. |
| F-004 | Timeline tab | Derived chronological and activity-range views over existing case nodes, including timezone grouping, incomplete timestamps and compact summary. | Implemented and verified. Manual Brave acceptance remains pending. |

Developer Tools are development infrastructure, not an end-user feature. `npm run build:dev` produces `dist-dev/` with synthetic SSH brute-force, phishing and incomplete telemetry generators; `npm run build` produces production output without the Developer Tools UI or scenario bundle.
| F-003 | Event tree collapse | Collapse/expand connected event groups without losing nodes or relationships. | Requested |
| F-004 | Timeline tab | Dedicated chronological event view accounting for individual events and aggregated occurrences. | Requested |
| F-005 | MITRE ATT&CK mapping | Manually associate events with techniques/sub-techniques; no automatic malicious classification. | Requested |
| F-006 | IOC report section generation | Generate, copy and export formatted IOC sections from marked properties. | Requested |
| F-007 | Observation report section generation | Generate, copy and export formatted observation sections. | Requested |
| F-008 | Timeline report section generation | Generate, copy and export timeline sections with relevant event data; sections are not complete automatic reports and formats remain undecided. | Requested |
| F-009 | QRadar event capture | Capture supported QRadar event information into editable nodes with populated properties; integration design undecided. | Requested |
| F-010 | Log import and processing | Upload supported logs, convert records to nodes, extract properties/timestamps and preserve originals; not a general-purpose log engine. Formats/rules undecided. | Requested |
| F-011 | Automatic timeline generation | Create an editable initial chronology from imported timestamps; proximity must not imply causality. | Requested |
| F-012 | Event aggregation | Analyst-controlled consolidation of repeated activity with count/range; automated proposals preserve occurrences; criteria/review undecided. | Requested |
| F-013 | Entity pivoting | Find nodes containing matching IPs, usernames, hostnames or hashes; operates on nodes, not raw-log search. | Implemented and verified by focused tests; manual Brave acceptance pending. |
| F-014 | Canvas search | Search for and locate existing investigation nodes. | Implemented and verified by focused tests; manual Brave acceptance pending. |
| F-015 | Relationship confidence | Add confidence distinguishing confirmed, suspected or uncertain relationships; exact states/visuals undecided. | Requested |
| F-016 | Case-level investigation notebook | Independent case notes for hypotheses, leads and thoughts; optional event references/structure undecided. | Requested |
| F-017 | Investigation activity statistics | Time-based activity visualization from nodes, distinguishing node count from occurrence count; not a SIEM dashboard and must not invent distributions. | Requested |
| F-018 | Raw event preservation | Preserve original imported or captured records for parsed-property verification. | Requested |
| F-019 | Event provenance | Record manual, log-import or QRadar origin and relevant source information. | Requested |
| F-020 | Case conclusion | Case-level verdict, reasoning and summary under analyst control. | Requested |
| F-021 | Automatic duplicate detection | Detect potential duplicate imported records using relevant fields and timestamps; preserve originals, do not equate different timestamps automatically, and do not silently discard records. | Requested |

No fixed roadmap was approved. Future priorities are decided by the user when new work is requested.

## Development rules

### Autonomous development system

The operating policy is in [SYSTEM.md](SYSTEM.md). Classify task depth before planning, use sequential reasoning perspectives for substantial work, preserve local-only analyst control, and distinguish engineering verification from user acceptance. Record material decisions in [DECISIONS.md](DECISIONS.md). ADW-004 established the documentation policy; ADW-005 now provides the usage and Git safeguards. Task-state automation remains future work.

### Engineering controls

The usage correction reads token_count metadata, separates latest-request occupancy from cumulative totals, and remains advisory when capacity or measurements are missing or stale.

The commit helper checks the worktree immediately before committing, but a final filesystem/commit TOCTOU race cannot be eliminated in this single-agent workflow and remains an accepted limitation.

ADW-006 adds `scripts/agent-state.sh` and `TASK_STATE.json` for approved task records, compact active checkpoints, requirement traceability, guarded lifecycle transitions and read-only recovery diagnostics. Historical session detail remains here; active state does not duplicate the navigation maps.

ADW-005 adds `scripts/agent-usage.sh` for read-only JSON or human-readable usage snapshots and `scripts/agent-commit.sh` for explicitly authorized, baseline-checked local commits. `scripts/test-agent-tools.sh` exercises synthetic session data and isolated temporary Git repositories. The usage report is advisory and may show unknown context or stale values. The commit helper's dry-run is the default; it preserves unrelated unstaged changes, rejects pre-staged changes, verifies only the explicit file list, and never pushes or rewrites history.

### Approved architectural directions

- ARCH-001: typed, validated, case-owned auxiliary records — implemented for F-001 presentation selections.
- ARCH-002: revision-aware atomic related-record mutations, reference cleanup and undo/redo — implemented for presentation selections through `GraphPatch`.
- ARCH-003: typed relationship endpoints for future groups — approved, pending.
- ARCH-004: derived graph projection for future groups and summary edges — approved, pending.

- Read this handover and the three navigation maps at the start of a new session.
- Use the maps to locate relevant source files and understand responsibilities before reading code.
- Inspect relevant source files before changing them and avoid repository wide exploration.
- Reuse existing architecture, functionality and components.
- Preserve existing user data and functionality.
- Validate generated definitions, templates, backup records and other persisted data with the existing domain validators.
- Add or update focused tests when functionality changes. Do not weaken tests to hide defects.
- Avoid new dependencies, unrelated refactoring and unrequested features.
- Follow applicable repository instructions.
- Do not stage or commit changes without user approval.
- When application behavior changes, update the affected sections of the three navigation maps.
- Documentation maintenance is part of completing every development task: read this handover and all three maps at session start, document explicitly requested work even before implementation, preserve approved decisions, update statuses, distinguish requested from implemented behavior, record unresolved decisions without inventing requirements, and update each affected map when source, functionality or UI changes.
- Agent suggestions are not approved requirements without user acceptance. There is no fixed roadmap, version assignment, deadline or implementation order; the user sets priorities.

## Documentation maintenance

### Browser testing foundation

`browser-tests/fixtures.ts` launches `dist-dev` in a temporary persistent Chromium context with the sandbox enabled, discovers and validates the MV3 service-worker extension ID, exposes it as a typed fixture, waits for meaningful application controls, captures screenshots and removes the profile in `finally`. The first browser run incorrectly attempted to pass that ID through an HTML data attribute before navigation; the attribute was necessarily absent. Cycle 2 classified the next failure as an ambiguous global status locator: persistence and Developer Tools each expose `role=status`, and scenario generation navigates away before its transient success message is durable. The test now synchronizes on the synthetic case breadcrumb, six rendered nodes and the scoped top-bar persistence status. The next failure classified a persistence-model mismatch: generated cases persist but are not automatically selected on reload, so the test reopens the persisted synthetic case from the dashboard before asserting its nodes. Cycle 3 verified broad search (6), title-specific search (1), no-match search (0), and pivot (4). Three approved elevated browser runs passed; screenshots were visually inspected with no clipping or overlap observed in the Search/Pivot and details states. Run `npm run test:browser` from a normal terminal or an approved elevated session; the restricted Codex sandbox may not be able to start Chromium. Reports and screenshots are written under ignored `test-results/`.

`CODEBASE_MAP.md` records every source path, responsibility, exported symbol and important relationship. Add entries for new files and update entries when responsibilities change.

`FEATURE_MAP.md` records current capabilities, responsible symbols, dependencies, limitations and feature status. Record user requested features even before implementation begins.

`UI_MAP.md` records screens, tabs, panels, dialogs, controls, event handlers, state changes and availability conditions.

This document records product context, user requested features, important session history, issues and the current checkpoint. Keep it compact and cross reference the maps instead of copying their source descriptions.

## ADW-004 recovery checkpoint (2026-12-18)

- **Task and scope:** ADW-004; establish permanent agent instructions and documentation only.
- **Stage:** Documentation complete; final diff review and verification completed.
- **Completed work:** Added the operating system, UI standards and decision log; routed `AGENTS.md` and this handover to them.
- **Modified files:** `AGENTS.md`, `docs/agent/SYSTEM.md`, `docs/agent/UI_STANDARDS.md`, `docs/agent/DECISIONS.md`, `docs/agent/HANDOVER.md`.
- **Remaining work:** None for ADW-004. No application work was authorized.
- **Last stable checkpoint:** `930bf75` before ADW-004 changes.

## Session development history

### Session: F-020 Analyst Conclusion implementation (2026-12-18)

- **Task and scope:** F-020; implement the approved structured Option B analyst conclusion and stop before commit pending practical acceptance.
- **Architecture:** The optional, validated `AnalystConclusion` is embedded in `InvestigationCase`; older cases load an empty default. `GraphPatch` carries conclusion edits so existing revision checks, workspace locking, autosave and undo/redo remain authoritative. No Dexie migration or new store was introduced.
- **UI:** Revised the placement into the existing case listing and separate case action dialog. Cards show a compact verdict and truncated summary/reasoning preview; `ConclusionDialog` opened from the three-dot or right-click menu provides the complete editable conclusion, copy actions and TXT export. `CaseDialog` is metadata-only and no dedicated navigation tab remains.
- **Compatibility:** Existing backup/restore serializes the embedded case field; legacy cases/backups remain valid. Dormant F003 Dexie v4 group compatibility was not changed; both F003 stashes remain preserved and F003 remains deferred.
- **Verification:** Focused conclusion, graph, persistence and workspace case-management tests were added. 14 test files/71 tests, lint, TypeScript, production/development builds, `git diff --check`, and task-state validation passed. Builds retain the existing non-blocking React compiler module-directive warning.
- **Acceptance:** User practically reviewed and accepted the current Analyst Conclusion implementation. This is recorded at feature level only; no individual manual scenario result is being inferred. F020 is ready for its scoped authorized commit.

### Session: F-023 Investigation Checklist implementation (2026-12-19)

- **Task and scope:** F-023; implement the approved compact, case-specific checklist on the investigation canvas and stop before commit pending practical acceptance.
- **Architecture:** Checklist tasks are an optional validated ordered array embedded in `InvestigationCase`, normalized to empty for older cases and changed through `GraphPatch`/`Graph.checklist`. No Dexie schema or new persistence subsystem was added; existing revision checks, locking, autosave, undo/redo, backup/restore and case deletion flows remain authoritative.
- **UI:** `Canvas` adds an initially closed `Checklist` toolbar button with completed/total count. `ChecklistPanel` is external workspace chrome positioned below the toolbar, internally scrollable, with title/note editing, completion, reorder, deletion and quick creation. Scoped propagation guards and `nodrag`/`nopan`/`nowheel` preserve React Flow interactions; Search/Pivot coexistence and narrow layout are covered by Canvas CSS.
- **Correction:** Practical review found the Add task row collapsed because global `aside button` rules applied to the checklist `<aside>`. Navigation markup now uses `.workspace-sidebar`; navigation selectors are scoped to that class, while the checklist has explicit border-box sizing, flexible input sizing, compact action sizing and containment assertions. Search/Pivot/Presentation overrides were retained.
- **Skill application:** The frontend-design skill guided the compact monochrome panel, hierarchy, spacing, states and responsive overflow. React Flow guidance was applied by keeping the panel outside the graph and isolating graph gestures with the documented interaction classes.
- **Verification:** 14 test files/73 tests, lint, TypeScript, production/development builds, diff check and task-state validation passed. The focused local Playwright suite passed Search/Pivot/reload, Presentation Window narrow layout and Checklist containment/task creation. The first restricted-sandbox browser attempt failed with Chromium `SIGTRAP`; the elevated local run passed. Cloud browser inspection remains unavailable and is not treated as local rendered evidence.
- **Acceptance:** Pending practical user acceptance; engineering verification is not treated as acceptance. F003 remains deferred, both original stashes remain preserved, and dormant groups compatibility is unchanged.
- **Future inventory:** Playbook templates/import-export, conditional instructions, event linking, automatic task generation and related playbook features remain explicitly unimplemented and unauthorized in `docs/FEATURES.md`.

Each session entry records its identifier/date, changes, architectural decisions, issues, confirmed causes, corrections, verification and pending work. Future agents should append or update a session entry without rewriting historical entries unnecessarily.

### Session: navigation reliability investigation and recovery (date not recorded)

The navigation path was traced through `main.tsx`, `App.tsx`, `workspace.ts`, `graph.ts`, Dexie repositories and the Web Lock adapter. Navigation calls `workspace.navigate` or `workspace.visit`, and both are gated by repository readiness, command state, graph feedback and conflicts. Case output tabs also require an active case.

The confirmed weakness was that graph revision conflicts disabled navigation and had no recovery action because graph retry deliberately refuses conflicts. The correction added `workspace.reloadActive`, which reloads the active case under the current locked repository session. The canvas asks for confirmation before discarding conflicted in memory edits. The shell also displays simple reasons for temporary navigation gates. Startup lock guidance was made clearer.

The change preserved the existing lock, revision checks, queued graph writes and before unload protections. Tests cover conflict reload and restored navigation. The application was built successfully after the change.

### Session: network properties and templates regression (date not recorded)

The first network implementation added `src/domain/networkBuiltins.ts`, but initially expanded the fresh Dexie seed and also called a new required `ensureBuiltins()` method from `workspace.start()`.

The malformed seed changed the original seven property IDs from valid UUIDs to 38 character strings. Backup export then failed in `validatePropertyDefinition`. The startup call also coupled application initialization to the new repository method and caused workspace startup failures in the existing test path. Tests still expecting seven definitions or no templates produced additional failures after the feature itself was corrected.

The final architecture keeps the original seven IDs in `src/persistence/db.ts` and performs one locked reconciliation in `withInvestigationPersistence` inside `src/persistence/repositories.ts`. It adds missing network definitions and templates transactionally, validates each generated definition and template, resolves template fields using the expected built-in name and data type, registers their event types, skips an existing normalized template name, and preserves user records. Known malformed IDs from the earlier failed seed are replaced and references in nodes and templates are updated in the same transaction.

The affected persistence and workspace tests were updated to assert the expanded library and built-ins while preserving deletion, snapshot isolation and persistence behavior. A focused persistence test covers valid IDs, repeated initialization, template count and URL type compatibility.

## Historical implementation checkpoints

### Session: F-002 regression coverage (2026-12-16)

Added focused domain, backup and persistence regressions for occurrence defaults, repeated/unknown counts, invalid counts, timestamp ordering, incomplete timestamps, duration, legacy backup normalization, persistence reload and duplicate reset behavior. Corrected backup parsing to return normalized single-occurrence defaults for older nodes, and made graph edits to count 1 clear last-occurrence data. `git diff --check`, `npm run lint`, and `npm run check` pass: 8 files and 50 tests. The existing non-blocking Vite React compiler directive warning remains. Undo/redo and workspace backup flows retain coverage through existing application tests; manual Brave acceptance remains pending.

### Session: F-002 occurrence editor layout (2026-12-16)

The occurrence count input competed horizontally with the event-time label and control. `NodeEditor.tsx` now groups occurrence fields with labels above controls; `Canvas.css` provides a balanced responsive grid, consistent spacing, overflow-safe timestamp buttons and narrow-editor stacking. `UI_MAP.md` records the layout behavior. `git diff --check`, `npm run lint`, and `npm run check` pass: 8 files and 50 tests; the existing non-blocking Vite React compiler directive warning remains. Manual Brave visual acceptance is pending.

### Session: F-004 timeline (2026-12-16)

Added `domain/timeline.ts`, `features/Timeline.tsx`, the case-dependent sidebar tab, and focused derivation tests. The timeline is read-only derived state over existing nodes with timezone grouping, deterministic ordering, incomplete timestamp handling and activity rows. Final verification: 9 test files, 52 tests; lint is clean and the build retains the existing non-blocking React compiler directive warning. Manual Brave acceptance remains pending.

### Session: developer tools (2026-12-17)

Added development-only scenario definitions/builders, generation UI, repository-mediated workspace generation with partial-failure cleanup, separate `build:dev`/`dist-dev` output and production-build exclusion. Added focused scenario validation tests. Production build and development build succeeded; lint/test/check passed before generated output inspection. `npm audit --audit-level=high` was blocked by registry DNS (`EAI_AGAIN`), not by a reported dependency vulnerability. Manual Brave acceptance remains pending.

### Session: workspace flicker and scenario layout (2026-12-17)

Root cause: `App` inserted and removed a normal-flow `.navigation-message` for transient `saving`, changing `<main>` content height and resizing the canvas. The canvas was not remounted because its case key remained stable. Saving feedback remains in the top-bar status indicator; the transient content-row saving message was removed. Synthetic scenario grid spacing increased from 260×180 to 360×260 so 308px event cards no longer overlap. Both fixes are shared by production and development builds.

### Session: F-013/F-014 search and pivot (2026-12-17)

Added case-scoped exact pivoting and case-insensitive partial canvas search through shared derived utilities and a non-modal side panel. Property values expose Pivot/Copy actions; results focus existing canvas editors. Added focused domain tests. Production behavior remains persistence-free and developer scenarios remain build-isolated. Manual Brave acceptance remains pending.

Focused acceptance review: existing scenarios initially lacked searchable properties, so `src/devtools/scenarios.ts` was extended with synthetic shared IPs, usernames, near-match IPs and observations. Tests cover exact cross-property matching, near-match rejection, observation search, duplicate event results, empty queries and case isolation. Browser interaction verification was unavailable in this environment; context-menu placement/dismissal, live result updates, focus behavior and autosave stability remain manual checks.

### Session: ARCH-001/ARCH-002 through F-001 data foundation (2026-12-17)

Added `PresentationSelection` as a validated case-owned auxiliary record. Extended `CaseSnapshot`, `GraphPatch`, graph projection/inverse history, repository commits, cleanup on node/property deletion, Dexie schema version 3, and backup format version 3. Existing node/relationship data is preserved; old cases/backups receive empty presentation defaults. F-001 is partial: persistence and mutation foundation is implemented, UI is intentionally deferred. ARCH-001 and ARCH-002 are complete for presentation selections; ARCH-003 typed relationship endpoints and ARCH-004 graph projection remain pending for F-003.

### Session: Phase 1 acceptance corrections (2026-12-18)

Backup validation now rejects orphan presentation records, mismatched record IDs and duplicate case selections before restore transactions begin. Added direct tests for v2→v3 migration defaults, property/event cleanup, history restoration, revision conflicts, case isolation/deletion and compound-operation rollback. Remaining limitation: failure injection is represented by invalid persisted presentation data rather than a synthetic storage I/O fault.

### Session: canvas usability corrections (2026-12-18)

`Canvas.tsx` now closes event editors on empty-pane clicks and opens or switches editors on node clicks while preserving editor-internal interaction and Search/Pivot state. `SearchPanel.tsx` and `Canvas.css` now use a compact left-side header, icon-sized close control, segmented mode switch, independently scrolling result list, nonduplicated property labels and narrow-width-safe spacing. Production and development checks passed; manual Brave verification remains pending.

IMP-009 follow-up: the remaining overlap was caused by the global `aside button` rule in `App.css` applying 46px fixed heights, margins, padding and nowrap behavior to Search/Pivot buttons and result cards. `Canvas.css` now explicitly resets those inherited values, gives the result list the remaining flex height, and uses content-driven wrapped cards. Manual browser inspection remains pending because browser rendering automation is unavailable.

The recorded network implementation session reported branch `main` at commit `aca4c96` and the following uncommitted paths. This is historical context, not the current Git state.

Current uncommitted paths are the three navigation maps, `src/domain/networkBuiltins.ts`, `src/persistence/repositories.ts`, `tests/application/workspace.test.ts`, and `tests/persistence/repositories.test.ts`. No changes were staged or committed. The `dist/` output was rebuilt by the verification command and may be ignored by Git.

Latest verification completed successfully.

- `npm run lint` passed with zero warnings and errors.
- `npm run check` passed.
- Eight test files passed with 46 tests.
- TypeScript compilation and Vite production build passed.
- Vite emitted a non blocking module directive warning from `react-compiler-runtime`.

Pending manual acceptance is loading the rebuilt extension in Brave, confirming all navigation tabs, checking the Property library and Node templates screens, reloading repeatedly to confirm no duplicates, creating an event from a network template, and confirming an existing user template or property remains intact.

Known limitations include the lack of browser automation in this workspace, no runtime verification of the extension page in Brave, and no broad repair mechanism for arbitrary user-created malformed records. The network repair handles the known malformed built-in definitions introduced by the earlier implementation.

The implementation status above is preserved. Pending work from the recorded session is limited to manual Brave acceptance. The approved future feature inventory above remains requested and unimplemented unless separately marked otherwise; no implementation order or roadmap is approved.

## Current checkpoint: ADW-004 (2026-12-18)

- **Task and scope:** ADW-004; establish permanent agent instructions and documentation only.
- **Stage:** Engineering verified; awaiting user acceptance of the documentation changes.

## ADW-008 recovery checkpoint (2026-12-18)

- **Task and scope:** ADW-008; F001 Presentation Window using the approved presentation data foundation.
- **Stage:** Implementation complete; review and engineering verification in progress.
- **Completed work:** Added the right-side Presentation Window, independent timeline/details selection controls, property/observation selection, live previews, context-menu actions, presentation scenario and focused scenario regression.
- **Modified files:** `src/features/canvas/PresentationWindow.tsx`, `src/features/canvas/PresentationWindow.css`, `src/features/canvas/Canvas.tsx`, `src/devtools/scenarios.ts`, `src/application/workspace.ts`, `tests/devtools/scenarios.test.ts`, and affected agent maps/state.
- **Decisions:** Reused `Graph.presentation` for all mutations; kept the existing Timeline tab complete and independent; unknown timestamps remain a separate preview section.
- **Verification:** lint, 12 Vitest files/64 tests, TypeScript, production build and `git diff --check` passed. The existing non-blocking React compiler directive warning remains.
- **At this checkpoint:** Manual Brave acceptance of panel persistence, collapse/reopen, context-menu actions, live editor updates, Search/Pivot coexistence, floating editors, backup/undo/redo and scenario workflow remained pending; the user later approved the corrected feature as recorded below.
- **Pilot measurements:** Start checkpoint `2026-12-18T17:20:27+05:30`; observed context 20.7% and five-hour usage 12%. End measurement `2026-12-18T17:27:39+05:30`; observed context 42.6% and five-hour usage 13%. Measurements are advisory. No user interruptions occurred. Review corrections: one ScenarioId integration compile error and one regression preserving the SSH scenario observation; both corrected. The restricted browser attempt failed before launch with Chromium `SIGTRAP`/permission denial; the approved elevated rerun passed 1/1. Workflow overhead was limited to that failed restricted browser attempt and the bounded correction pass.

## ADW-008 practical acceptance correction (2026-12-18)

- **Observed root cause:** `App.css` applies fixed dimensions, spacing and `white-space: nowrap` to every `aside button`. The Presentation Window initially relied on flex sizing and did not reset those inherited rules, so its event-name buttons retained `width: 100%` inside a row that also contained two selection controls. This caused overflow, oversized expand controls, misaligned header/actions and clipped text. The earlier Search/Pivot correction already demonstrated the required scoped reset pattern.
- **Correction:** `PresentationWindow.css` now resets inherited button dimensions/spacing, uses a four-column event row (`expand / flexible wrapped name / timeline / details`), assigns predictable 22px/28px control widths, constrains all nested content with `min-width: 0` and `box-sizing`, and gives the panel a single vertical scroll region. Long event text wraps on the text element; no horizontal overflow is used to mask layout errors.
- **Verification:** Added a browser regression that sets a 430px viewport and measures panel `scrollWidth`, header bounds, row/control rectangles, overlap, and text wrapping. Full browser suite passed 2/2; `dist-dev` rebuilt. Existing lint, Vitest, TypeScript, production build and diff checks remain passing. ADW-008 remains awaiting practical acceptance; no commit was made.

## ADW-008 acceptance and pilot results (2026-12-18)

- **Acceptance:** User approved the corrected Presentation Window after practical review. ADW-008 is accepted; no further F001 work is planned in this task.
- **Pilot result:** Functional implementation, bounded review correction, engineering verification, focused browser measurement and practical acceptance completed successfully. No user interruptions occurred during autonomous execution.
- **Workflow limitations:** The restricted browser environment initially terminated Chromium before launch; the elevated repository browser run passed. Visual refinement required one focused correction cycle and remained within the approved scope.
- **Visual experiment finding:** Actual rendered inspection was valuable for detecting hidden SVG relationship paths, weak group boundaries, missing handles, clipped text and over-designed navigation. For routine UI tasks, one lightweight design pass plus targeted rendered inspection is sufficient; multiple mockups are not necessary by default. The F003 mockups remain isolated artifacts under `/tmp/soc-ui-design-experiment/` and were not implemented.
- **Final status:** Engineering verified, practically accepted and locally committed using the controlled commit helper. No remote push. Do not start another feature in this task.
- **Completed work:** Added `SYSTEM.md`, `UI_STANDARDS.md` and `DECISIONS.md`; made `AGENTS.md` compact; routed this handover to the new documents.
- **Modified files:** `AGENTS.md`, `docs/agent/SYSTEM.md`, `docs/agent/UI_STANDARDS.md`, `docs/agent/DECISIONS.md`, `docs/agent/HANDOVER.md`.
- **Verification:** `git diff --check` passed; final diff reviewed. Documentation size is 5,514 words and 42,247 bytes across these five files.
- **Remaining work/blockers:** No blockers. User acceptance is separate from engineering verification. ADW-005 may implement the deferred usage/Git/task-state automation.
- **Last stable Git checkpoint:** `930bf75`; no commit was created.

## Current checkpoint: ADW-006 finalization (2026-12-18)

- **Task and scope:** ADW-006; persistent operational task state, traceability, recovery diagnostics and runtime-bound context monitoring only.
- **Status:** Accepted after explicit user acceptance and local commit authorization.
- **Completed work:** Added validated atomic task state and lifecycle transitions; requirement-specific traceability; expected-versus-unexpected recovery diagnostics; runtime `CODEX_SESSION_ID` selection with explicit selector overrides; autonomous identity enforcement; and focused regression coverage.
- **Verification:** `scripts/test-agent-tools.sh`, `scripts/test-agent-state.sh`, shell syntax checks, `scripts/agent-state.sh validate`, recovery diagnostics and `git diff --check` passed. Both regression suites were independently verified with `CODEX_SESSION_ID` and `CODEX_THREAD_ID` unset.
- **Limitations:** Historical checkpoints have no content snapshot, so recovery reports content comparison as unknown while still preserving path warnings. Usage measurements remain advisory.
- **Commit:** `feat: establish persistent agent task state and recovery`.

## Current checkpoint: ADW-007 implementation (2026-12-18)

- **Task and scope:** ADW-007; autonomous admission, resource gating, verification and recovery decisions over existing operational helpers only.
- **Stage:** In development; no commit or user acceptance yet.
- **Implementation:** Added `scripts/agent-workflow.sh` with admission, resource-stop/checkpoint decisions, verification-profile dispatch and recovery passthrough. Added controlled workflow fixtures covering progression, independent selection while another task awaits acceptance, dependency blocking, resource thresholds, identity failure, verification failure and recovery delegation.
- **Policy:** `SYSTEM.md` now defines adaptive seven-role execution, runtime resource gates, bounded correction cycles, acceptance separation and safe stopping.
- **Verification remaining:** Final tools-profile integration correction required before acceptance; user acceptance and explicit commit authorization remain separate.

## Current checkpoint: ADW-007 finalization (2026-12-18)

- **Status:** Engineering verified; conditional user acceptance and local commit authorization granted after correction.
- **Correction:** `agent-commit.sh` tools verification now syntax-checks and executes the workflow regression through `verification_failure`; the workflow test asserts this integration.
- **Verification:** Workflow, tool and state regression suites, shell syntax checks, state validation and `git diff --check` passed.
- **Commit scope:** `docs/agent/HANDOVER.md`, `docs/agent/SYSTEM.md`, `docs/agent/TASK_STATE.json`, `scripts/agent-commit.sh`, `scripts/agent-workflow.sh`, `scripts/test-agent-workflow.sh`.

## F003 Stage 1 product deferral (2026-12-18)

- **Decision:** Investigation Groups Stage 1 is deferred by product prioritization because its current practical value does not justify further development. This is not an engineering failure and is not user acceptance.
- **Preserved implementation:** The complete Stage 1 source, tests, maps, decisions and task trace are preserved in `stash@{0}` with message `F003 Stage 1 deferred implementation (baseline e1907a7)`. The original `F003 first implementation backup` remains in `stash@{1}`.
- **Baseline:** The working application source is back at accepted commit `e1907a7`.
- **Task state:** `F003-STAGE1` is recorded as blocked/deferred by product prioritization. Its approved requirements and architectural decisions remain traceable with deferred requirement status; it is not accepted or completed.
- **Database compatibility correction:** The accepted source now declares Dexie schema version 4 with the dormant `groups` store, without exposing group UI or graph functionality. Opaque group records are included in version 4 backup/restore, event deletion removes only the deleted member (or an empty group), and case deletion removes dormant groups. No IndexedDB data was inspected destructively, deleted, reset or downgraded.
- **Compatibility verification:** A focused regression opened a pre-existing v4 schema, preserved group records through backup, cleaned membership after event deletion and removed groups after case deletion. Full tests, lint, TypeScript and `dist-dev` build passed.
- **Resume boundary:** Do not restore either stash or resume F003 without renewed product prioritization. Do not begin Stage 2 or Investigation Groups work under another task.

## F023 and Chrome DevTools MCP compaction checkpoint (2026-12-19)

- **F023 state:** The complete F023 implementation remains uncommitted at baseline `27b3fc79f764ab2125ed0bd3e23d871f457e7c4c`. Practical testing confirmed checklist functionality; rendered visual refinement remains pending. Preserve the current source, tests, maps and documentation changes. Do not infer final acceptance or commit.
- **Preserved Git state:** Both F003 stashes remain intact: `1ca52443fd76b999c8b02cc85a2b88f9b275f080` (`F003 Stage 1 deferred implementation (baseline e1907a7)`) and `67c9628232bf966e0fc3ab9cac76776e071985cd` (`F003 first implementation backup`). F003 remains deferred and must not be restored or resumed without renewed prioritization.
- **MCP capability:** Chrome DevTools MCP `1.17.0` is installed and the headless synthetic-page capability tests succeeded for navigation, screenshot, DOM inspection, computed CSS inspection and JavaScript evaluation. The active tool surface exposes `install_extension`, `list_extensions` and `reload_extension`.
- **Confirmed MCP blockers:** Installing `/home/joyboy/Projects/soc-investigator/dist-dev` was rejected by the MCP workspace-root validator because the project path is outside configured roots. `list_extensions` then failed with the exact CDP error `Protocol error (Extensions.getExtensions): 'Extensions.getExtensions' wasn't found`. Therefore no extension ID, application page, F023 screenshot, rendered dimensions or reload result was obtained. Do not claim visual inspection from this experiment.
- **Supported integration direction:** MCP `1.17.0` documents `--workspace`/`--filesystemRoot` for allowed filesystem roots, `--browserUrl`, `--wsEndpoint` and `--autoConnect` for connecting to a debuggable Chrome, plus `--chromeArg` and `--ignoreDefaultChromeArg` when MCP launches Chrome. The proposed future approach is to reuse the isolated Playwright Chromium extension-loading infrastructure and expose a local CDP endpoint for a separate MCP connection. This remains unimplemented and requires a separately approved, focused verification.
- **Disk incident:** The reported disk-space problem is resolved: the root filesystem check showed approximately 20 GB available and 4.9 million free inodes. The original cause was not identified. No cleanup or deletion was performed.
- **Next safe action:** After compaction, continue only the approved F023 visual-refinement/acceptance work or a separately approved MCP integration experiment. Do not modify MCP configuration, source, dependencies or documentation as part of the integration experiment; do not commit or begin another feature.
- **Resource checkpoint:** `scripts/agent-usage.sh --json` reported advisory context usage 11.6% (29,939 / 258,400 tokens), five-hour allowance remaining 96%, and weekly allowance remaining 64% at `2026-12-18T21:26:20.323Z`.

## UI-first prototyping workflow decision (2026-12-19)

- **Decision:** Future substantial UI features must begin with an isolated interactive webpage prototype based on approved requirements and analyst workflow. Prototypes should reuse existing styles and layout conventions where practical, use realistic synthetic data and surrounding mock interactions, remain independent of persistence, real investigation data and domain mutations, be locally inspectable, and be refined through user feedback before explicit design approval and production integration.
- **Boundary:** This applies to substantial new interfaces, not minor UI corrections. It does not authorize a new framework, dependency or permanent prototype subsystem. Existing Playwright regression infrastructure remains in place.
- **MCP status:** Further Chrome DevTools MCP integration experiments are deferred until explicitly authorized. No MCP configuration, project source, F023 implementation or commit was changed by this decision.

## F023 approved design implementation checkpoint (2026-12-19)

- **Task and scope:** F-023; integrate the user-approved `/tmp/soc-investigator-f023-prototype/index.html` design into the existing production canvas. No new persistence model, dependency, MCP work or unrelated feature was introduced.
- **Implementation:** Extended `src/components/FloatingWindow.tsx` with reusable feature classes/body classes, initial bounds and close labels. `Canvas.tsx` now owns independent checklist-window and event-editor open/minimized/layer state, restores minimized windows through the conditional bottom dock, and keeps checklist content mounted while minimized. The event editor continues to use the existing Graph/NodeEditor flow.
- **Checklist:** Reworked `src/features/canvas/ChecklistPanel.tsx` for the approved window content: progress count/bar, title editing, expandable notes, completion, dedicated drag handle, before/after drop indicators, contextual actions, keyboard move-up/down controls, deletion, validation and quick creation. Durable edits still route through `Graph.checklist` with existing case isolation, revisions, autosave, undo/redo and backup behavior.
- **CSS and interaction:** `src/features/canvas/Canvas.css` scopes the checklist window/body, establishes border-box sizing, one internal scroll region, flexible controls, contained task menus, long-title wrapping and no horizontal overflow. React Flow interaction is isolated with `nodrag`, `nopan`, `nowheel` and local propagation guards. Navigation CSS remains scoped to `.workspace-sidebar`.
- **Documentation:** Updated `CODEBASE_MAP.md`, `UI_MAP.md`, `FEATURE_MAP.md`, `DECISIONS.md`, `UI_STANDARDS.md` and this handover with actual component/state/interaction boundaries. The UI-first prototype remains under `/tmp` as a design artifact, not a production dependency.
- **Verification:** `npm run lint` passed without warnings; `npm run test` passed 14 files/73 tests; TypeScript and production `npm run build` passed; `npm run build:dev` passed; the existing Playwright file passed 4/4 tests, including checklist containment/task creation and the new shared-window lifecycle, drag-reorder, resize, minimize/restore and close regression. The local rendered development extension screenshot `/tmp/f023-production-checklist.png` was visually inspected. Builds retain the pre-existing non-blocking React compiler module-directive warning.
- **Acceptance:** The user practically reviewed and approved the production F023 implementation. This records feature-level acceptance only and does not invent individual manual scenario results. F023 was committed locally as `5398b6e90ca1a26f71a47b8e9aa98909f2d467a1`.
- **Limitations:** Window geometry is session-local and resets on Canvas remount. Pointer task reordering uses native HTML drag events; keyboard move-up/down is provided through the contextual menu. Cloud Chrome DevTools MCP integration remains deferred. Both F003 stashes and dormant groups compatibility remain preserved.
- **Manual acceptance:** Open the development extension and generate the SSH brute-force synthetic scenario. Confirm the Checklist button starts closed, open it alongside an event editor, drag each header, resize from the lower-right corner, focus each window, minimize both independently, restore from the bottom dock, close them independently, and confirm edits remain while minimized. Add long-title tasks, expand notes, edit titles, complete tasks, use the More actions menu and keyboard-accessible Move up/Move down, drag the dedicated handle across insertion indicators, confirm ordering survives completion, check narrow-window containment/minimap/controls, reload the case and verify checklist persistence, then exercise existing event editing, canvas selection, panning, zooming, connections and undo/redo.
- **Next action:** No further F023 work. Begin only a separately approved new task; do not restore either F003 stash or resume Chrome DevTools MCP integration without explicit authorization.

## F024 BlockNote prototype checkpoint (2026-12-19)

- **Task and scope:** Evaluate an isolated BlockNote prototype for a unified case-owned Investigation Analysis workspace with independent Analysis and Rough Work documents. No production source, dependency, database or deferred F003 stash was changed.
- **Approved product direction:** The unified workspace supersedes separate notebook, hypotheses and findings proposals. Rough Work is persistent but excluded from future reports by default. Analyst Conclusion and Recommendations remain; Investigation Statistics is removed from the current roadmap; query properties and the global Query Library remain separate.
- **Compatibility findings:** The application uses React 19.3.1, Vite 8.4.0 and TypeScript 7.0.2. Official BlockNote documentation describes `@blocknote/core`, `@blocknote/react` and a UI package such as `@blocknote/mantine`; the current packages are MPL-2.0, while BlockNote XL packages are GPL-3.0 and are not in scope. Compatibility is plausible, but package-level build, CSP, bundle, vulnerability and offline checks were not completed.
- **Prototype:** `/tmp/soc-investigator-blocknote-prototype/` is ready. It uses native `@blocknote/core`, `@blocknote/react` and `@blocknote/mantine` 0.58.0 with synthetic CASE-041/CASE-052 data, independent Analysis/Rough Work documents, localStorage persistence, native slash/format/list/table/code/clipboard/undo-redo behavior and literal untrusted text rendered as editor text.
- **Verification:** `tsc --noEmit` and `vite build` passed; `npm audit --audit-level=high` passed with 0 vulnerabilities; localhost Vite serving returned the prototype HTML. Build output is approximately 5.0 MB including assets, with the main JS chunk 1.25 MB uncompressed / 384 KB gzip and a Vite >500 KB chunk warning. Package staging required explicitly approved network-enabled npm commands because sandbox DNS remained blocked.
- **Limitations:** Browser visual inspection and full manual interaction remain for the owner. The prototype is not production persistence, does not use the SOC database, and intentionally excludes custom event/timeline/IOC blocks, attachments and report generation. Production integration requires explicit approval.
- **Next action:** Open the prototype locally for practical design review. Preserve both F003 stashes and deferred Chrome DevTools MCP work; do not integrate BlockNote yet.

## F024 production integration checkpoint (2026-12-19)

- **Task and scope:** User approved the isolated BlockNote prototype and authorized production integration. The implementation remains uncommitted and awaits practical acceptance.
- **Implementation:** Added the lazy-loaded `Investigation Analysis` active-case page with Analysis and Rough Work tabs. `BlockNoteEditor` uses native BlockNote 0.58.0 with paragraphs, headings, lists, quotes, tables, code blocks and toggles. Two editors remain mounted during tab switching to preserve drafts; media/file/audio/video blocks and custom event/timeline/IOC blocks are excluded.
- **Persistence:** Added optional `InvestigationCase.analysisDocuments`, `CaseSnapshot.documents`, `GraphPatch.documents` and `Graph.documents`. Native JSON is validated for supported block types, JSON-safe values, bounded nesting/count and a 5 MiB pair limit. Legacy cases receive empty paragraphs. Writes use the existing Graph/Dexie transaction and revision/workspace lock; document edits autosave but stay outside graph undo/redo. Backup/restore and case deletion inherit embedded case behavior.
- **Dependencies:** Added exact BlockNote/Mantine packages verified by the approved prototype: `@blocknote/core`, `@blocknote/react`, `@blocknote/mantine` 0.58.0 plus Mantine 9.9.1/6.0.22. Package audit reports 0 vulnerabilities. MV3 runtime verification passed in the existing Playwright extension harness; no external upload/collaboration/runtime URL is enabled.
- **Bundle:** Lazy loading keeps the main production JS at approximately 419 KB uncompressed / 131 KB gzip. The Analysis chunk is approximately 1.03 MB / 315 KB gzip and Vite reports the expected >500 KB chunk warning. Existing React compiler module-directive warning remains non-blocking.
- **Verification:** Lint, 75 unit tests, production build, development build and npm audit passed with 0 vulnerabilities. The final full existing Playwright extension suite passed 5/5, including Analysis navigation/edit/tab-switch/reopen persistence, with no reported page/console errors in the focused Analysis test. The initial service-worker timeout was transient; the final rerun passed.
- **Documentation:** Updated codebase, feature and UI maps, UI standards, decisions, product scope and task state. The approved Ivory Light/Charcoal Dark palette is documented only; global theming is deferred to the next dedicated task.
- **Practical acceptance:** Pending. Do not infer user acceptance from engineering or browser verification. Preserve both F003 stashes and deferred Chrome DevTools MCP work.
- **Next action:** Run the final full verification profile, then provide the practical acceptance scenario. Do not commit until the user explicitly approves this production implementation.

## F024 finalization checkpoint (2026-12-19)

- **Acceptance:** The user practically tested and approved the integrated Investigation Analysis editor. This records feature-level acceptance only; no individual manual scenario results are inferred.
- **Status:** F024 is accepted and finalized through the authorized local commit workflow. The implementation remains the unified case-owned Analysis/Rough Work BlockNote workspace described above.
- **Preservation:** Both deferred F003 stashes, dormant groups database compatibility and deferred Chrome DevTools MCP work remain preserved. No F003 or MCP work was started.
- **Next approved product task:** Implement the global Ivory Light and Charcoal Dark themes. This is recorded for the next task and was not started here.
- **Proposed tooling task:** A persistent Node REPL plus Playwright experiment is recorded separately as proposed, not approved implementation work.
- **Known limitations:** The Analysis chunk remains approximately 1.03 MB uncompressed / 315 KB gzip; media/file blocks remain intentionally unsupported; window geometry limitations from F023 remain unchanged.
- **Next action:** Recover from this checkpoint and begin only the separately approved global theme task. Do not start the proposed tooling experiment without explicit approval.

## F024 event/property insertion prototype checkpoint (2026-12-20)

- **Scope:** Created an isolated interactive prototype at `/tmp/soc-investigator-blocknote-prototype/`; production source, dependencies and database were not modified.
- **Implemented prototype interactions:** Type `@` at the cursor to search synthetic current-case events, choose an event and insert one property value. Type `/event` to choose an event, select multiple properties with Select all/Clear, choose Table/Key-value/List, preview the output and insert editable snapshot blocks. Both flows are available in Analysis and Rough Work, with localStorage-backed synthetic CASE-041 and CASE-052 documents.
- **Design:** Reused the F024 BlockNote layout and monochrome styling. The suggestion surface is a compact anchored popover with progressive disclosure, long-value wrapping/ellipsis, visible keyboard hints and an explicit cancel path. Native BlockNote editing and undo/redo remain the editor interaction model.
- **Verification:** `npm run build` passed in the isolated prototype. A rendered screenshot was captured at `/tmp/soc-investigator-blocknote-mention-fixed.png` using the pre-installed headless Chromium and visually inspected. Focused Playwright interaction verified the `@ssh` search returned two matching events, with no horizontal overflow at 1440px. The local audit endpoint was blocked by sandbox DNS (`EAI_AGAIN registry.npmjs.org`); no vulnerability result is claimed for this prototype revision. The browser plugin was unavailable, and the sandbox initially blocked localhost binding; a bounded localhost-enabled run using existing Chromium infrastructure succeeded.
- **Known limitations:** This is a design prototype, not production integration. The custom suggestion surface is prototype code layered beside native BlockNote rather than a production command extension; keyboard hints are shown, but full arrow-key focus management still needs design review. No real investigation data, persistence architecture, live references or report behavior is exercised.
- **Acceptance:** Awaiting explicit user design approval. Do not implement production insertion, add dependencies, start global theming or resume deferred tooling work until separately authorized.
- **Next action:** Open `/tmp/soc-investigator-blocknote-prototype/index.html` through the local Vite server and review the interaction and screenshot. Preserve F024 production acceptance, both F003 stashes and deferred Chrome DevTools MCP work.

## F024 event/property insertion prototype revision (2026-12-20)

- **Feedback addressed:** The structured `/event` flow now has a visible event search input that searches event names, property names and values immediately, plus a separate property search after event selection. Filtering preserves the selected-property set and retains Select all/Clear, output format choices and preview.
- **Inline autocomplete:** `@` now searches property values directly across the current case. Values are case-insensitive, empty values are excluded, identical values are deduplicated with associated-event counts, and ranking is exact match, prefix match, then substring match. The menu displays the value prominently with property/event context and supports Up/Down, Tab, Enter, Escape and mouse insertion while active.
- **Synthetic coverage:** CASE-041 includes WIN-DC01, WIN-DC02, WINWORD.EXE, powershell.exe, admin, 192.168.1.45, 192.168.1.50, a long process path and an empty property. CASE-052 remains isolated with separate phishing values.
- **Rendered verification:** Prototype build passed. Focused Playwright with the pre-installed Chromium executable verified `@w` results, Tab acceptance, `/event` search, property filtering, selection preservation and 1440px no-overflow. Screenshots were visually inspected at `/tmp/soc-investigator-blocknote-inline-w.png`, `/tmp/soc-investigator-blocknote-event-search.png` and `/tmp/soc-investigator-blocknote-property-search.png`. A table-preview display defect found during inspection was corrected and rebuilt. The browser check still reports one non-feature 404 resource; no broad browser suite was run.
- **Design status:** Explicitly approved for production integration. The prototype remains preserved as a design artifact; production source, dependencies and persistence were not changed by the prototype work.

## F024 production event/property insertion checkpoint (2026-12-20)

- **Authorization:** The revised prototype received explicit design approval and production integration was authorized. F024 insertion remains uncommitted and awaits practical acceptance.
- **Implementation:** Added `src/features/analysis/insertion.ts` to derive a current-case event/property index from `CaseSnapshot.nodes`. `BlockNoteEditor.tsx` now provides value-first `@` autocomplete and searchable `/event` insertion while preserving the existing BlockNote schema, autosave and document persistence.
- **Inline behavior:** Values are case-insensitive, ranked exact/prefix/substring, deduplicated, empty values excluded and shown with property labels plus associated-event counts. Only the active `@` expression is replaced with literal text; native undo/redo and surrounding formatting remain editor-owned.
- **Structured behavior:** Event search covers event names, property names and values. A separate property search preserves multi-selection, Select all/Clear, Table/Key-value/List output, preview and native editable snapshot insertion. Menus are based on the current snapshot and do not create live references.
- **Verification:** Lint passed; focused insertion unit tests passed 3/3; full Vitest passed 15 files/78 tests; production build and development build passed; focused extension-runtime Playwright passed 1/1 and generated actual production screenshots. Screenshots `/home/joyboy/Projects/soc-investigator/test-results/screenshots/analysis-inline-production.png` and `analysis-event-search-production.png` were visually inspected. Bundle size remains approximately 1.04 MB uncompressed / 317 KB gzip for the lazy Analysis chunk with the existing Vite warning. `npm audit` was blocked by sandbox DNS (`EAI_AGAIN registry.npmjs.org`), so no new audit result is claimed.
- **Known limitations:** Only the focused browser test was run, not an extensive browser suite. Source-event modification/deletion safety is provided by snapshot insertion and current-snapshot menu rebuilding but has not been separately exercised in the browser test. No new dependency or database schema was introduced.
- **Next action:** Provide practical acceptance instructions and await explicit user acceptance. Do not commit, begin global theming, or start persistent browser tooling work.

## F024 insertion finalization checkpoint (2026-12-20)

- **Acceptance:** The user practically tested and approved the production Investigation Analysis data insertion functionality. This records feature-level acceptance only; no individual manual test results are inferred.
- **Status:** Accepted and finalized through the authorized local commit workflow. The implementation uses current-case snapshot data, value-first `@` autocomplete and searchable `/event` native snapshot insertion.
- **Limitations retained:** `npm audit` remains blocked by sandbox DNS (`EAI_AGAIN`); only focused browser coverage was run; source-event modification/deletion behavior was not separately exercised in the browser; the lazy Analysis chunk remains approximately 1.04 MB uncompressed / 317 KB gzip with the existing Vite warning.
- **Preservation:** Both deferred F003 stashes, dormant groups compatibility, approved theme requirements and deferred Chrome DevTools MCP/tooling work remain preserved. No global theming or browser tooling task was started.
- **Recovery checkpoint:** HEAD after finalization is recorded in the final response. Git status should be clean. Next action is to await a separately authorized task; do not begin another feature from this checkpoint.
