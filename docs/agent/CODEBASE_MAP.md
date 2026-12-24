# SOC Investigator codebase map

## Navigation index

- [Runtime and composition](#runtime-and-composition)
- [Application layer](#application-layer)
- [Domain layer](#domain-layer)
- [UI and features](#ui-and-features)
- [Persistence and platform](#persistence-and-platform)
- [Styles and assets](#styles-and-assets)
- [Data flow](#data-flow)

See [FEATURE_MAP.md](FEATURE_MAP.md) for capabilities and [UI_MAP.md](UI_MAP.md) for screen interactions.

## Runtime and composition

### `src/main.tsx`

Entry point. Creates the React root at `#root`, renders `App` inside `StrictMode`, imports global styles, starts the singleton `workspace`, and installs lifecycle handlers. `visibilitychange` flushes graph work when hidden; `beforeunload` flushes and blocks navigation for pending/invalid drafts; `pagehide` stops the workspace; `pageshow` restarts it. Vite HMR cleanup removes listeners and stops the workspace.

### `src/App.tsx`

Top-level application shell. `App` subscribes to `workspace.store`, derives loading/blocked/enabled/current-page state, renders the top bar, `Sidebar`, status and a navigation status message while actions are temporarily gated. `Sidebar` uses the `workspace-sidebar` class so navigation-only CSS cannot leak into canvas `<aside>` panels; it calls `workspace.navigate()` or `workspace.visit()`, and case-dependent tabs require `active`. Canvas is lazy-loaded.

### `src/app/bootstrap.ts`

Wires the application singleton: `createWorkspace(withInvestigationPersistence, preference, startupError)`. The preference stores the last case ID in `localStorage`; startup errors translate `WorkspaceLockError` into user-facing messages.

## Application layer

### `src/application/ports.ts`

Boundary contracts between application logic and persistence. Defines `CaseSnapshot`, `CaseDetails`, repository interfaces, `Change`, `GraphPatch`, `InvestigationRepositories`, and `RevisionConflictError`. Case snapshots and graph patches include optional case-owned analyst conclusion and ordered checklist tasks. No UI logic.

### `src/application/workspace.ts`

Workspace/session controller and Zustand store. `createWorkspace` owns lifecycle, repository session, active case, dashboard/page selection, library records, status/error state, and last-case preference. Navigation functions are `navigate`, `visit`, `focus`; `reloadActive` reloads a conflicted active case from the locked repository. The `IOC collection` page admits only standalone-indicator Graph mutations and history actions needed by its editor. `available` gates ordinary commands; `start`/`stop` manage the durable session and generation cancellation. Exports `OutputPage`, `Page`, `WorkspaceController`.

### `src/application/graph.ts`

Per-case editing controller. `createGraph` maintains a working `CaseSnapshot`, feedback Zustand store, queued `GraphPatch` writes, revision, viewport/conclusion/checklist/standalone-IOC writes, undo/redo stacks, and disposal state. It exposes node editing (`update`, `property`, `add`, `copy`, `remove`, `move`), relationships (`connect`, `changeEdge`), evidence (`evidence`, `deleteEvidence`), attachments (`attach`, `changeAttachment`, `readAttachment`), conclusion editing (`conclusion`), checklist editing (`checklist`), history (`history`), viewport/validation (`viewport`, `invalid`), persistence (`flush`, `retry`), and `node`. `apply`, `project`, `reverse`, and `inverse` implement patch projection/history. Exports `Graph` as the return type.

## Domain layer

### `src/domain/model.ts`

Canonical TypeScript data model and unions: data types, semantic roles, evidence kinds, metadata, cases, positions/viewports, fields/properties, event times, nodes, relationships, evidence references, property definitions, templates, attachments, case-owned presentation selections and the optional `AnalystConclusion`.

### `src/domain/validation.ts`

Runtime validation and limits. `requireValid` throws `ValidationError`; shape helpers validate plain objects/arrays. Exported validators cover property values, cases, viewports, nodes, relationships, evidence references, property definitions, templates, and attachments. Also exports `uuid`, `timestamp`, `revision`, `validPropertyValue`, and `attachmentLimit`. `validateNode` clears IOC markers when edited value/type/role changes.

### `src/domain/nodeFactory.ts`

Creates validated nodes from manual, template, copy-structure, or duplicate inputs through `createNode`; copies fields and selectively retains duplicate values. New and duplicated nodes reset occurrence history. `templateFields` converts a node’s properties into reusable field snapshots.

### `src/domain/time.ts`

Parses exact timestamps in ISO-like or English month/day forms with UTC, local, or explicit offset handling. `parseTimestamp` validates calendar values and returns normalized UTC plus original text/source zone.

### `src/domain/extraction.ts`

Payload extraction. `extractFields` parses bounded JSON, XML, `name: value`, or `key=value` input into typed `Candidate` rows. `insertExtracted` validates/deduplicates selected rows, applies matching property definitions, parses numbers/booleans/datetimes, and returns appended `PropertyInstance` values.

### `src/domain/outputs.ts`

Derives read-only case output sets with `outputs`: normalized IOC groups, observations, significant nodes, and evidence references linked to nodes. Filters by case ID.

### `src/domain/timeline.ts`

Pure derived timeline helpers for known endpoints, deterministic ordering, timezone date grouping and compact occurrence summaries.

### `src/domain/backup.ts`

Backup schema and validation. `WorkspaceData`, `maxBytes`, and `stores` describe the serialized workspace. `encodeBackup` validates and serializes version 1–4 backups; case-embedded conclusions round-trip without a schema version bump, legacy cases default safely, and dormant v4 groups remain preserved. Presentation and group records are checked for ownership and uniqueness before restore.

### `src/domain/networkBuiltins.ts`

Defines `networkProperties` and `networkTemplates`, the canonical built-in network investigation property definitions and eight template field-name sets. Persistence uses these definitions to seed missing library rows and construct templates with references to actual stored property IDs.

## UI and features

### `src/components/ui.tsx`

Reusable controls: `Button`, `IconButton`, `SearchField`, `Message`, modal `Dialog`, and case `Actions` popover. `Dialog` uses native modal behavior and focuses `[data-focus]`; `Actions` positions a popover and runs selected commands.

### `src/components/FloatingWindow.tsx`

Movable/resizable workspace window. `FloatingWindow` constrains geometry to its parent `.board`, supports `initialBounds`, focus layering, minimize/maximize/close, pointer drag and resize, and accepts `className`, `bodyClassName` and `closeLabel` for feature-specific shells. Hidden windows remain mounted so local editing state survives minimization. Event editors and the Checklist both use this component; it owns presentation geometry only, not investigation data.

### `src/features/cases/Dashboard.tsx`

Case list screen. `Dashboard` filters cases, switches grid/list layout, opens cases, and launches create/edit/delete `CaseDialog` actions. Uses `WorkspaceController` state and commands.

### `src/features/cases/CaseDialog.tsx`

Native dialog for create/edit/delete case operations. `CaseAction` identifies the mode; `CaseDialog` validates a nonblank name, builds `CaseDetails`, calls `controller.save`/`remove`, and reports controller errors/conflicts.

### `src/features/canvas/Canvas.tsx`

React Flow investigation board. `Canvas` supplies `ReactFlowProvider`; internal `Board` maps snapshot nodes/relationships, tracks transient selection/position/editor/checklist-window/menu/prompt state, persists moves/viewport/connections, handles keyboard undo/redo, and opens shared `FloatingWindow` shells. Event editors and the checklist have independent open/minimized/layer state; the bottom dock restores minimized windows. `EventCard` renders event metadata, counts, handles, action menu, and quick child creation. Supports add-from-template, copy/duplicate, significant marking, relationship editing, node deletion, save-template, minimap, controls, and onboarding. Window controls stop at the workspace chrome boundary and do not mutate React Flow state.

### `src/features/canvas/selection.ts`

Canvas selection interaction helper. Distinguishes ordinary node clicks, which open the floating editor, from modifier/selection clicks, which remain selection-only.

### `src/features/canvas/NodeEditor.tsx`

Floating event editor. `NodeEditor` edits event type/title/time/significance and switches Properties, Observations, Attachments, and Relationships tabs. `Draft` keeps invalid/incomplete input outside the validated graph while marking feedback; `PropertyRow` edits values/IOC markers and suggestions; `EventType` edits event types; `blank` creates new fields and `section` maps semantic roles to tabs. Integrates `Timestamp`, `Extract`, `Attachments`, library definitions, and graph commands.

### `src/features/canvas/Extract.tsx`

Extraction panel for pasted or long-text payloads. `Extract` previews candidates, allows selection/name/type edits, then inserts selected fields and optionally a raw-payload field through `graph.update`; marks extraction as invalid while unfinished.

### `src/features/canvas/Timestamp.tsx`

Event time editor. `Timestamp` displays unknown/UTC time, parses manual or native datetime input, stores a preferred timezone in `localStorage`, supports Apply/Set unknown/Cancel, and reports dirty state to graph validation.

### `src/features/canvas/fields.ts`

Editor helpers: `inputValue`, `parseValue`, `suggestionCounts`, `suggestions`, and `eventTimeLabel`. Converts model values to form values, validates typed values, provides non-sensitive same-field suggestions, and formats event times.

### `src/features/Attachments.tsx`

Attachment list/dropzone. `Attachments` accepts file selection/drop and calls `graph.attach`; `FileRow` previews supported images, opens an enlarged dialog, edits descriptions, downloads blobs, and removes files. Displays pending/error states.

### `src/features/Outputs.tsx`

Case output tabs. `Outputs` renders IOC collection, observations, significant events, or attachments using `outputs`; the IOC collection groups normalized event and standalone sources, validates and saves standalone forms through `Graph`, and supports source-aware search/type filters, edit/delete/copy, feedback, and history. Attachments additionally provide upload/drop, per-node files, legacy evidence references, and graph feedback.

### `src/features/Conclusion.tsx`

`ConclusionEditor` is the reusable case-level conclusion form; `ConclusionDialog` hosts it from the case action/context menus with draft confirmation, Save and Cancel. It provides the five verdict choices, optional multiline fields, individual/complete copy and TXT export, with no persistence authority of its own.

### `src/features/Timeline.tsx`

Derived Timeline page with chronological entries, expandable properties, activity rows, summary, timezone label, unknown timestamp section and canvas navigation.

### `src/features/canvas/PresentationWindow.tsx` and `PresentationWindow.css`

Persistent right-side canvas presentation panel. Manages independent timeline/event-detail selections through `Graph.presentation`, individual property/observation selection, selected-event timeline preview, event-details preview, unknown timestamps and focus navigation. Styles are scoped to the panel and coexist with Search/Pivot and floating editors.

### `src/features/canvas/ChecklistPanel.tsx`

Checklist content rendered inside the shared `FloatingWindow` by `Board`. It edits ordered tasks through `Graph.checklist`, with progress, title editing, expandable notes, completion, dedicated HTML drag handles with before/after insertion indicators, contextual actions, keyboard move-up/down controls, deletion, validation and internal scrolling. Pointer, wheel, keyboard and drag interaction is isolated from React Flow with scoped handlers and `nodrag`/`nopan`/`nowheel` classes. The component owns only transient draft/menu/drag state; task data remains graph-owned.

### `src/devtools/scenarios.ts` and `src/features/DeveloperTools.tsx`

Development-only synthetic scenario definitions/builders and their minimal generation UI. Workspace generation uses repository case/node/relationship commands, validation and cleanup on failure.

### `src/domain/search.ts` and `src/features/canvas/SearchPanel.tsx`

Pure case-scoped exact pivot and partial search derivation plus the shared canvas Search/Pivot side panel. NodeEditor supplies pivot values; Canvas owns panel state, keyboard shortcut, focus navigation and event-editor dismissal/switching. Canvas-specific CSS resets inherited `aside button` sizing for compact panel controls and content-driven result cards.

### `src/features/Library.tsx`

Property definition and node template screens. `Library` searches records and opens create/edit/delete `LibraryDialog`; `FieldInputs` edits field structure; `newTemplate`, `metadata`, and `SaveTemplate` create templates. Uses workspace `definition`, `template`, `eventTypes`, and library state.

### `src/features/EventTypeInput.tsx`

Event-type datalist input. `EventTypeInput` combines fixed categories with asynchronously loaded persisted custom types, calls `change` on input, optional `commit` on blur, and treats Enter as blur.

### `src/features/Backup.tsx`

Backup/settings screen. `Backup` exports through `workspace.exportBackup` and `downloadBackup`; reads, parses, previews, and restores a local JSON file through `readLocalFile`, `parseBackup`, and `workspace.restoreBackup`.

## Persistence and platform

### `src/persistence/db.ts`

Dexie durable schema. `InvestigationDatabase` declares cases, attachments, blobs, event types, nodes, dormant F003 groups, relationships, evidence, definitions, and templates; defines schema versions 1–4, with v4 retained for forward compatibility after F003 deferral; seeds the default and network property definitions on first population. The accepted UI does not expose the dormant group table.

### `src/persistence/repositories.ts`

Repository implementation over Dexie and the workspace lock. `withInvestigationPersistence` opens the database, runs locked built-in reconciliation, then exposes repositories to the application. `ensureBuiltins` idempotently reuses/adds network properties and adds missing built-in templates, preserving same-name existing templates and user data. It validates generated records, resolves template fields by compatible name and data type, repairs malformed IDs for known built-in definitions while updating node/template references in the same transaction, and registers built-in event types. `createRepositories` also handles library records, attachments/blobs, graph commits, embedded conclusion/checklist persistence, backup export/restore, counts and event types. Older cases receive empty conclusion and checklist defaults on load. Dormant v4 group records are preserved in backup/restore and cleaned on event/case deletion without exposing a group repository or UI.

### `src/platform/workspaceLock.ts`

Exclusive Web Locks adapter. `WorkspaceLockError` reports unavailable/occupied/released states. `withWorkspaceLock` acquires `soc-investigator:workspace`, admits writes while held, waits for pending writes, and releases safely.

### `src/platform/files.ts`

Browser file utilities. `readLocalFile` enforces the 25 MiB limit and decodes UTF-8 strictly; `downloadBackup` creates a temporary JSON object URL and triggers download.

## Styles and assets

### `src/index.css`

Global reset, theme variables, typography, controls, buttons, cards, dialogs, popovers, and shared layout classes used by all features.

### `src/App.css`

Application shell styling: top bar, sidebar, main page, dashboard cards, library/output rows, notes, attachments, responsive breakpoints, and page-level layout.

### `src/features/canvas/Canvas.css`

Canvas, React Flow, event-card, graph-tool, floating-editor, menu, dock, relationship, and alert styling.

### `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`

Static assets present in source. No imports from the application files were found in the inspected implementation; their runtime use is therefore not established by `src/`.

### `browser-tests/fixtures.ts` and `browser-tests/soc-investigator.spec.ts`

Playwright-only browser regression infrastructure. The fixture builds an isolated temporary persistent Chromium context, loads `dist-dev` as an MV3 extension with sandbox protections enabled, validates the service-worker URL and exposes its extension ID as a typed fixture, waits on accessible application readiness conditions and cleans up the profile. The regression covers Developer Tools, the SSH synthetic scenario, React Flow nodes, floating details, broad/title-specific/no-match search, pivot layout, persistence by dashboard reopen after reload, checklist containment/task creation, and shared event-editor/checklist window lifecycle, drag reordering, resizing, minimization/restoration and closing. Four focused tests passed in the latest run. Screenshots are written to ignored `test-results/screenshots/`; Playwright JSON output is `test-results/browser-report.json`.

## Data flow

`main.tsx` starts `workspace` → `bootstrap.ts` creates a locked Dexie repository session → `workspace.start()` loads cases, definitions, templates, last active case, and counts → `App` subscribes to the workspace store. Opening/creating a case attaches a `Graph`; UI edits enqueue validated patches, graph feedback publishes snapshots/status back to the workspace, and repositories commit revisions/blobs. Navigation changes only workspace view state. Backup and library commands go through workspace commands to repositories. `Graph` is the durable-edit mediator; Dexie repositories are the durable truth.

### `src/features/analysis/InvestigationAnalysis.tsx`

Case-level Investigation Analysis page. Provides Analysis and Rough Work tabs, case metadata, save/error status and the shared editor integration. Both editor instances remain mounted while tabs switch so native drafts cannot be lost during a parent snapshot rerender; only the visible pane is shown. Rough Work is durable case data but has no report/output consumer.

### `src/features/analysis/BlockNoteEditor.tsx`, `src/features/analysis/insertion.ts` and `src/features/analysis/types.ts`

`BlockNoteEditor` creates the native BlockNote editor with a restricted safe schema containing paragraphs, headings, lists, quotes, tables, code blocks, toggles and the installed image block. Image uploads use the Analysis page gate with `Graph.attach` and durable `attachment:<id>` URLs resolved through the existing case-owned attachment repository; `documentSerialization.ts` normalizes native BlockNote JSON-compatible props before validation and persistence. No base64 or external hosting is introduced. `insertion.ts` builds current-case event/property, Query, timeline, event-derived IOC and standalone IOC indexes, sorts timeline rows chronologically and shapes optional-count output, groups MITRE mappings by tactic+technique while retaining distinct source events, ranks deduplicated values for `@` autocomplete, and filters `/event`, `/query`, `/timeline`, `/ioc` and `/mitre` insertion searches. The native BlockNote `SuggestionMenuController` exposes these commands through partial slash input and keyboard navigation; custom insertion dialogs open after selection. The IOC dialog preserves selection across source/search filtering, previews editable output, and emits optional source columns/labels. Query and timeline insertion emits independent literal native snapshots. `onChange` normalizes native editor blocks through `documentSerialization.ts` and is debounced before calling `Graph.documents`; editor undo/redo remains native and document patches are excluded from graph undo history. `Analysis.css` defines the scoped spacious monochrome layout and compact overflow-safe insertion popovers.

### Analysis persistence boundary

`InvestigationCase.analysisDocuments` stores native BlockNote JSON arrays for `analysis` and `roughWork`; `CaseSnapshot.documents`, `GraphPatch.documents`, `Graph.documents` and `repositories.commitGraph` carry the same case-owned value. `domain/validation.ts` accepts only the restricted built-in block types, JSON-safe values, bounded nesting/count and a 5 MiB document pair. Legacy cases default to one empty paragraph per document. Embedded case storage means backup/restore and case deletion use existing case flows without a Dexie schema version or parallel store.

### Global Query Library prototype (F025 Stage 2)

`/tmp/soc-investigator-query-library-prototype/src/main.tsx` owns the isolated prototype state and interactions; `src/styles.css` owns the two-panel layout, filters, metadata form, monospace query surface, responsive stacking and overflow containment. It remains a preserved design artifact.

### Global Query Library production integration (F025 Stage 2)

`src/domain/model.ts` exports `QueryLibraryRecord`; `src/domain/validation.ts` exports `validateQueryLibraryRecord`. The record embeds the Stage 1 `QueryValue` and adds stable metadata, revision, description, category and tags.

`src/persistence/db.ts` owns the additive Dexie v5 `queryLibrary` store. `src/persistence/repositories.ts` exposes validated `queryLibrary` CRUD, atomic transactions and revision conflict checks. `src/application/ports.ts` defines `RevisionedLibraryRepository`; `src/application/workspace.ts` loads the global collection and owns the `query` command. `src/App.tsx` adds the case-independent navigation entry; `src/features/QueryLibrary.tsx` owns the two-pane page and `src/App.css` its scoped styles. `src/domain/backup.ts` validates and encodes version-5 library sections; legacy restore preserves the current library when the section is absent. `src/features/Backup.tsx` includes library counts in restore previews.

### Library exchange prototype (F025 Stage 3)

`/tmp/soc-investigator-query-exchange-prototype/src/main.tsx` is an isolated prototype only. It models the existing Event Editor with synthetic case-owned Query properties and a synthetic global library. Save-to-Library opens a prefilled editable metadata form; Insert-from-Library opens a searchable picker with a literal query preview. Both directions create independent snapshots, with cancel, validation feedback and success notices kept in local React state. `src/styles.css` owns the scoped editor, dialog, picker, preview and narrow-layout containment styles. No production source, persistence or dependencies are changed by this prototype.

### Library exchange production integration (F025 Stage 3)

`src/features/QueryLibrary.tsx` exports the shared `QueryLibraryDialog` and `QueryLibraryPicker`; the existing global page continues to use the dialog for library CRUD, while the Event Editor reuses both exchange surfaces. `src/features/queryLibraryShared.ts` creates validated-shape library drafts with stable IDs and initial metadata. `src/features/canvas/NodeEditor.tsx` opens Save to Library from committed Query rows and Insert from Library beside property creation. Saving calls `workspace.query` and never mutates the source node; insertion clones the selected `QueryValue` into a new `PropertyInstance` and calls `graph.property`, preserving case ownership, revision safety and event undo/redo. `src/App.css` contains the scoped picker/preview responsive styles.

### Query property integration (F025 Stage 1)

`src/domain/model.ts` adds `DataType` `query`, `QueryLanguage`, `QueryValue`, and safe display helpers. `src/domain/validation.ts` validates `{ language, customLanguage, text }`, supports null drafts, limits custom language names to 100 characters and query text to 100,000 characters, and disallows Query observations/IOC markers. Query values remain embedded in ordinary `InvestigationNode.properties`; no Dexie schema or repository path changed.

`src/features/canvas/NodeEditor.tsx` renders the Query language/custom-language/multiline editor and read-mode details/copy controls. `Canvas.css` scopes monospace sizing, wrapping and scroll containment. `nodeFactory.ts` preserves structured Query values when duplicating events; `Library.tsx` and templates reuse the existing `PropertyDefinition`/`FieldSnapshot` type path. `search.ts`, `PresentationWindow.tsx`, `SearchPanel.tsx`, `Timeline.tsx` and Analysis `insertion.ts` render structured values without `[object Object]`; pivoting and `@` autocomplete exclude Query values, while `/event` insertion preserves language and literal text. `Extract.tsx` excludes Query from automatic/manual payload extraction choices.


## ADW-009 cloud adaptation

`scripts/agent-workflow.sh` provides admission, verification, recovery and the
mandatory `complete` gate. `scripts/agent-state.sh authorize-batch` persists
batch authorization and releases dependency-ready preparation gates without
clearing explicit technical blockers. `scripts/test-agent-workflow.sh` covers
authorized release, dependency completion, interrupted-task ordering, genuine
blocker preservation and completion refusal/ready states.

Approved cloud batches use existing state/workflow/commit helpers. Website verification uses playwright.website.config.ts and website-tests; extension tests remain separate. Cloud telemetry is optional and stale measurements are advisory only. See SYSTEM.md for sequential execution, delegated UI design, recovery and acceptance policy.

### B001-06 missing telemetry

`src/domain/model.ts` defines case-owned `MissingTelemetryMarker` records and
`src/domain/validation.ts` validates stable identity, reason, unknown/exact/
approximate time and position. `src/application/graph.ts` carries marker
changes through the existing revisioned graph patch and undo/redo path;
`src/persistence/repositories.ts` persists them in the case record and permits
validated marker relationships. `src/features/canvas/Canvas.tsx` renders
dashed marker cards and marker-connected edges, and provides context-menu
creation/edit/delete/movement with affected-period input and feedback. Backup
and case deletion reuse the existing case-owned record boundary.

### B001-07 shared workspace panel

`src/features/canvas/PresentationWindow.tsx` owns the collapsible right rail
with Presentation and MITRE ATT&amp;CK tabs. Existing Presentation selections and
scrolling stay in the Presentation surface; `Canvas.css` retains minimap
containment beside the rail.

### B001-08 MITRE event mappings

`src/data/mitreEnterprise.json` bundles the filtered official Enterprise
ATT&amp;CK 20.1 catalogue (CC BY 4.0, MITRE attribution). `MitreMapping` records
are case-owned in `model.ts`, validated for ownership, IDs and event+tactic+
technique uniqueness in `validation.ts`, checked against case events at graph
commit and backup boundaries, and persisted through `graph.ts` and
`repositories.ts`. `NodeEditor.tsx` provides a searchable field combobox
(name and data type), direct Query-property creation, and a shared-control
MITRE picker grouped by tactic and parent technique. Pure search/tree logic
lives in `libraryFieldSearch.ts` and `mitrePickerTree.ts` for focused regression
coverage. Query editing uses the full property width, a responsive language
row and a taller monospace textarea with internal horizontal scrolling.

`PresentationWindow.tsx` derives tactic/technique/event groups and distinct
tactic/technique/event counts from persisted MITRE mappings; technique rows
expand to source-event focus links. Empty and populated states stay within the
shared panel scroll region. Analysis insertion helpers
in `features/analysis/insertion.ts` and `BlockNoteEditor.tsx` provide `/mitre`
snapshots without mutating mappings. MITRE output rows preserve tactic scope, dedupe
technique+tactic output when source events are omitted, and expand to one row per
source event when that option is enabled.
