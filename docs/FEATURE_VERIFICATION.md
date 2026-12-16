# V1 feature verification

The [approved list](FEATURES.md) contains 23 requirements. Each row below links an implemented path to a repeatable acceptance check. **Manual acceptance checks are pending.** A headless Brave smoke test exercised new-event title focus and XML preview/insertion. Expected results are targets, not observations. Automated references identify assertions found in the repository, including partial coverage. No listed test drives a loaded Brave extension.

## How to use this matrix

1. Build the current checkout and load **dist** in an isolated Brave profile using the [README](../README.md). Record the commit and any local changes, Brave and OS versions, date and tester.
2. Use the [walkthrough](INVESTIGATION_WALKTHROUGH.md) for the FIN-WS07 case, source records and values. Create a second case called **Control** with different identifiers. Wait for accepted edits to save before navigation. Use disposable copies for destructive tests.
3. Run `npm run check` for Vitest and production build, and `npm run lint` separately. To run a subset, use e.g. `npm test -- tests/application/graph.test.ts`. Test references below are file keys followed by the starting line of the relevant test.
4. For each row record the observed result and any reproduction steps. A passing transaction test leaves the corresponding browser interaction to verify.

### Test key

| Key | File and coverage |
| --- | --- |
| W | [workspace.test.ts](../tests/application/workspace.test.ts) — startup, application commands, expiry, backup |
| G | [graph.test.ts](../tests/application/graph.test.ts) — graph edits, saving and replay |
| R | [repositories.test.ts](../tests/persistence/repositories.test.ts) — Dexie transactions and simulated locks |
| V | [validation.test.ts](../tests/domain/validation.test.ts) — types, validation and factory |
| O | [outputs.test.ts](../tests/domain/outputs.test.ts) — grouped indicators and case-derived data |
| B | [backup.test.ts](../tests/domain/backup.test.ts) — envelope, ownership and bounds |

Source paths below are relative to [src](../src/). Most investigation writes run through [graph commands](../src/application/graph.ts), [workspace state](../src/application/workspace.ts) and [repositories](../src/persistence/repositories.ts).

## Case management

| ID and feature | Implementation | Automated | Manual steps | Expected behavior | Remaining gap |
| --- | --- | --- | --- | --- | --- |
| CM-01 Case lifecycle | features/cases/Dashboard.tsx, CaseDialog.tsx, application/workspace.ts | W55, W112, W123, R181, R219 | Try an all-space name. Create two cases. Open, rename and reopen one. Cancel deletion, then confirm on a disposable case with linked nodes. | Blank name rejected. Rename keeps identity. Cancel preserves records. Confirm removes only that case and dependents. | Modal focus, card menu and visible rollback in Brave. |
| CM-02 Description and offense reference | features/cases/CaseDialog.tsx, Dashboard.tsx, App.tsx | W55, R71 | Add SYN-1042 and a description. Search each text. Clear the reference and reload. | Matches appear in both layouts. Header and saved metadata reflect edits. | Search, long text and header truncation lack UI tests. |

## Investigation canvas

