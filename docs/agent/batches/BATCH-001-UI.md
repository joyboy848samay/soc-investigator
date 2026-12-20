# BATCH-001 — Approved UI and Usability Specification

Use existing application components, typography, controls, spacing, dialogs,
floating windows, BlockNote conventions and accessibility standards. Global
theme work and broad refinement belong to Batch 2.

## Shared insertion dialogs

Query, IOC, Timeline and MITRE dialogs use searchable selectable rows, visible
selected state, selection count, Select all visible, Clear selection, bounded
scrollable results, literal or structured preview, Cancel and explicit Insert or
Done. Confirmation is disabled without a valid selection. Empty states explain
the next action. Dialogs handle deleted/changed records safely, preserve focus,
support keyboard operation and leave editor content untouched on cancellation.
Selections persist across searches and filters. Inserted material is ordinary
editable BlockNote content.

## Query dialog

Title: **Insert Queries**. Tabs: **Current investigation** and **Query Library**.
Place search below the tabs. Rows show query name, language and source event or
library context. Show selection controls, output format, preview, Cancel and
Insert. Long query text scrolls within the dialog.

## IOC page and dialog

The Indicators of Compromise page displays unique count, Add IOC, existing search
and type filters, and grouped indicator cards or rows. Each group shows value,
type and source information. Event-derived sources navigate to canvas events.
Standalone sources show manually added provenance and edit/delete controls.
Both sources may appear in one group. The `/ioc` dialog is titled **Insert
Indicators of Compromise**, with All, From events and Standalone filters, search,
rows containing value/type/source summary, output controls, optional source
information, preview, Cancel and Insert.

## Timeline dialog

Title: **Insert Timeline**. Include search, Show significant events only,
selectable rows showing event title, timestamp or Unknown, event type and
occurrence count, selection controls, output format, Include occurrence counts,
chronological preview and explicit timezone context.

The `/timeline` command is available in both Analysis and Rough Work. Its output
contains timestamps, event names and optional occurrence counts, without
observation or property columns.

## Images

Use BlockNote's native `/image` insertion and image controls. Do not add a custom
image editor, separate picker or management page. Preserve local references and
normal editor controls.

## Missing telemetry

Extend the canvas context menu with Create event, Create from template and Add
missing telemetry. Render markers as dashed rectangles with muted amber warning
treatment, Missing telemetry label, title and concise reason. Use dashed marker
connections. The lightweight form has required Title, optional Expected log
source, Reason / Description, Affected time period, Cancel and Save marker.

## Shared workspace panel

The rightmost vertical rail contains Presentation then MITRE ATT&CK. Expanded
content appears immediately left of the rail. Both tabs remain accessible when
collapsed. Clicking Presentation opens the existing interface. Clicking MITRE
opens the mapped-technique visualization. Clicking the active tab collapses the
panel. Preserve Presentation selections, canvas access, independent scrolling,
vertical-label readability, keyboard access and narrow-window behavior.

## MITRE mapping editor

The event editor contains a collapsible MITRE ATT&CK section with existing
mappings, technique ID, name, tactic, Add mapping and removal. The picker has
search, tactic selection, technique/sub-technique hierarchy, multiple selection,
selected count, Cancel and Done in a readable layout without unnecessary nested
panels.

## MITRE visualization and insertion

The shared panel uses compact vertical tactic sections. Each technique shows ID,
name and event count. Selecting it reveals associated events. Selecting a source
event navigates to its canvas node. The `/mitre` dialog is titled **Insert MITRE
ATT&CK mappings**. Rows show technique ID/name, tactic and associated event
count. Table, Text and Inline formats, optional source information and an
insertion preview are required. Tactic-specific meaning remains visible when a
technique is mapped under multiple tactics.

## Accessibility and containment

All controls require predictable names, keyboard focus, Enter/Escape behavior,
visible focus and native dialog semantics. Long content wraps or scrolls inside
the intended region. Panels define deliberate scroll areas, avoid horizontal
overflow and remain usable at narrow widths. Floating windows remain movable,
resizable, bounded and independent of canvas gestures. No new page, sidebar,
floating window or future-tool tab is introduced outside this specification.
