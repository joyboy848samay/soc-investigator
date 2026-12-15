# V1 limitations and verification boundaries

This inventory comes from source inspection. **Confirmed** describes code paths or absent controls. **Possible** describes symptoms to reproduce before treating them as defects. **Unverified** means a browser check is still needed. See the [verification matrix](FEATURE_VERIFICATION.md) for individual requirements.

## Confirmed scope and implementation limits

### Data ownership and recovery

- **One writer per extension origin.** The exclusive `soc-investigator:workspace` Web Lock covers initialization, seeding and all writes. A competing tab is blocked completely, including reads. There is no read-only browsing or automatic takeover. Close the owner after saving, then **Retry**. A browser without Web Locks cannot open the writable workspace. [Lock implementation](../src/platform/workspaceLock.ts)
- The [toolbar worker](../public/background.js) can focus an extension tab when context discovery works. It chooses a matching tab by URL and tab ID, without checking which tab owns the lock. Discovery and focus failures fall back to opening another tab.
- The [last case preference](../src/app/bootstrap.ts) stores an ID locally. Startup reopens a matching case, even if you were viewing the dashboard, an output or settings. Missing IDs fall back to Cases. A preference error can prevent automatic return while IndexedDB remains accessible.
- Browser storage is profile- and origin-specific. Development server, preview and unpacked extension data can differ. Storage clearing, profile deletion, extension removal or an identity change can lose access. No synchronization, automatic backup, encryption layer or collaboration service is included.

### Saving, drafts and history

- Accepted graph changes can appear before the database transaction commits. The [queue](../src/application/graph.ts) delays typing and view changes by about 400 ms. Blur, Save now and hiding the page request a flush. [Page lifecycle handlers](../src/main.tsx) request an unload warning for pending or invalid graph edits. Browser termination, forced reload and crashes can bypass both. Only committed records can be reloaded.
- Invalid inline values live in editor state. Correct or revert them before closing the editor or navigating. A changed evidence form requires submission or cancellation. Modal case and library forms, rename prompts and relationship labels also require explicit submission. The graph unload guard does not cover every unsubmitted form.
- A failed graph write pauses dependent writes. Retry is available for ordinary storage failures. A revision conflict requires manually preserving needed text, reloading and reviewing the committed state. There is no draft recovery file, conflict merge or automatic retry. Navigation and export can remain unavailable until resolved.
- History is bounded to 50 committed graph actions in the active session. Adjacent edits may be coalesced. Viewport updates, selection, window geometry, global definitions, templates, case management and restore are outside graph undo. A new edit clears redo. Reopening a case from its card, editing active case metadata, switching cases, restoration or restarting can replace the graph controller and reset history. Visiting a review page alone retains the controller. [Workspace commands](../src/application/workspace.ts)
- Graph replay waits for persistence before changing the visible graph. While graph or viewport writes are pending, undo/redo requests are blocked. A failed replay needs recovery before additional edits. Deleting a case or replacing the workspace has no undo.

### Graph and editor

- Nodes are manually arranged. New events can be nudged right to avoid nearby cards. There is no global layout, chronology enforcement, snapping or automatic relationship discovery. A line has a direction and optional text label. Changing endpoints requires disconnecting and reconnecting.
- Multiple selection supports movement. There is no custom bulk edit, bulk delete or group context menu. Delete and Backspace graph deletion and double-click background zoom are disabled. Escape clears selection or dismisses menus in the applicable context. A window's **×** closes it. [Interaction reference](KEYBOARD_SHORTCUTS.md)
- Floating windows are scoped to the mounted canvas. Leaving the page removes them. Minimized editors retain their contents while mounted. Move and resize are pointer interactions with no dedicated keyboard geometry controls. The dock, tabs and window bounds are temporary.
- The event picker accepts exact UTC or unknown time. Imported approximate times can be displayed with an approximation sign. There is no range, original-text or source-zone editor. Entering an exact time or choosing unknown replaces the prior time object. Use **Set unknown** rather than relying on clearing the picker.
- The significant-events view filters explicit flags without chronological sorting. It supplies no timeline or causal ranking. The IOC collection groups explicit marks and copies an individual original string. It has no separate IOC file export. Output navigation opens the node, without selecting the exact source property or tab. [Output pages](../src/features/Outputs.tsx)