| ID and feature | Implementation | Automated | Manual steps | Expected behavior | Remaining gap |
| --- | --- | --- | --- | --- | --- |
| IC-01 Node lifecycle | features/canvas/Canvas.tsx, NodeEditor.tsx, components/FloatingWindow.tsx | G44, G71, R103, R181 | Add two cards, edit titles and times, compare windows, move one, delete it with a line attached and reopen the case. | Remaining event is intact. Deleted node and incident lines are gone. | Window layering, resizing, dock and drag release. |
| IC-02 Connect and disconnect | features/canvas/Canvas.tsx, application/graph.ts, domain/validation.ts | G44, R103 | Drag bottom to top. Attempt the same pair and a self-link. Add a label, inspect both editors and disconnect. | Only the valid link persists. Both directions of inspection agree. Disconnect retains both events. | Handle hit areas, click-to-connect and edge dialogs. |
| IC-03 Independent and interconnected groups | application/graph.ts, features/canvas/Canvas.tsx | G44, R103 | Create an isolated event and two siblings. Connect the isolated event. Add a reverse link and reload. | Branches, separate groups, multiple parents and cycles are allowed. | Visibility of opposite lines and dense layouts. |
| IC-04 Pan, zoom and minimap | features/canvas/Canvas.tsx, application/graph.ts viewport, persistence/repositories.ts updateViewport | R71, G44, W300 cover stored viewport only | Drag background, wheel, pinch, drag and scroll minimap, fit view, pan again and reopen. | View changes independently of node coordinates, case revision and graph history. Last stored view returns. | All gestures and device-specific wheel behavior. |
| IC-05 Undo and redo | application/graph.ts history and persist, features/canvas/Canvas.tsx | G44, G71, G91, G166, W172 | Move a group, delete a connected node, undo twice, redo and edit. Try shortcuts inside and outside a text field. | Moves and lines recover together. New edits clear redo. Text editing retains native undo. | Keyboard focus, 50-entry boundary and actual storage errors. |

## Smart properties

| ID and feature | Implementation | Automated | Manual steps | Expected behavior | Remaining gap |
| --- | --- | --- | --- | --- | --- |
| SP-01 Custom typed fields | features/canvas/NodeEditor.tsx, fields.ts, domain/validation.ts | V12, V35, G147 | Add a port, try 65536, revert, enter 0. Add a false boolean. Change a populated field to an incompatible type. | Bad input remains correctable. Zero and false survive. Incompatible edits are rejected. | Native input controls and preserving caret/draft on blur. |
| SP-02 Global property library | features/Library.tsx, persistence/db.ts, application/workspace.ts | R240, W172, W278 | Create Session ID. Reuse it on a node, rename then delete the definition and restart. | Existing snapshot retains its original structure. Removed definition stays deleted. | Search, form validation feedback and confirmation controls. |
| SP-03 Case suggestions | features/canvas/fields.ts suggestionCounts, NodeEditor.tsx | G147 partial, W147 case switching | Repeat a matching IP field across two events. Pick the suggestion. Check a sensitive field and repeat in empty Control. | Compatible values are selectable without inherited IOC flags. No foreign-case or filtered values. | Native datalist rendering, occurrence labels and browser autofill. |
| SP-04 Explicit IOC marking | features/canvas/NodeEditor.tsx, domain/validation.ts, application/graph.ts | G71, V35, R157 | Mark an IP. Change its value, undo, then change role or type. Try marking a port and a blank value. | Changing stored value, type or role clears the mark. Undo restores it. Invalid marks fail. | Individual role-only changes and button feedback. |
| SP-05 Observations and attachments | NodeEditor.tsx, Attachments.tsx, graph.ts | graph.test.ts attachment persistence, replay and failure cases | Paste a screenshot, add a case file, download and restore both from backup. | Correct names, bytes, descriptions and case ownership. | Native clipboard, drop, preview and quota behavior. |

## Analyst productivity

| ID and feature | Implementation | Automated | Manual steps | Expected behavior | Remaining gap |
| --- | --- | --- | --- | --- | --- |
| AP-01 Reusable templates | features/Library.tsx, features/canvas/Canvas.tsx, domain/nodeFactory.ts | V53, W172, W278, R240 | Make a template with library and custom fields. Use it independently and as a child. Edit and delete the template. | Fresh events have separate IDs and empty fields. Only the child gets a new line. Existing snapshots survive. | Dropdown availability and field ordering in UI. |
| AP-02 Save event structure | features/Library.tsx SaveTemplate, domain/nodeFactory.ts templateFields | O34, R240, W278 partial | Save a populated event with evidence, time and IOC as a new template. Inspect template fields in a synthetic export. | User supplies a new name. Template contains structure, without actual event values, links, marks or time. | No automated end-to-end dialog submission. Review labels for incidental sensitive text. |
| AP-03 Copy structure | features/canvas/Canvas.tsx, application/graph.ts copy, domain/nodeFactory.ts | V53, W172 | Copy a significant event with notes, evidence and connections. Inspect all tabs. | New same-case node has field snapshots, empty values, unknown time, no marks or edges. | Placement and menu behavior. |
| AP-04 Duplicate values | domain/nodeFactory.ts | workflow.test.ts, W172 | Duplicate a marked event with time, notes, payload and attachments. Undo and redo. | Ordinary values and their marks survive. Event-specific fields clear and relationships stay with the source. | Compare the original and reopened duplicate. |

