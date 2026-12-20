# BATCH-001 — Functional and Architecture Requirements

These requirements preserve the approved feature decisions for execution after
the batch gate is opened. All inserted content is an ordinary editable snapshot.
No feature may execute queries, send investigation data externally, infer
maliciousness, create live references, or weaken case isolation, validation,
revision protection, backup, undo/redo or offline operation.

## B001-01 Query insertion

Complete F025 Stage 4 using the existing native BlockNote slash-command path in
Analysis and Rough Work. `/query` accesses current-investigation Query
properties and global Query Library records, searches name, language, literal
content and source context, supports multiple selection across both sources,
preserves selection while searching or switching sources, and provides Select
all visible, Clear, selection count, literal preview, Cancel and Insert.

Output formats are Query only, Name and query, and Detailed. Each produces
editable native content with Query only as a code block and Detailed including
name, language, source and code block. Supported syntax highlighting is reused.
Unsupported languages fall back to plain text while retaining content and
metadata. Long queries scroll inside the dialog. Deleted or modified sources,
investigation changes, cancellation, persistence, backup restore and undo/redo
must be safe.

## B001-02 Standalone IOC management

Extend the case-scoped IOC collection so indicators can exist without an event.
Support stable identity, data type, value and optional description/source,
create, edit, delete, copy, search and filters. Unify standalone and
event-derived indicators with existing type-aware normalization and grouping.
Matching normalized type/value pairs form one unique group while source records
remain independent. Show event-derived occurrences, distinct source events and
standalone records separately. Marked-property occurrence counts are not event
counts.

The Indicators page gains unique count and Add IOC while preserving search,
filters, grouped cards/rows, event navigation and standalone provenance and
edit/delete controls. Standalone deletion never removes event markings, event
deletion never removes standalone records, and case deletion removes owned
standalone records. Preserve validation, isolation, persistence, backup,
migration, undo/redo and revision protection. No global IOC library, threat
intelligence integration or automatic classification.

## B001-03 IOC editor integration

Extend existing `@` autocomplete with standalone values while preserving normal
event-property autocomplete, matching, deduplication, keyboard navigation and
literal insertion. Add `/ioc` with All, From events and Standalone filters,
multiple selection, search, selection count, Select all visible and Clear.
Selections survive filtering. Output is comma-separated inline values, Text or
Key-value, and native editable table, with optional source information. The
Insert Indicators of Compromise dialog uses bounded rows, preview, Cancel and
Insert. Mixed sources, duplicate values, cancellation, editor selection,
formatting, undo/redo, persistence, stale selections and cross-case isolation
must remain safe.

## B001-04 Timeline insertion

Add `/timeline` using existing Timeline domain logic. Search events, filter
significant events, select one or many, Select all visible, Clear, preserve
selection while filtering, and preview chronological order. Provide Table and
Timeline list output and optional occurrence counts. Rows show title, timestamp
or Unknown, event type and occurrence count. Include explicit timezone context.
Insert high-level editable snapshots with timestamps, names and optional counts.
Do not add observation/property columns, infer chronology for identical times,
invent timestamps or causal relationships, or include missing-telemetry markers.

## B001-05 Native BlockNote image support

Use the installed BlockNote version's actual native image capabilities in both
documents, including `/image`, local upload, supported clipboard paste,
resizing, captions and removal. Reuse local binary/attachment storage with
stable local references, offline behavior, ownership, limits, validation,
cleanup, reload, case reopening, backup restoration and undo/redo. Do not store
large base64 payloads in document JSON, delete referenced binary data, add
external hosting, or expand into general file/audio/video editing. Canvas
screenshot generation is excluded.

## B001-06 Missing telemetry nodes

Implement F022 as a visual evidence-gap annotation, never a confirmed event.
Create, edit, delete, move, connect, leave disconnected, search, persist,
backup and undo/redo markers. Add “Add missing telemetry” to the existing canvas
context menu. Use a dashed rectangular node with muted amber treatment,
Missing telemetry label, title and concise reason. Marker connections are dashed
and represent association with an evidence gap. The lightweight editor contains
required title, optional expected source, reason/description, affected period,
Cancel and Save marker, with unknown/partial times preserved.

Markers have stable identity and explicit domain semantics. Handle relationships,
case deletion, migration, backup, undo/redo and revision safety. Exclude them
from ordinary event counts, timelines, IOC collection and event-only insertion.
No automatic gap detection, custom event properties, IOC/query properties,
management page, status system or deferred grouping reactivation.

## B001-07 Shared workspace panel

Convert the existing right Presentation panel into a shared collapsible panel
while preserving Presentation. The right rail contains Presentation and MITRE
ATT&CK tabs. Expanded content sits immediately left of the rail. Clicking an
inactive tab replaces content, clicking the active tab collapses, and switching
preserves Presentation selections. Keep canvas, minimap, controls, Search/Pivot
and floating windows usable. Provide independent scrolling, readable vertical
labels, keyboard access and narrow-window containment. Do not add a separate
MITRE page, extra floating window or empty future tabs.

## B001-08 MITRE ATT&CK event mapping

Add manual event-level Enterprise ATT&CK mapping. Bundle a versioned official
offline catalogue with verified dataset version, licensing, attribution and
bundle-size review. If acquisition is blocked, record the blocker and do not
invent data. Support tactics, techniques, sub-techniques, multiple mappings and
tactics, analyst-selected tactic, removal and search by tactic/name/ID.

Mapping identity is event+tactic+technique. A sub-technique does not create a
parent mapping, and a technique does not assign every tactic. Add a collapsible
MITRE section in the event editor with existing mappings, Add mapping and remove.
The picker supports search, tactic choice, hierarchy, multiple selection, count,
Cancel and Done. Persist through reload, reopen, backup, undo/redo and revision
conflicts. Do not infer maliciousness or classify events.

## B001-09 MITRE ATT&CK visualization

Show current-investigation mappings in the shared panel. Derive data from actual
mappings and show mapped tactics, unique techniques and distinct mapped events.
Group techniques vertically by tactic with ID, name and associated event count.
Selecting a technique reveals events and selecting an event navigates to its
canvas node. Handle empty cases, long names and narrow panels. Counts represent
analyst mappings, not severity, confidence, coverage or a full matrix.

Mappings must be cleaned up safely when an event or case is deleted. Cleanup
must preserve appropriate undo/redo, backup restoration and revision protection.

## B001-10 MITRE ATT&CK editor integration

Add `/mitre` to Analysis and Rough Work. Search current mappings, select
tactic-specific mappings, Select all visible, Clear, preserve selection,
preview, and output Table, Text or Inline with optional source-event information.
The dialog title is Insert MITRE ATT&CK mappings. Rows show technique ID/name,
tactic and event count. Preserve tactic-specific meaning, insert editable
snapshots, keep source changes from mutating documents, support undo/redo,
persistence, cancellation and cross-investigation isolation.

## B001-11 combined verification

After B001-01 through B001-10 are engineering verified, test Query, IOC,
`@`/slash commands, images, missing telemetry, graph relationships, shared
Presentation/MITRE tabs, case switching, persistence, backup/restore, undo/redo
and revision protection together. Use deterministic Developer Tools scenarios
where useful and preserve all existing behavior.