### Reuse, suggestions and evidence

- Library entries are global snapshots. New templates from events carry field labels and event type, which can themselves reveal incident details. Review them before saving. Editing a definition leaves old template and node snapshots intact. Templates permit adding and removing fields, with no drag-to-reorder control.
- [Value suggestions](../src/features/canvas/fields.ts) use a browser datalist, exact stored strings, matching type and role, plus a shared definition or matching field name. Matching includes some attributes. The sensitive-text filter checks a limited set of patterns and can hide legitimate values or miss secrets. Browser autofill is separate. Avoid entering secrets.
- Evidence is a text citation. There is no attachment upload, source retrieval, local path reading, file verification or custody tracking. Duplication can link to the same evidence record. Unlinking or deleting a node retains the case record. Deleting a citation requires removing every link.
- Only the node editor offers evidence management. With no remaining nodes, unlinked citations are still visible on **Evidence**. To manage them individually, open or create a node and use **Evidence → Case references**.

### Backup boundaries

- **Backup and settings** provides full JSON export and replacement. No per-case transfer, merge, automatic schedule or other settings are implemented. File contents are plaintext. A valid document can still contain incorrect analyst statements. Validation does not authenticate the source.
- The [validator](../src/domain/backup.ts) requires format version 1 and database schema version 1. Limits include 25 MiB, 50,000 top-level records combined, 1,000 nested fields per event or template, 100,000 characters per string and a nesting guard. Normal editing does not enforce all backup size limits. A workspace can outgrow export limits.
- Export reads committed data and initiates a browser download. The app cannot attest that the browser wrote the file. Check downloads before replacement. A successful restore drops the last-case selection and returns to Cases. Validation or transaction failure should preserve the existing workspace. Keep an independent copy.

## Possible usability issues to reproduce

| Situation | Why it may matter | How to check |
| --- | --- | --- |
| Select a large branch with Shift-drag | React Flow selects incident edges. The toolbar renders one identically labeled **Edit relationship** control per selected line. | Box-select a hub. Verify source and target names in each dialog before changing a line. |
| Jump from an output on a small screen | The editor and the fixed zoom/offset may cover the source card. Long names can be clipped. | Jump to a distant event with the rail expanded, then minimize the editor and check selection. |
| Several minimized editors contain a bad field | The board warning can be generic. A blocked draft can be hidden under a different tab. | Leave an invalid IP, change tabs, minimize, then locate the original row and choose **Revert**. |
| Save a node structure while graph changes are pending | The menu disables template saving while the graph is busy or has invalid drafts. | Wait for the save, resolve drafts and reopen the menu. |
| Large cases or backups | Suggestion scans, repeated property checks and in-memory JSON processing may delay interaction. | Measure typing, opening, filtering and export using synthetic data of representative size. No performance target has been verified. |
| Browser-native input behavior | Date format, datalist counts, clipboard permissions, popover dismissal and keyboard focus can differ across platforms. | Compare mouse and keyboard entry on target systems, including pasted values, UTC times and clipboard denial. |

## Build warning

Vite can report `MODULE_LEVEL_DIRECTIVE` for `"use no memo"` in `react-compiler-runtime@1.0.0`, reached through `@xyflow/react@13.1.0`. The directive opts out of React Compiler optimization. The [Vite configuration](../vite.config.ts) does not enable that compiler pass. The warning was nonblocking in the production build. Reassess if compiler tooling changes. See [README](../README.md).

## Unverified in Brave

No manual browser pass is recorded here. Vitest, fake IndexedDB and injected lock callbacks cannot demonstrate actual browser lifecycle behavior. In a disposable profile, verify extension loading and rapid toolbar clicks, second-tab refusal and retry, real storage over restart, focus and drag gestures, failure recovery, file download and replacement. Run the [synthetic incident](INVESTIGATION_WALKTHROUGH.md) end to end and record the Brave version, platform, build and observed results separately.