## Investigation outputs

All three use [domain selectors](../src/domain/outputs.ts), [output pages](../src/features/Outputs.tsx) and [source navigation](../src/features/canvas/Canvas.tsx). Evidence review is also covered by SP-05.

| ID and feature | Implementation | Automated | Manual steps | Expected behavior | Remaining gap |
| --- | --- | --- | --- | --- | --- |
| IO-01 Collect marked indicators | outputs.ts indicators, Outputs.tsx IOC collection | O16, G71, W300 | Mark equivalent IPv6 spellings. Filter to IP, copy each original, jump to a source and unmark both occurrences. | One group keeps both source strings. Final removal drops the group. | Clipboard permission, filtering, viewport and editor focus. |
| IO-02 Collect observations | outputs.ts observations, Outputs.tsx Observations | O34 | Add identical notes on different events and a whitespace-only note. Search, follow a source and revise one. | Two nonblank sources remain independent. Revision appears on return. | Search and return to the correct editor tab require inspection. |
| IO-03 Significant events | features/canvas/NodeEditor.tsx, Canvas.tsx, outputs.ts significant | O34, G166 | Bookmark a known-time and an unknown-time event from different controls. Follow a source, unmark it and review again. | Only marked events appear. Unknown time stays unknown. | Bookmark visibility and timestamp presentation. |

## Data management

| ID and feature | Implementation | Automated | Manual steps | Expected behavior | Remaining gap |
| --- | --- | --- | --- | --- | --- |
| DM-01 IndexedDB persistence | persistence/db.ts, repositories.ts, platform/workspaceLock.ts | R71, R240, R280, R296, W94 | Save a graph. Open a second extension tab, close the owner after saving, retry in the second tab, then restart Brave. | One writable session. Fresh committed data and library remain available. | Actual Web Locks, service-worker suspension, focus and IndexedDB durability. |
| DM-02 Autosave and reopening | main.tsx, app/bootstrap.ts, application/workspace.ts, graph.ts | W55, W81, W147, W263, G113, G136 | Edit rapidly, blur, wait, reopen. Delete the active disposable case and reload. Exercise failure and retry in a controlled test environment. | Latest committed edit returns. Missing case falls back to dashboard. Failed writes retain drafts. Conflicts require reload. | Real crash timing and browser quota errors. Uncommitted recovery is outside the guarantee. |
| DM-03 Backup and restoration | features/Backup.tsx, platform/files.ts, domain/backup.ts, persistence/repositories.ts | B28, B40, W172, W223, W248, W278, W300 | Export, inspect the record arrays and encoded attachments, reject a wrong-version copy, cancel a valid preview, then restore in a disposable profile. | Invalid/canceled input preserves data. Valid replacement returns to Cases with fresh history. | Real downloads, file picker, large-file behavior and disk failure. |
| DM-04 Case isolation | application/workspace.ts, graph.ts, persistence/repositories.ts, domain/backup.ts, outputs.ts | R103, R181, W147, W263, B40, O16 | Switch between FIN-WS07 and Control. Inspect suggestions, citations, marks and source links. Delete only Control. | No cross-case graph data. Shared definitions/templates remain. Original graph is intact. | Multi-window switching, delayed input and stale focus under real browser timing. |

For release review also check the built manifest, lack of app-initiated network activity, browser restart and the complete [synthetic handoff](INVESTIGATION_WALKTHROUGH.md). Record failures and skipped checks alongside the environment.
