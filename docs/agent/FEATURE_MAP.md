# SOC Investigator feature map

## Navigation index

- [Workspace and navigation](#workspace-and-navigation)
- [Case management](#case-management)
- [Investigation canvas](#investigation-canvas)
- [Event editing](#event-editing)
- [Outputs and evidence](#outputs-and-evidence)
- [Libraries and event types](#libraries-and-event-types)
- [Attachments](#attachments)
- [Backup and restore](#backup-and-restore)
- [Validation, persistence and safety](#validation-persistence-and-safety)
- [Implementation status](#implementation-status)

See [CODEBASE_MAP.md](CODEBASE_MAP.md) for file responsibilities and [UI_MAP.md](UI_MAP.md) for interaction-level mapping.

## Workspace and navigation

### Workspace startup and lifecycle

`main.tsx`, `bootstrap.ts`, `workspace.ts`, `repositories.ts`, `workspaceLock.ts` initialize a local session, acquire an exclusive Web Lock, open Dexie, load cases/library/last case, and publish phase/status. Page lifecycle handlers stop/restart on page hide/show and flush drafts when hidden/unloading. Failure is represented as a blocked workspace with a retry action.

### Sidebar navigation

`App.Sidebar` exposes Cases, Investigation, IOC collection, Observations, Significant events, Attachments, Timeline, Property library, Node templates, and Backup and settings. `workspace.navigate` selects dashboard/canvas; `workspace.visit` selects a page; `workspace.focus` returns from output to a node. Output tabs require an active case; library and backup pages do not. A shell status message explains temporary navigation gates. Graph conflicts expose a confirmed Reload case action that reloads from durable storage under the existing workspace lock.

### Status and gating

`App` maps workspace phases to status labels/icons. `workspace.available` requires repositories, no command/graph busy state, and a ready/saved/failed phase. `Graph.feedback` tracks pending, invalid, replaying, undo/redo, errors, and conflicts; the UI uses it to disable or block actions.

## Case management

### Dashboard

`features/cases/Dashboard.tsx` lists cases newest first, searches name/reference/description, switches grid/list layout, opens a case, and shows node counts. Empty and no-match states use `Message`.

### Create, edit, delete

`CaseDialog` validates a nonblank case name and invokes `WorkspaceController.save` or `remove`. New cases create an empty snapshot; edits preserve the case identity/revision flow; deletion removes case-owned records through persistence. Delete confirmation says nodes, relationships, attachments, and legacy references are removed.

### Last-case resume

`bootstrap.ts` and `workspace.ts` store only the last case ID in local storage. Startup resumes it only if it still exists; otherwise the preference is cleared.

## Investigation canvas

### Board rendering and navigation

`features/canvas/Canvas.tsx` renders nodes and directed relationships through React Flow, preserves the case viewport, supports pan/zoom/minimap/controls, native Ctrl/Cmd multi-selection, Shift rectangle selection, context menus, double-click editors, and keyboard Escape/undo/redo. Selection is transient and modifier-clicks do not open editors. `FloatingWindow` manages overlapping editor windows.

### Node creation and copying

Canvas buttons/context menus create manual nodes, connected child nodes, template nodes, structure copies, or duplicates. `Graph.add` places nodes and optionally creates a relationship; `domain/nodeFactory.ts:createNode` validates provenance and controls which duplicate values survive.

### Node movement and relationships

Dragging calls `Graph.move`; viewport changes call `Graph.viewport`. Connect creates association edges; edge menus/dialogs edit labels or disconnect. Self-links and duplicate directed pairs are rejected by validation/repository checks.

### Significant events and IOC markers

Event menus and editor controls toggle `significant`; `NodeEditor`/`PropertyRow` can mark supported property values as IOC. `validateNode` clears IOC markers when a marked field’s value/type/role changes.

## Event editing

### Event details

`NodeEditor` edits title, event type, event time, significant state, and property fields. `Draft` allows incomplete user input without projecting invalid data into the graph; invalid keys prevent unsafe navigation/closing until resolved or cancelled.

### Properties and observations

Fields are added manually or from definitions. Observation fields are restricted by validation to text/longText and appear on the Observations tab. Property values use `parseValue`, `validPropertyValue`, and graph updates.

### Suggestions

`features/canvas/fields.ts:suggestionCounts`/`suggestions` offer same-case, same-type/role/name or definition suggestions while excluding sensitive-looking fields/values and non-suggestible types.

### Event time

`Timestamp` and `domain/time.ts` support exact times, unknown time, ISO/month-day input, UTC/local/explicit offsets, original text/source zone, and a saved preferred timezone. Approximate time is modeled and formatted, but this editor visibly creates exact or unknown values.

### Payload extraction

`Extract` plus `domain/extraction.ts` supports bounded JSON, XML, colon lines, and key/value payloads. It previews candidates, allows selection/name/type edits, maps matching definitions, adds parsed fields, and preserves pasted payload as a raw long-text field. Unsupported/invalid formats produce panel errors.

### Event occurrence count and range

Nodes support a positive occurrence count or explicit unknown count, reuse `eventTime` as first occurrence, and optionally store a last occurrence time. Validation checks counts and ordering; duration is derived only from known timestamps. Older data defaults to one occurrence. Automatic aggregation and individual occurrence storage remain out of scope.

### Timeline

The Timeline page is a derived case view with chronological and activity-range presentations, timezone-aware date grouping, summary counts, expandable event details, canvas navigation, and a separate unknown-timestamps section. It stores no timeline records and does not imply causality, continuous activity, or individual occurrence distribution.

### Developer tools

Development-build-only tools generate three labelled synthetic cases: SSH brute-force, phishing and incomplete telemetry. Generation creates new cases through repository APIs, opens the result, and cleans up partial cases on failure. Scenario data is synthetic and excluded from production UI/build output.

Browser acceptance for the SSH scenario is implemented in `browser-tests/soc-investigator.spec.ts`. It waits for application readiness and scenario completion using the synthetic case breadcrumb, six rendered canvas nodes and scoped persistence status rather than the transient Developer Tools notification, opens/closes event details, exercises broad/title-specific/no-match Search and Pivot, checks result geometry and verifies the generated case is persisted and can be reopened after reload. Three approved elevated browser runs passed; screenshots were visually inspected. Browser execution is separate from Vitest and requires `npm run test:browser` in an environment able to launch sandboxed Chromium.

### Entity pivoting and canvas search

The canvas has a shared collapsible Search/Pivot panel. Pivoting uses exact nonempty value matching across properties in the active case, regardless of property name. Search uses case-insensitive partial matching across event name/type, property names/values and observations, returning one result per event with matching reasons. Results focus existing canvas editors without persistence or relationships; panel state is case-local and derived.

### Presentation Window (F-001)

`PresentationWindow` is a persistent, collapsible right-side canvas panel. It derives selected-event, chronological timeline and event-detail previews from the active case and the case-owned presentation selection. Timeline and event-detail inclusion are independent; expanded events expose individual property and observation checkboxes, while canvas event context menus provide the same include/remove commands. Known timestamps, occurrence ranges/durations and unknown timestamps remain explicitly distinct. Updates route through `Graph.presentation`, so persistence, revision checks, undo/redo and cleanup remain centralized. Backup format version 3 carries selections; older backups default to empty selections.
Backup validation also enforces one selection record per case and rejects orphan or mismatched records before restore.

Canvas usability corrections keep event-editor dismissal/switching separate from the non-modal Search/Pivot panel. The panel remains open during result focus and has compact, overflow-safe controls.

### Investigation Checklist (F-023)

The canvas toolbar exposes a case-local `Checklist` button with completed/total counts. It opens a shared `FloatingWindow` that starts closed, remains outside the React Flow graph, supports dragging, resizing, focus layering, minimization/restoration through the conditional bottom dock and independent closing, and scrolls internally without horizontal overflow. `ChecklistPanel` provides progress, title editing, expandable notes, completion, dedicated drag-and-drop reordering with insertion indicators, contextual controls, keyboard move-up/down controls, deletion and quick creation. Tasks are an ordered, validated array embedded in the case record; all durable edits route through `Graph.checklist`, preserving revision checks, autosave, undo/redo, case isolation and backup compatibility. Older cases default to an empty checklist. The event editor uses the same window lifecycle without changing its graph editing authority. Playbook templates, imports, conditional instructions, event linking and automatic task generation remain unimplemented future concepts.

**Requirement trace:** toolbar/count/closed startup and window coexistence → `Canvas.tsx`, `FloatingWindow.tsx`, `Canvas.css`; drag/resize/focus/minimize/dock/close → `FloatingWindow.tsx` and `Board` window state; tasks, notes, progress, validation, contextual and keyboard actions → `ChecklistPanel.tsx`; persistence, isolation, backup and undo/redo → `Graph.checklist`, `repositories.ts`, existing checklist tests; rendered layout and interaction regression → `browser-tests/soc-investigator.spec.ts` focused checklist and shared-window tests. **Status: Implemented and practically accepted at feature level; individual manual scenario results are not inferred.**

## Outputs and evidence

### IOC collection

`Outputs` uses `domain/outputs.ts:outputs` to group marked string IOC values by type and normalization (IPv6 hostname form, lower-case hostnames/hashes). Search/type filters apply; each source button focuses the originating node.

### Observations

Shows property instances with semantic role `observation`, preserving original value and source-node navigation.

### Significant events

Shows nodes marked significant and their field/IOC counts, with source-node navigation.

### Evidence references

The current UI names the fourth output page `Attachments`; legacy evidence references are still modeled, validated, persisted, included in backup, and shown on the Attachments output when present. `Graph.evidence` creates a reference and links a node with an evidence property; `deleteEvidence` requires all links to be removed first. `Outputs` computes/display legacy references, but there is no separate evidence-navigation tab in the current source.

### Attachments output

### Analyst Conclusion (F-020)

The case listing shows the current verdict and a one-line truncated summary/reasoning preview while remaining compact. Existing case details (`CaseDialog`) exposes the complete optional `AnalystConclusion`: verdict, summary, reasoning and recommendations, individual/complete copy, TXT export and save status. Active-case edits use `Graph.conclusion`; edits to a non-active case use the workspace-owned locked `GraphPatch` command with the current revision. Both paths update the same case record, preserving autosave/history where applicable, case isolation and backup round-trip. Older cases and legacy backups receive an empty default. No automatic determination, rich text, evidence linking, approval workflow, severity score or report generation is included.

`Outputs` renders case-level and node-level attachments, upload/drop, undo/redo, graph errors, and legacy references. It is the only output page explicitly integrated with attachment editing and graph writes.

## Libraries and event types

### Property library

`Library` with `templates=false` lists/searches/creates/edits/deletes `PropertyDefinition` records via workspace commands. Definitions carry name, data type, and semantic role.

### Node templates

`Library` with `templates=true` lists/searches/creates/edits/deletes `NodeTemplate` records. Templates contain description, optional event type, and reusable field snapshots. Canvas `SaveTemplate` creates a template from an event; template selection creates nodes.

Eight built-in network templates are ensured at workspace startup: Network Connection, Network Flow, DNS Query, HTTP Request, TLS Connection, Firewall Event, Packet Observation, and IDS/IPS Alert. They reference property definitions by stored ID and remain editable through the existing library UI. Startup skips a template whose normalized name already exists, preserving user-customized versions.

The built-in property library includes network addressing, transport, traffic, connection, HTTP, DNS, TLS, packet-capture, firewall, IDS/IPS, and severity fields. It reuses compatible existing definitions such as Source IP, Destination IP, Destination Port, and URL. Missing definitions are added by locked persistence initialization after domain validation. Known malformed IDs from the earlier built-in seed are repaired with references updated transactionally. Values are not automatically marked as IOCs.

### Event-type suggestions

`EventTypeInput` provides fixed categories plus persisted custom event types loaded by `workspace.eventTypes`. Editing an existing node commits through `NodeEditor.EventType`; template entry currently supplies load/change without a commit callback.

## Attachments

`Attachments` supports multi-file picker and drag/drop, case-level or node-level ownership, image preview/enlarge, download, description edit, removal, pending display, and local blob reads. `Graph.attach` validates an 8 MiB/file metadata limit and queues blob contents; repositories persist metadata and blobs. Deleting a node removes its attachments and blobs in persistence.

## Backup and restore

`Backup` reads local files, validates/parses backup JSON, previews counts, exports downloadable JSON, and restores the complete workspace after the dialog confirmation. `domain/backup.ts` enforces 25 MiB, 50,000-record, nesting/text/field limits, ownership, IDs, attachment base64, and legacy versions 1–3 plus opaque v4 dormant group records. Group ownership, duplicate membership and member-case ownership are validated; repositories preserve groups in v4 backup/restore and clean them on event/case deletion without exposing group functionality.

## Validation, persistence and safety

### Runtime validation

`domain/validation.ts` rejects malformed plain-object/array shapes, invalid IDs/timestamps/revisions, invalid values, role/type combinations, foreign evidence, self relationships, duplicate property IDs, invalid IOC markers, and oversized attachments.

### Durable truth and case isolation

`persistence/db.ts` defines Dexie stores and migrations, including the dormant v4 `groups` store retained for compatibility with the deferred F003 implementation. `repositories.ts` scopes case records, checks ownership, validates every write, increments case revisions, handles graph commits transactionally, cleans dormant group membership during event deletion and removes dormant groups during case deletion, and detects stale revisions. No group UI or graph operations are exposed.

### Graph queue and history

`Graph` projects patches immediately for UI responsiveness, queues writes, groups adjacent typing edits, flushes delayed writes, persists viewport changes, and maintains up to 50 undo entries. Attachment deletion captures blob bytes before commit for replay.

### Workspace exclusivity

`workspaceLock.ts` uses an exclusive Web Lock, admits writes only while the session is held, waits for pending writes, and surfaces unavailable/occupied/released states.

## Implementation status

- Implemented in source: local case/canvas workflow, navigation, graph editing, relationships, properties, observations, IOC/significant outputs, attachments, property/template libraries, event types, extraction, timestamps, backup/restore, validation, Dexie persistence, revision conflict handling, and Web Lock lifecycle.
- Compatibility/runtime behavior is not established by source inspection: browser support for native `dialog`, `popover`, `inert`, `Array.prototype.with`, Web Locks, React Flow APIs, and related platform/library behavior requires runtime verification.
- Legacy evidence remains implemented in the model/domain/persistence and is surfaced under Attachments; a separate evidence screen is not implemented in the current source.
- Static assets exist but are not referenced by inspected application source.

### Investigation Analysis (F-024)

`App` exposes an active-case `Investigation Analysis` navigation page, lazy-loaded through `InvestigationAnalysis.tsx`. The page contains independent Analysis and Rough Work tabs using two mounted `BlockNoteEditor` instances. The restricted native schema supports headings, formatting, ordered/unordered/check lists, tables, code blocks, partial searchable slash commands with keyboard selection, block movement, clipboard and native undo/redo. Media/file blocks and custom event/timeline/IOC blocks are not included.

`InvestigationCase.analysisDocuments` embeds the two native BlockNote JSON arrays. Older cases normalize to one empty paragraph per document; `validateDocuments` rejects unsupported block types, unsafe non-JSON values, excessive nesting/count or a document pair over 5 MiB. `Graph.documents` queues validated document changes through the existing revision-checked `commitGraph`; document patches persist and autosave but deliberately do not enter the investigation graph undo/redo stack. Embedded case data automatically participates in backup/restore and case deletion cleanup. Rough Work has no report consumer and is excluded by default.

**Data insertion:** `src/features/analysis/insertion.ts` derives a current-case insertion index from `CaseSnapshot.nodes` and the global Query Library. `BlockNoteEditor.tsx` provides value-first `@` autocomplete and native slash-menu entries for `/event`, `/query`, `/timeline`, `/ioc` and `/mitre` in both documents. Query insertion separates current investigation fields and Query Library records while retaining selected items across source/filter changes. Select all visible is additive in the insertion pickers. Timeline output contains timestamps, event names, event types and optional occurrence counts only; it never adds observation/property columns. Focused coverage is in `tests/features/analysis/insertion.test.ts` and `tests/features/canvas/`.

**Native images:** B001-05 enables the installed BlockNote image block in both documents. Analysis uploads explicitly use the Analysis page mutation gate, return BlockNote’s expected URL string, and normalize optional native block props such as `previewWidth: undefined` before JSON validation. Case-owned bytes and `attachment:<id>` references persist through IndexedDB, backup restore and reload; the graph regression verifies case isolation. Native Chromium verified upload, rendered image, saved status and image presence after a full reload. Caption, resize, remove, paste, and Brave extension behavior remain unverified; Playwright remains blocked by the Chromium SUID sandbox.

**Standalone IOC management:** `InvestigationCase.standaloneIndicators` stores independent case-owned indicators with stable identity, data type, value, description/source and revision. `Graph.standaloneIndicator` and `removeStandaloneIndicator` use revision-checked graph patches and history; case validation and backup preserve ownership. `Outputs.tsx` groups normalized event and standalone records while retaining each source, and provides Add/Edit/Delete/Copy, search and type filtering. Save feedback is awaited and actionable. Event IOC markers remain independent. B001-02 correction is engineering verified by lint, unit/build checks and native live-app interactions; browser Playwright remains blocked before startup by the existing Vite lock. Website acceptance is pending.

**IOC editor integration:** `/ioc` in both BlockNote documents indexes event-marked and standalone indicators, provides All/From events/Standalone filters, preserves multi-selection across search and source filters, and provides Select all visible/Clear/count, optional source output, literal preview and Text/Key-value/native Table snapshots. The dialog is bounded and internally scrollable. IOC values remain editable literal content and do not create live references. Focused unit coverage and native cloud UI inspection verified the source filter and preview interactions; automated Playwright remains blocked before startup by the Chromium SUID sandbox.

**Requirement trace:** tab/navigation and spacious layout → `App.tsx`, `InvestigationAnalysis.tsx`, `Analysis.css`; native editor capabilities, safe schema and insertion UI → `BlockNoteEditor.tsx`, `insertion.ts`; case isolation, autosave, revision locking and failure retention → `model.ts`, `validation.ts`, `graph.ts`, `workspace.ts`, `repositories.ts`; backup/legacy/deletion behavior → embedded `InvestigationCase` and existing backup/repository flows; regression coverage → `tests/application/graph.test.ts`, `tests/persistence/repositories.test.ts`, `tests/features/analysis/insertion.test.ts`, `browser-tests/soc-investigator.spec.ts`. **Status: Batch features are implemented and engineering verified; user acceptance remains pending.** Known limitations remain documented: npm audit DNS blocker, focused rather than extensive browser coverage, unverified source-event mutation/deletion browser scenario and material Analysis chunk size.

### Query System — Stage 1 prototype (F025)

The isolated prototype at `/tmp/soc-investigator-query-prototype/` reuses the Event Editor visual language and synthetic event surface. `src/main.tsx` demonstrates multiple Query properties alongside ordinary properties, language selection for AQL/SPL/KQL/SQL/Lucene/EQL, custom language entry, multiline monospace editing, literal read-mode display, copy and expand/collapse. `src/styles.css` owns scoped editor sizing, wrapping, scrolling and narrow-layout containment. The prototype is built with the existing BlockNote prototype package set and does not modify production code or persistence.

**Status:** Prototype approved; production Stage 1 integration is implemented and engineering-verified. Future Query Library, exchange actions and `/query` insertion remain unimplemented.

### Query custom property — production Stage 1

`src/domain/model.ts` defines `DataType.query`, `QueryLanguage` and structured `QueryValue`; `src/domain/validation.ts` validates supported languages, custom names, bounded nonempty text and draft nulls. Query values remain embedded in `InvestigationNode.properties`, so existing `Graph.property`, revision locking, persistence, backup/restore, case deletion and undo/redo apply without a schema change.

`src/features/canvas/NodeEditor.tsx` and `Canvas.css` implement Query creation, multiline editing, language selection, custom language entry, read-mode copy and native expand/collapse. `nodeFactory.ts` preserves values for duplicate events; `Library.tsx` and templates accept the new data type. Search, Presentation, Timeline and `/event` insertion use structured display helpers; pivoting, IOC marking, `@` autocomplete and payload extraction exclude Query values. Regression coverage is in `tests/domain/validation.test.ts`, `tests/domain/search.test.ts`, `tests/domain/backup.test.ts`, `tests/application/graph.test.ts`, `tests/features/analysis/insertion.test.ts` and the focused browser test in `browser-tests/soc-investigator.spec.ts`.

**Status:** Implemented and engineering-verified; practical acceptance deferred. Save/Insert exchange and `/query` insertion remain unimplemented.

### Query System — Stage 2 Global Query Library prototype

The isolated prototype at `/tmp/soc-investigator-query-library-prototype/` demonstrates a case-independent two-panel library: searchable query collection on the left and selected-query details on the right. It uses synthetic AQL, SPL, KQL, SQL and EQL records and supports create, edit, delete, duplicate, copy, metadata/content search, language/category/tag filters, custom languages, long-query containment, empty states and responsive narrow layouts. Prototype state is localStorage-only and independent of investigation cases.

**Status:** Prototype approved; production Stage 2 is implemented and engineering-verified, with practical acceptance deferred until the complete Query System. Stage 3 library exchange and `/query` insertion remain unimplemented.

### Query Library — production Stage 2

`src/domain/model.ts` defines `QueryLibraryRecord`; `src/domain/validation.ts` validates stable metadata, revision, structured Query language/text, description, category and unique bounded tags. `src/persistence/db.ts` adds the non-destructive Dexie v5 `queryLibrary` store. `src/persistence/repositories.ts` provides global CRUD with transaction boundaries and revision checks; case deletion never touches these records.

`src/application/ports.ts` and `src/application/workspace.ts` load the global collection and expose validated `workspace.query` commands. `src/App.tsx` exposes the case-independent navigation entry and `src/features/QueryLibrary.tsx` implements the approved two-pane UI, dialogs, filters, copy/duplicate/delete and responsive details surface. `src/features/Backup.tsx` previews library counts. Backup format v5 includes the library; versions 1–4 restore without erasing an existing library.

**Regression coverage:** `tests/domain/backup.test.ts`, `tests/persistence/repositories.test.ts` and `browser-tests/soc-investigator.spec.ts` cover validation, CRUD, duplicate names, revision conflicts, migration/opening, backup round-trip, legacy restore preservation, deletion, reload and desktop/narrow rendered behavior. **Status: Engineering verified; practical acceptance deferred.**

### Query System — Stage 3 library exchange prototype

The isolated prototype at `/tmp/soc-investigator-query-exchange-prototype/` demonstrates Save to Library from an existing event Query property and Insert from Library through event property controls. Save pre-fills an editable library form; insert provides searchable selection and a query preview. Both paths create independent editable snapshots, support cancellation without mutation, and expose success or validation feedback. The prototype uses synthetic data only and does not add persistence, revision handling, synchronized references or production commands.

**Status:** Prototype implemented and build-verified; rendered browser verification is blocked in the current environment by Chromium exit code 133 (`Crashpad setsockopt: Operation not permitted`) before Playwright or CDP can attach. Awaiting explicit Stage 3 design approval. Production exchange and Stage 4 `/query` insertion remain unimplemented.

### Query System — Stage 3 production library exchange

`src/features/canvas/NodeEditor.tsx` adds Save to Library on committed Query rows and Insert from Library beside property creation. `src/features/QueryLibrary.tsx` supplies the shared validated creation dialog and searchable picker; `src/features/queryLibraryShared.ts` supplies stable-ID drafts. Save creates an independent global `QueryLibraryRecord` through `workspace.query` without graph mutation. Insert clones the current library `QueryValue` into a new ordinary Query `PropertyInstance` through `graph.property`, preserving multiline content, language, property identity, case isolation and graph undo/redo. The picker reflects current library records, so deleted records cannot be inserted from a stale selection.

**Regression coverage:** The focused browser test in `browser-tests/soc-investigator.spec.ts` covers save prefill/metadata, search/preview, insertion and event undo. Existing repository revision, validation, backup and graph tests cover the reused boundaries. **Status:** Implemented and engineering-verified; practical acceptance for all Query System stages remains deferred. The focused browser test was blocked before startup by Chromium exit code 133 and Crashpad `setsockopt: Operation not permitted`; no rendered screenshot evidence is claimed. Stage 4 `/query` insertion remains unimplemented.


## ADW-009 cloud adaptation

The autonomous batch workflow now persists authorization through
`agent-state.sh authorize-batch`, releases only dependency-ready preparation
gates, and exposes a completion gate through `agent-workflow.sh complete`.
Eligible work cannot be silently handed over after a successful checkpoint;
explicit blocker records remain preserved.

Approved cloud batches use existing state/workflow/commit helpers. Website verification uses playwright.website.config.ts and website-tests; extension tests remain separate. Cloud telemetry is optional and stale measurements are advisory only. See SYSTEM.md for sequential execution, delegated UI design, recovery and acceptance policy.

### BATCH-001-06 — Missing telemetry nodes

Case-owned markers are visual evidence-gap annotations, not events. The canvas
context menu supports Add missing telemetry; marker cards show the required
label, title and reason with muted amber dashed styling. The shared dialog
supports unknown, exact UTC and approximate UTC range periods with validation;
marker-linked relationships are dashed. Markers persist, move, connect, delete,
restore through undo/redo and remain excluded from event counts and ordinary
event collections. Native cloud UI verified immediate create, delete and undo.
Automated Playwright remains blocked by Chromium sandbox setup; manual
acceptance is pending.

### BATCH-001-07 — Shared workspace panel

The existing Presentation rail is now a collapsible shared panel with
Presentation and MITRE ATT&amp;CK tabs. Presentation state remains case-owned and
is preserved while switching tabs; engineering verification passed and
practical acceptance remains pending.

### BATCH-001-08 — MITRE ATT&amp;CK event mapping

The Event Editor exposes a collapsible MITRE section with existing mappings and
a shared-control searchable picker grouped by tactic. Select all visible,
Clear, pending selection count, Cancel and Done are visible; duplicate existing
pairs are disabled. Mappings use event+tactic+technique identity, preserve
sub-technique semantics, validate ownership and event references at write and
backup boundaries, persist through backup/reload and support undo/redo and
revision checks. The official catalogue is bundled with version, license and
attribution metadata. Automated browser testing remains blocked; practical
acceptance is pending.

### BATCH-001-09/10 — MITRE visualization and insertion

The shared panel reports distinct mapped tactics, techniques and events, groups
persisted mappings by tactic and technique, and exposes source-event focus links
from expandable technique rows. Its empty state explains how analysts add a
mapping. `/mitre` in Analysis and
Rough Work offers searchable, tactic-filtered selectable mappings with Text,
Inline and Table outputs. Rows group each technique within a tactic and show its
distinct mapped-event count. Output without source events deduplicates each
tactic+technique; output with source events includes one row per associated
event. Both surfaces derive from actual analyst mappings only.

### BATCH-001-11 — combined verification

Query, IOC, timeline, images, missing telemetry, graph relationships, shared
Presentation/MITRE tabs, mappings, backup boundaries and graph history are
covered by the full engineering suite. Status: engineering verified; manual
acceptance deferred.


B001-04 quality correction: `/timeline` previews the selected rows in existing
chronological order with UTC context. Analysts can include or omit occurrence
counts; omitting them also removes the count column from Table output. Select all
visible adds to the current selection, so filtering does not drop hidden picks.
