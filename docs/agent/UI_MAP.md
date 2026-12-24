# SOC Investigator UI map

## Navigation index

- [Global shell](#global-shell)
- [Sidebar navigation](#sidebar-navigation)
- [Cases screen](#cases-screen)
- [Investigation canvas](#investigation-canvas)
- [Node editor](#node-editor)
- [Output screens](#output-screens)
- [Library screens](#library-screens)
- [Backup screen](#backup-screen)
- [Shared dialogs and controls](#shared-dialogs-and-controls)

See [CODEBASE_MAP.md](CODEBASE_MAP.md) for source responsibilities and [FEATURE_MAP.md](FEATURE_MAP.md) for capability status/limitations.

## Global shell

### Top bar and brand

- Location: `App` in `src/App.tsx`.
- Elements: SOC Investigator brand button, breadcrumb/current-page text, phase status icon/label.
- Interaction: brand calls `workspace.navigate(true)`.
- State: workspace `phase`, `active`, `dashboard`, `page`, `error`, `conflict`, `graph`.
- Availability: brand disabled when `App.enabled` is false.

### Main shell and warning

- Location: `App` and `src/App.css`.
- Elements: warning alert, sidebar, main content.
- Visibility: blocked workspace shows retry message; temporary navigation gates show a concise status reason; initializing/loading shows phase message; otherwise route selection determines content.

### Phase status

- Location: `status` map and `App`.
- Values: exporting, draft, initializing, loading, ready, opening, saving, saved, failed, blocked.
- A graph error, conflict, draft, command, loading, or blocked state can disable navigation/actions.
- Save status remains in the fixed top-bar status indicator; transient saving no longer inserts a content-row message, so workspace and canvas height stay stable.

## Sidebar navigation

### Navigation buttons

- Location: `Sidebar` in `src/App.tsx`; layout in `src/App.css`.
- Buttons: Cases, Investigation, Investigation Analysis, IOC collection, Observations, Significant events, Attachments, Property library, Node templates, Query Library, Backup and settings.
- Handler: Cases/Investigation call `workspace.navigate(cases)`; all other buttons call `workspace.visit(label)`.
- State affected: workspace `dashboard`, `page`, `focusId`.
- Availability: all require `enabled`; output buttons additionally require `active`; property/template/Query Library and backup remain case-independent.
- Active state: `aria-current` compares button label with derived `current`.
- Disabled explanation: shell status message identifies loading/opening/saving/exporting/draft, graph save error, or conflict. Output tabs still additionally require an active case.

### Expand/collapse control

- Location: `Sidebar` bottom button.
- Handler: local `expanded` state toggles the `aside` class and labels.
- Effect: visual width/labels only; no workspace data change.

## Cases screen

### Case list/search

- Location: `Dashboard` in `src/features/cases/Dashboard.tsx`.
- Elements: search `SearchField`, grid/list toggle, result count, case cards.
- Each card shows the current verdict (defaulting to `Not determined`) and, when present, a single-line truncated preview combining the summary and reasoning. Empty conclusions remain compact.
- Handlers: query updates local `query`; layout button toggles local `list`.
- State: local query/layout; reads workspace cases/counts/phase/error/conflict.

### New case buttons

- Location: dashboard header and empty state.
- Handler: `showDialog({ kind: 'create' })` opens `CaseDialog`.
- Visibility: always on usable dashboard; empty state also appears when no cases.

### Case card/open

- Location: each `article.case` in `Dashboard`.
- Handler: `controller.open(record.id)`.
- Effect: loads snapshot, sets active case, attaches graph, leaves dashboard.

### Case actions menu

- Location: `Actions` on each card.
- Buttons: Open investigation → `open`; Rename/edit → `showDialog({ kind: 'edit', record })`; Delete → `showDialog({ kind: 'delete', record })`.
- State: case/workspace state after dialog command; dashboard is inert while opening or conflicted.

### Case dialog

- Location: `CaseDialog` in `src/features/cases/CaseDialog.tsx`, shared `Dialog`.
- Create/edit controls: case name, offense reference and description; edit is metadata-only. The case action menu and card context menu open the separate Analyst Conclusion dialog with verdict, three multiline fields, individual/complete copy and TXT export.
- Delete controls: confirmation, submit calls `controller.remove`.
- Non-active case edits use the current case revision and a locked `GraphPatch` commit; active-case edits use the existing graph queue. Both update the case list and subsequent case load.
- Cancel/close: `controller.dismissError()` then `close`.
- Availability: form disabled while saving; submit also disabled for conflict; name must contain non-space text.

## Investigation canvas

### Board and event cards

- Location: `Board`/`EventCard` in `src/features/canvas/Canvas.tsx`.
- Elements: React Flow nodes, handles, relationship edges, background, controls, minimap.
- State: snapshot nodes/relationships; local transient selection, menu, editors, prompt, notice; graph feedback.
- Selection: React Flow native selection state supports Ctrl/Cmd-click add/remove and Shift-drag rectangle selection. Modifier-clicks do not open or switch floating editors; ordinary node clicks retain editor opening. Empty-canvas clicks clear selection, while Shift selection gestures do not dismiss editors.
- Visibility: rendered for active case when graph exists and no output/library/backup page is selected.

### Add node controls

- Location: graph tools, onboarding, pane context menu.
- Handlers: `add()` → `graph.add`; context menu supplies flow position; template select passes selected `NodeTemplate`.
- State: queued node/relationship patch, editor list, transient selection, viewport centering.
- Availability: disabled when graph is locked by error/replay; onboarding appears when no nodes.

### Event card actions

- Location: `EventCard` ellipsis and selected-node quick-child button.
- Handler: opens `Board` menu or calls child creation.
- Menu actions: open details, rename, connected child, template child, save structure as template, copy structure, duplicate with values, mark/unmark significant, delete node.
- Conditions: template actions only when templates exist; save-template disabled when locked/history-blocked; quick child only when selected.

### Canvas movement/history/tools

- Location: `Board` graph tools and React Flow callbacks.
- Interactions: drag nodes → `graph.move`; connect → `graph.connect`; edge double-click/context → relationship dialog; pan/zoom end → `graph.viewport`; undo/redo/save-now → graph history/flush.
- Keyboard: Escape clears menu/selection; Ctrl/Cmd+Z and Shift+Z invoke undo/redo unless editing another input.
- Availability: node dragging/connecting disabled when graph feedback has error/replaying; history buttons disabled for pending/invalid work.
- Conflict recovery: graph alert offers Reload case only for revision conflicts. It asks for confirmation that unsaved edits will be discarded, then calls `workspace.reloadActive()` to reload under the current repository session and clear the conflict on success.

### Floating workspace windows

- Location: shared `FloatingWindow` in `src/components/FloatingWindow.tsx`, created by `Board` in `src/features/canvas/Canvas.tsx`.
- Structure: `role=dialog` window, draggable header, title, minimize/maximize/restore/close icon controls, `.editor-body`, and `.resize-corner`.
- Controls: pointer-drag the header; use the lower-right resize corner; click inside to foreground the window; Minimize hides it without unmounting; Restore uses the bottom dock; Close removes it. Event editor close retains the existing invalid-draft guard.
- State: `Board` owns open/minimized/layer state for event editors and the checklist. `FloatingWindow` owns local geometry/maximized state and constrains it to `.board`; window geometry is not persisted. `NodeEditor` and `ChecklistPanel` own their local draft/menu state; investigation data continues through `Graph`.
- Interaction boundary: window content uses `nodrag`, `nopan` and `nowheel` where controls are embedded in the canvas. Window pointer/wheel/keyboard handling stays outside React Flow selection, panning, zoom, connections and node dragging.
- Dock: `.dock` in `Canvas.tsx` renders only when a checklist or event editor is minimized. Each tab restores and foregrounds its window; the dock is positioned above the canvas bottom edge and existing minimap/control area.

## Node editor

### Event header

- Location: `NodeEditor` in `src/features/canvas/NodeEditor.tsx`.
- Elements: `EventTypeInput`, Significant button, title textarea.
- Handlers: event type/title/significant graph updates; `Draft` manages invalid text.
- State: node properties through graph queue; invalid keys in graph feedback.

### Timestamp editor

- Location: `Timestamp` under NodeEditor event time.
- Open: Edit time button.
- Controls: text date/time, native datetime picker, timezone input/datalist, Apply time, Set unknown, Cancel.
- State: local editing/raw/zone; graph eventTime and invalid dirty key; preferred zone in local storage.

### Occurrence controls

The NodeEditor exposes occurrence count, first/last occurrence timestamp editors for repeated or unknown activity, and derived duration. Labels sit above controls in a balanced responsive grid; narrow floating editors stack the fields and long timestamp labels ellipsize without overflow. Canvas cards show a compact count and range only for repeated/unknown events; single events retain the existing compact display.

### Presentation Window

`PresentationWindow` is rendered on the active investigation canvas as a non-modal right-side panel, initially collapsed to a narrow reopen rail. Its collapse control hides or expands the panel without changing saved presentation selections. The canvas positions the minimap beside the panel using the expanded/collapsed panel dimensions. The Selected events section lists every active-case event with independent timeline and event-details checkboxes; expanding an event exposes inclusion actions and property/observation checkboxes. Timeline preview shows only selected events, with known chronology, occurrence/range/duration labels and a separate unknown-timestamps group. Event details preview shows only selected values and observations. Clicking an event title focuses its floating editor. All controls are disabled during graph save/conflict/replay gates.

Event context menus also offer Include/Remove from presentation timeline and Include/Remove event details. The existing `Timeline` tab remains a complete case-wide derived view and is not changed by presentation selections.

The Event Editor's MITRE ATT&CK section uses the same shared `SearchField`, `Button` and `IconButton` controls as other event editing workflows. Search and tactic filtering show available technique/tactic pairs grouped under tactic headings. Select all visible, Clear, selection count, Cancel and Done controls are scoped to pending picker choices; existing mappings remain disabled. The shared panel reports distinct tactic/technique/event counts and technique rows expand to reveal event navigation links.

### Timeline tab

The sidebar exposes Timeline as an active-case tab. The page shows the case, display timezone, derived node/occurrence summary, Chronological and Activity ranges selectors, expandable event entries, canvas navigation actions, and a separate unknown-timestamps section. Activity rows allow horizontal scrolling for long spans.

The Timeline tab remains the complete case-wide derived view; the canvas Presentation Window is the selected-event preview.

### Analyst Conclusion dialog

- Location: `ConclusionDialog` in `src/features/cases/ConclusionDialog.tsx`, opened by the `Analyst Conclusion` action in the case three-dot menu or right-click context menu; there is no dedicated navigation tab.
- Controls: Verdict select; Investigation summary, Conclusion and reasoning, and Recommendations textareas; copy button beside each section; Copy conclusion; Export TXT.
- Behavior: all fields are optional and controlled as a conclusion-dialog draft until Save changes. Active-case saves route through `Graph.conclusion`; non-active saves route through the workspace controller’s locked `GraphPatch` command. Save feedback uses the existing dialog/workspace status.
- Export: stable headings in the order Verdict, Investigation summary, Conclusion and reasoning, Recommendations, separated by blank lines and ending with a newline.
- Empty/long/narrow content: empty text is valid, textareas resize vertically and wrap long content, and the page stacks action buttons on narrow windows. Clipboard failures show a manual-copy instruction.
- State and safety: conclusion data is embedded in the case record, isolated by case, included in workspace backup/restore, defaults for older cases, and participates in graph revision/undo/redo where edited through the graph. No automatic verdict or report generation is performed.
- Cancel/close: if the draft differs from the saved conclusion, the dialog asks for confirmation before discarding it. Escape follows the same guard.

### Case context menu

- Location: `Dashboard` card `onContextMenu` and `CaseContextMenu`.
- Controls: Analyst Conclusion, Open investigation, Rename / edit case and Delete case.
- Behavior: right-click prevents the card’s open action, positions a keyboard-focused menu, and closes on action, outside pointer-down or Escape.

### Developer Tools

Development builds add a sidebar entry with scenario cards, descriptions, approximate node counts, Generate actions, progress/status feedback and automatic opening of the generated case. It is absent from production builds.

Browser selectors use accessible names and existing structural classes: `Developer Tools`, scoped `Generate scenario`, `.react-flow__node`, exact `role=dialog` names for floating editors, and `.canvas-search` with scoped `Search canvas`/`Pivot value` textboxes. The global top-bar persistence status is scoped separately from Developer Tools’ transient status. Scenario readiness is based on the synthetic case breadcrumb, six rendered nodes and the top-bar `Local storage`/`Saved locally` status, not a transient generation message or fixed delay. Reload readiness returns to the dashboard, then reopens the persisted synthetic case before checking the canvas. Three browser runs passed; visual review found no Search/Pivot or details-panel clipping/overlap. Screenshots and Playwright JSON reports are generated under ignored `test-results/`.

### Canvas search and pivot

The canvas toolbar has Search and supports Ctrl/Cmd+F outside text inputs. The shared side panel is a compact, independently scrollable left-side panel below the toolbar; it switches between Search and Pivot, updates as the query changes, shows one result per matching node with content-driven height and safe wrapping, and focuses the selected node/editor while remaining open. Right-clicking a nonempty property value opens Pivot on value and Copy value actions. Clicking empty canvas closes the event editor but not Search/Pivot; clicking another node switches the editor.

### Investigation Checklist

The canvas toolbar includes a compact `Checklist` button showing completed/total tasks. It starts closed and opens a `FloatingWindow` with `className="checklist-window"` and `initialBounds` in `Canvas.tsx`; its content is `ChecklistPanel` in `src/features/canvas/ChecklistPanel.tsx`. The window has a header, progress count/bar, internally scrolling task list, empty state, editable titles, expandable notes, completion checkboxes, dedicated drag handles, before/after drop indicators, contextual actions, keyboard move-up/down controls, delete and add-task controls. Blank titles are rejected, valid edits autosave through `Graph.checklist`, and Escape or the close button closes the window without clearing persisted data.
- Window actions: `FloatingWindow` handles drag, resize, focus, minimize, restore and close. `Board` tracks checklist `open`, `minimized` and `layer`; the bottom `.dock` restores it while preserving the mounted `ChecklistPanel` editing state during minimization. The event editor can remain visible simultaneously.
- Task actions: `.checklist-drag-handle` starts HTML drag reorder; `.checklist-task.drop-before/drop-after` shows insertion placement. The More actions menu offers title focus, Move up, Move down and Delete task. Completion changes only the task flag, so ordering is preserved. Notes use native `details` disclosure and a textarea.
- Interaction boundary: the panel uses `nodrag`, `nopan` and `nowheel` classes and stops pointer/wheel/keyboard propagation so canvas selection, dragging, connections, zoom and shortcuts remain available. `Canvas.css` establishes `border-box`, flexible controls, scoped menu sizing, contained scrolling and no horizontal overflow. The navigation sidebar uses `.workspace-sidebar`; its dimensions are not inherited by canvas asides.

### Editor tabs

- Location: `NodeEditor` `tabs` array.
- Tabs: Properties, Observations, Attachments, Relationships.
- Handler: local `select(name)`.
- Counts: property counts by semantic section, attachment count from snapshot, relationship count.

### Properties tab

- Location: NodeEditor when tab is Properties.
- Controls: library field select, Add property, Extract fields; `PropertyRow` list.
- Handlers: create blank/library field and `graph.property`; extraction opens `Extract`.
- Visibility: evidence definitions are filtered from the add-library list; each property row is shown only for its mapped section.

### Observations tab

- Location: NodeEditor when tab is Observations.
- Control: Add observation button.
- Handler: adds blank longText observation through graph.
- Limitation: validation restricts observation role to text/longText.

### Attachments tab

- Location: NodeEditor when tab is Attachments.
- Component: `Attachments`.
- Interactions: picker/drop, image preview, description edit, download, remove.
- State: graph attachment patches and snapshot/pending feedback.

### Relationships tab

- Location: NodeEditor when tab is Relationships.
- Elements: related-event buttons and Edit relationship buttons.
- Handlers: related event `open(id)`; edge callback opens Board relationship dialog.
- State: no direct mutation until relationship dialog action.

### Property row/draft

- Location: internal `PropertyRow`/`Draft` in NodeEditor.
- Interactions: value editing, IOC marking/copying/removal and suggestions as implemented by the row.
- State: valid values project through graph; incomplete values remain local draft and mark graph invalid; closing/navigation is blocked while invalid.

### Extraction panel

- Location: `Extract` in `src/features/canvas/Extract.tsx`.
- Controls: payload source select, payload textarea, Preview fields, candidate checkboxes/name/type, Add selected fields, Cancel.
- Handlers: `extractFields`, `insertExtracted`, `graph.update`; source changes mark extraction draft invalid.
- Visibility: rendered from Properties tab while extraction is open.

## Output screens

### IOC collection / Observations / Significant events

- Location: `Outputs` in `src/features/Outputs.tsx`.
- Common controls: page heading, search field, status, source buttons.
- IOC: type selector, source-aware search, unique normalized indicator groups, grouped event and standalone provenance, Add IOC, Undo and Redo.
- Add/Edit: shared `Dialog` and `Button` primitives, visible labels and bounded controls; validates trimmed values, keeps drafts on failure, waits for the graph queue, and reports retryable save errors.
- Delete: confirmation dialog and retryable graph-save feedback. Copy, edit and delete controls are exposed only for standalone records; event-derived sources navigate to their event.
- State: reads the active snapshot and graph; search/type/status are local. Standalone changes use case-scoped graph patches, persistence revisions, undo and redo; event IOC markers remain independent.

### Attachments output

- Location: `Outputs` when page is Attachments.
- Controls: Undo, Redo, graph error/retry, case attachment dropzone, per-node attachment sections, legacy reference search when references exist.
- Handlers: graph history/retry; `Attachments` handles files; Source focuses nodes.
- Availability: page requires active case and graph; graph feedback controls pending/history buttons.

## Library screens

### Property library / Node templates

- Location: `Library` in `src/features/Library.tsx`; selected by `templates` prop.
- Elements: heading, New button, search, empty state, template cards or definition table, edit/delete icon buttons.
- State: records read from workspace store; query/form are local.
- Handlers: New/edit/delete set `FormState`; dialog calls workspace `definition`/`template`.
- Built-ins: locked persistence initialization runs `ensureBuiltins` before workspace data is loaded. Network properties and eight network templates appear in the same searchable/editable list and their properties can be selected in existing template and event forms. Known malformed built-in IDs are repaired with dependent references updated transactionally.

### Library dialog

- Location: internal `LibraryDialog`.
- Controls: name, event type (templates), description (templates), library-field select, Custom field, field name/type/role inputs, remove field, Cancel, Save/Delete.
- Handlers: validation functions, `workspace.template`/`workspace.definition`; `EventTypeInput` loads custom types.
- Conditions: delete shows confirmation; form disabled while saving; evidence fields/roles are filtered according to current field type.

### Save template dialog

- Location: `SaveTemplate` invoked from Canvas menu; delegates to `LibraryDialog` with a generated template from `newTemplate(source)`.
- State: creates a node template through workspace command; close returns to canvas.

## Backup screen

### Export workspace

- Location: `Backup` in `src/features/Backup.tsx`.
- Button: Export workspace → `workspace.exportBackup()` → `downloadBackup()`.
- Availability: disabled while reading/exporting/saving; errors shown locally.

### Restore workspace

- Location: Backup file label/input and confirmation `Dialog`.
- Flow: choose file → `readLocalFile` → `parseBackup` → preview counts → Replace workspace → `workspace.restoreBackup`.
- Conditions: input/buttons disabled while reading/saving/exporting; confirmation warns replacement is destructive; Cancel clears preview/error and dismisses workspace error.

### Query Library backup semantics

Version-5 backups include global Query Library records. Restoring versions 1–4 preserves the existing library because those backups have no library section; invalid version-5 records fail before the atomic transaction.

## Shared dialogs and controls

### `Dialog`

- Location: `src/components/ui.tsx`.
- Behavior: native `showModal`, backdrop, labelled heading, data-focus autofocus, close button, Escape cancellation unless busy.

### `Button`, `IconButton`, `SearchField`, `Message`

- Location: `src/components/ui.tsx`.
- Behavior: standardized button styling/type, icon labels/titles, controlled search input, and empty/status message layout.

### Case `Actions` popover

- Location: `src/components/ui.tsx`.
- Behavior: native popover anchored to case action trigger, positioned on toggle, focus-managed, hides on outside blur, executes supplied action.

### CSS-controlled interface

- `src/index.css`: global controls/dialog/popover primitives.
- `src/App.css`: shell/sidebar/dashboard/library/output/attachment layout and responsive behavior.
- `src/features/canvas/Canvas.css`: graph/editor/menu/dock visuals.
- `src/features/canvas/selection.ts`: modifier-click guard for selection-only node interactions.
- Styling does not itself change application state; availability is primarily React `disabled`, `hidden`, `inert`, `aria-current`, and conditional rendering.

### Investigation Analysis tab

- Location: `Investigation Analysis` navigation entry in `src/App.tsx`; page component `src/features/analysis/InvestigationAnalysis.tsx`.
- Visibility: active-case only. The page is lazy-loaded so the BlockNote bundle is not part of the normal application entry chunk.
- Controls: `Analysis` and `Rough Work` tab buttons. Analysis is marked as included in future reports; Rough Work is marked persistent and excluded by default.
- Editor: `src/features/analysis/BlockNoteEditor.tsx` renders native BlockNote formatting, slash menu, side menu, block movement, tables and code blocks. `BlockNoteView` is the only editing surface; no custom rich-text controls are added.
- State and persistence: two editor instances are kept mounted and visibility toggles on tab selection. Native editor state is local to each mounted instance; debounced document changes route to `Graph.documents`, then the existing revision-checked repository commit. Native editor undo/redo is separate from graph undo/redo and document patches do not create graph history entries.
- Boundaries: the safe BlockNote schema allows the native image block alongside approved text blocks; file/audio/video blocks and external uploads remain excluded. Content is validated as bounded JSON before persistence. Invalid save attempts leave the editor draft visible and show an error. The page uses the existing workspace lock, save status and conflict handling.

### Investigation Analysis insertion menus

- `BlockNoteEditor.tsx` derives current-case events from the `nodes` prop through `insertion.ts`; it does not query persistence per keystroke.
- Typing `@` opens `.analysis-inline-menu`, which ranks deduplicated property values and shows property labels plus associated-event count. Arrow keys, Tab, Enter, Escape and mouse selection are handled only while the menu is active.
- Typing any partial command after `/` opens the native BlockNote suggestion menu; matching is case-insensitive and keyboard selection works. The project commands (`event`, `query`, `timeline`, `ioc`, `mitre`) hand off to their existing scoped insertion dialogs. Typing `/event` opens `.analysis-event-menu` with `Search events, properties or values`; event rows show event type/time and sample properties. Selecting an event reveals `Search this event's properties`, Select all/Clear, format controls, preview and `Insert editable snapshot`.
- Typing `/query` opens the same native insertion popover for current-case Query properties and global Query Library records. Search spans name, language, literal text and source metadata; selections persist across filtering, with Select all visible, Clear, count, literal preview and Cancel. Query-only inserts a code block, Name and query adds a name paragraph, and Detailed adds name/language/source metadata plus the code block. Unsupported languages remain literal content with metadata.
- Typing `/timeline` opens a native timeline insertion popover in both Analysis and Rough Work. It searches event names/timestamps, optionally filters significant events, preserves multi-selection, shows UTC context and occurrence counts, and inserts chronological Table or Timeline list snapshots containing timestamps, event names, event types and optional counts only.
- The native BlockNote `/image` command and image paste/upload path are enabled in both documents. Local uploads create case-owned attachments and persist an `attachment:<id>` document reference; the resolver reads the blob through the graph so reopening the case does not depend on an object URL. Captions, resizing and removal remain the installed BlockNote image behavior.
- Lifecycle regression in `tests/application/graph.test.ts` exercises a native-shaped image document (including an undefined optional prop) with local attachment bytes through save, export/restore and case-isolation checks. Native Chromium verified file selection, rendered image and persistence after full reload. Paste, resize, caption and remove interactions remain unverified; Playwright cannot launch in this environment because of its known Chromium SUID sandbox blocker.
- The `/ioc` picker is bounded to 270px and scrolls internally, retaining search/source filters, selection state and preview/Insert controls within the editor viewport.
- IOC collection combines normalized event-marked and standalone case indicators while preserving distinct source rows and counts. `Add IOC` opens the shared-dialog type/value/description form; each standalone source provides Copy, Edit and Delete. Search/type filters cover values and source metadata. Changes use the existing Graph revision/history and IndexedDB path; event IOC markers remain independent.
- Typing `/ioc` opens the native Insert indicators dialog in Analysis and Rough Work. It combines event-derived and standalone values, supports search, All/From events/Standalone source filters, Select all visible, Clear, selection count, source context, optional source output and Text/Key-value/Table output. Selections survive search and source filtering; selected values and current output have a literal preview. The bounded dialog scrolls internally so the insert action stays reachable. Inserted values are editable snapshots.
- The canvas context menu adds a Missing telemetry marker through the shared dialog. Its form exposes Unknown, Exact time and Approximate range affected periods; exact input and both range endpoints are interpreted as UTC. Marker-associated graph edges render dashed.
- The popovers are scoped in `Analysis.css`, anchored within the editor shell, internally scrollable and overflow-safe. Inserted content is ordinary text or native paragraph/list/table blocks; it is not linked to the source event.

### Global Query Library prototype (F025 Stage 2)

- **Prototype:** `/tmp/soc-investigator-query-library-prototype/src/main.tsx` and `src/styles.css`; this is not production UI.
- **Layout:** `.library-layout` contains `.collection-pane` with search, language/category/tag filters and `.query-list`, alongside `.detail-pane` with read-mode or edit-mode query details.
- **Interactions:** `+ New query` opens the detail form; collection rows select a query; `Edit query`, `Save query`, `Cancel`, `Duplicate`, `Copy query` and `Copy text` are local prototype actions. The prototype supports keyboard-focusable native controls and responsive stacking below 680px.
- **State boundary:** `queries` is global prototype state persisted under `soc-investigator-query-library-prototype-v1` in localStorage. It is deliberately separate from synthetic case data and from Stage 1 case-owned Query properties.
- **Future integration boundary:** The production page is documented below. Library-to-event exchange and `/query` insertion are not present.

### Global Query Library production page (F025 Stage 2)

- **Location:** `src/features/QueryLibrary.tsx`, reached from the `Query Library` sidebar button in `src/App.tsx`; styles are scoped under `.query-library-*` in `src/App.css`.
- **Visibility:** Global page; it is enabled with no active case. It reads `workspace.store.queryLibrary` and does not read or mutate the active graph.
- **Collection pane:** `.query-collection` contains the `Search Query Library` searchbox, language/category/tag selects, clear filters control and `.query-list-row` records. Search spans name, description, category, language, custom language, query text and tags.
- **Detail pane:** `.query-detail` displays description, category, tags and a bounded monospace `.query-read-panel`. Copy, duplicate, edit and delete controls are in `.query-detail-actions`.
- **Dialog:** `QueryDialog` handles create/edit/delete, standard and custom languages, metadata, tags and multiline literal text. Cancel closes the draft without persistence; delete requires the dialog confirmation action.
- **Persistence boundary:** `workspace.query` calls the validated `queryLibrary` repository. Records have a revision; update/delete reject stale revisions. Database schema v5 adds the global store. Case deletion does not touch it.
- **Responsive behavior:** The two panes stack below 680px; query text wraps and scrolls internally. Browser regression captures desktop and narrow screenshots and checks document width containment.

### Library exchange prototype (F025 Stage 3)

- **Location:** `/tmp/soc-investigator-query-exchange-prototype/src/main.tsx` and `src/styles.css`; not production UI.
- **Save path:** Each synthetic Query property has `Save to Library`; the action opens `Save to Query Library` with name, language/custom language, category, description, tags and multiline text prefilled. Cancel discards the draft; validation feedback remains in the dialog; save prepends an independent synthetic library record.
- **Insert path:** `Insert from Library` opens a two-pane dialog with `Search library queries`, matching name/metadata/language/text, selectable records and a readable literal preview. `Insert editable snapshot` adds a new Query property to the event; cancel leaves both collections unchanged.
- **Boundaries:** Dialog state, drafts and notices are transient prototype state. No synchronized references, persistence, store, revision command or case mutation exists. The prototype intentionally demonstrates the UI contract and snapshot semantics before production integration.
- **Responsive behavior:** The picker stacks on narrow windows, query text wraps within bounded previews, and the review path should include long values and narrow layout containment.

### Library exchange production integration (F025 Stage 3)

- **Save control:** `src/features/canvas/NodeEditor.tsx` renders `Save to Library` for committed Query property rows. `saveQuery` copies the property name and structured value into a draft; `QueryLibraryDialog` in `src/features/QueryLibrary.tsx` exposes editable name, language/custom language, description, category, tags and multiline text.
- **Save handler:** `QueryLibraryDialog.submit` validates with `validateQueryLibraryRecord` and calls `workspace.query(item, 'create')`. The repository creates a new stable-ID record, so duplicate names remain separate. The source property is untouched and no graph history entry is created. Dialog errors remain visible; success is reported in the Event Editor status line.
- **Insert control:** The Properties toolbar in `NodeEditor.tsx` renders `Insert from Library`. `QueryLibraryPicker` searches the current `workspace.store.queryLibrary` collection across name, metadata, language, tags and text, shows language/category/description and a bounded literal preview, and disables insertion if the selected record disappears while open.
- **Insert handler:** `insertQuery` clones the selected `QueryValue`, creates a fresh property identity using the library name, and routes it through `graph.property`. This preserves the active case, graph revision protection and event undo/redo. The library record remains independent; deletion or later edits do not update the event property.
- **Focus and boundaries:** Both surfaces use the existing native `Dialog`, Escape/cancel behavior and focus conventions. Query text wraps and previews scroll internally. The exchange dialog is outside the canvas event-card interaction boundary and has no React Flow state.

### Query properties in the Event Editor

- Location: `src/features/canvas/NodeEditor.tsx`, inside the existing Properties tab and `PropertyRow`.
- Creation: `Add Query property` creates an empty structured Query field directly; `Add property` remains available for generic fields. Multiple Query rows are supported like ordinary properties.
- Editing: `QueryEditor` renders `Query language`, optional `Custom language name` for `Other`, and a wider, taller monospace query textarea. Long lines scroll within the field. Valid structured values route through `Graph.property`; incomplete drafts remain local/invalid feedback and are never coerced into strings.
- Read mode: the row displays `language · Query`, a Copy value action that copies only the query text, and a native `<details>` disclosure for long text. The existing Edit/delete/focus conventions remain in place.
- Boundaries: Query rows do not expose IOC marking or Pivot on value. Query text is shown as literal text in Search, Presentation, Timeline and `/event` snapshots; `@` autocomplete excludes the entire Query value. `Canvas.css` owns narrow-width grid collapse, monospace sizing and internal scrolling.
- Library fields: `Use a library field` is a searchable combobox filtering field name and data type, with arrow-key browsing, Enter selection and Escape close/return focus. `evidenceRef` fields are excluded from this event-property picker.


## ADW-009 cloud adaptation

Workflow-only navigation has no product UI. Admission and completion behavior is
documented in `SYSTEM.md`; the supported operator path is authorize batch,
checkpoint, admit the next eligible task, and run the completion gate before a
final handover.

### Missing telemetry canvas marker

The existing canvas context menu exposes `Add missing telemetry`. The form has
Title, Expected log source, Reason / Description, Cancel and Save marker. Saved
markers render as amber dashed rectangles labelled `Missing telemetry`; their
context menu provides edit and delete. Marker cards remain on the existing
React Flow canvas and use the existing handles for evidence-gap associations.

### Shared workspace panel

The right rail is `PresentationWindow`. Its tab strip exposes Presentation and
MITRE ATT&amp;CK; clicking the active tab collapses the rail. The collapsed rail
retains both readable vertical labels and the expand control. Presentation
content remains independently scrollable and the minimap stays outside the
expanded rail.

### MITRE mapping editor

Inside the Event Editor Properties tab, the collapsible MITRE ATT&amp;CK section
lists mapped technique ID/name and tactic with remove controls. Add mapping
opens an inline picker with Search MITRE techniques, tactic filter, hierarchy
labels, selectable rows, selected count, Cancel and Done. The picker scrolls
within its bounded region and uses the bundled offline catalogue.

### MITRE visualization and insertion

The shared panel's MITRE tab shows distinct tactic, technique and event counts,
groups techniques under tactic headings, and expands each technique to expose
source-event focus links. It has an explicit empty state. In either document editor, typing `/mitre`
opens **Insert MITRE ATT&amp;CK mappings** with search, tactic filter, grouped
technique rows and mapped-event counts, Select all visible/Clear, optional source
events, output format, preview and Insert controls.

Approved cloud batches use existing state/workflow/commit helpers. Website verification uses playwright.website.config.ts and website-tests; extension tests remain separate. Cloud telemetry is optional and stale measurements are advisory only. See SYSTEM.md for sequential execution, delegated UI design, recovery and acceptance policy.


### Timeline insertion controls

In Analysis or Rough Work, `/timeline` opens event search and significant-only
filtering, preserves selections across filters, and supports Select all visible
and Clear. Selected events preview chronologically in UTC. The analyst chooses
whether to include occurrence counts, then inserts a Table or Timeline list.
