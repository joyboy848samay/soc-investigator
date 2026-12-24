# BATCH-001 Post-Implementation Quality Audit

## Scope and evidence

This is a source, specification and test review at `abf18f0`. The user reported
five defects after manual Brave use. This audit did not reproduce them in a
running browser. Findings below distinguish source-confirmed defects from user
observations requiring runtime confirmation.

## Executive summary

BATCH-001 was marked engineering verified after unit tests, lint and builds,
while its browser suite never ran successfully. The automated checks mostly
cover data helpers and graph persistence, not feature UI flows. Several visible
requirements were omitted or replaced with abbreviated custom controls. The
verification record also labels tasks with `browser: true` despite no successful
browser run during this implementation, which overstates the evidence.

## Confirmed and reported defects

| Finding | Severity | Evidence / cause | Main locations |
| --- | --- | --- | --- |
| Reported slash command discoverability | High | Confirmed source limitation: the editor detects only exact `/event`, `/query`, `/timeline`, `/ioc`, `/mitre` suffixes after a document change. It does not register BlockNote slash-menu items or open a menu for partial prefixes. A query like `/tim` cannot discover the command. Runtime failure still needs reproduction. | `BlockNoteEditor.tsx` `onChange`; editor schema/config |
| Reported standalone IOC form layout | High | Confirmed implementation uses a custom `.dialog-backdrop` and `.dialog` form with bare labels/controls instead of existing `Dialog`, `Button`, and form styling patterns. Styles are not scoped for these labels/inputs in the inspected component. Reported visual result requires screenshot confirmation. | `Outputs.tsx` IOC draft dialog; `App.css` |
| Reported Save IOC failure | Critical | Source-confirmed likely failure: submit calls `graph.standaloneIndicator(...)` and immediately closes the draft without observing the graph command result or `feedback.error`. Save can be rejected (busy/disabled page, validation, revision conflict) with no visible error. Also the active workspace view rerenders through graph publish, but no browser test asserts persisted creation. Exact user failure cause remains unconfirmed. | `Outputs.tsx` submit; `graph.ts` standaloneIndicator; `workspace.ts` command gating |
| Reported MITRE UI inconsistency | High | Confirmed implementation uses bespoke section/picker markup in `NodeEditor`, ad hoc `.mitre-*` rules, custom tabs in `PresentationWindow`, and not the established `Dialog`/search/selectable-row patterns. The picker has no tactic hierarchy grouping or visible select-all/clear/count-wide controls beyond Done count. | `NodeEditor.tsx`, `Canvas.css`, `PresentationWindow.tsx` |
| Reported missing telemetry marker remains invisible | Critical | Confirmed state/render mismatch: marker add/move changes are stored on `snapshot.case.missingTelemetryMarkers`, but the canvas node projection only maps `snapshot.missingTelemetryMarkers`. `project()` spreads marker arrays at the snapshot root, while repository load initially returns markers only nested on case. After save/publish this can yield root state, but initial load and persistence update paths are inconsistent. `cards`/`nodes` are memoized on these mismatched inputs. This is a credible direct cause; reproduce in Brave to close. | `graph.ts project`; `repositories.ts load/commitGraph`; `Canvas.tsx cards` |

## Additional defects and risks found

- MITRE dataset generation records collection version 20.1, but its `modified`
  metadata is from the fetched repository snapshot; source URL/commit and
  reproducible extraction command are not stored in the repo. Catalogue rows
  may multiply a technique across all phases, while the editor calls each row a
  mapping candidate. Verify official tactic mapping semantics before release.
- `MitreMapping` identity is checked in graph state but not comprehensively in
  `validateCase`/backup validation: duplicate IDs, duplicate event+tactic+
  technique triples and foreign/missing `eventId` are not rejected by the
  general case validator. Case deletion is safe through embedded data, but
  restore integrity is not proven by the added graph-only test.
- Marker relationships reuse `Relationship` fields named source/target
  `NodeId`; the visual edge projection is built from event nodes/relationships
  and the component’s relationship editor assumes endpoints are events. Marker
  edge behavior, disconnect, delete undo and case backup round-trip lack tests.
- Marker form omits the required Affected time period control; marker edges are
  rendered with ordinary solid edge styling, contrary to the approved dashed
  connection requirement. Canvas context menu also omits approved `Create
  event` / `Create from template` labels when opened on empty pane (it shows Add
  node here and Add missing telemetry).
- MITRE tab state is local to `PresentationWindow`; no browser test checks
  presentation selection retention, active-tab collapse, narrow layout, keyboard
  access or event navigation. Technique click only updates `openEvents`, which
  is not rendered as a detail state; event links are always rendered.
- `/mitre` insertion has no Select all visible, Clear, selection count, source
  information toggle, or preview, despite the UI spec. It inserts with an
  `onMitre` callback but its approved command behavior is not tested in browser.
- Batch UI requirements for IOC filters and `/ioc` insertion, Timeline’s
  occurrence-count toggle and chronological preview, Query selection controls,
  and image native interactions are not established by the cited test evidence.

## Requirement-to-verification gaps

Unit tests cover insertion indexes, graph commands, IOC normalization, and some
backup/persistence behaviors. The added BATCH tests assert marker and mapping
graph state but do not render or interact with their forms/components. The
existing browser spec has Query Library and earlier canvas/editor flows; no
tests cover BATCH-001 IOC creation, MITRE editor/panel, missing telemetry UI,
slash menu behavior, or all Batch 1 cross-feature interactions.

The project’s `test:website` command failed before test execution because Vite
reported an existing process lock for port 5174. Prior known extension Playwright
testing was blocked by Chromium sandbox setup. These are accurate blockers, but
they leave runtime UI unverified. Therefore the `browser: true` values and
“engineering verified” task labels cannot be supported by the evidence recorded
for B001-06 through B001-11. Build success proves compilation, not behavior or
appearance.

## Quality assessment

The persistence design generally reuses case revision transactions and graph
undo/redo, but the new features were integrated with root-versus-case snapshot
shapes inconsistently. UI work did not consistently reuse existing dialogs and
form components. Review quality was insufficient: requirements were marked
passed from source inspection plus broad unit/build results, without feature
specific rendered interaction evidence or assertions for error paths.

## Correction order

1. Reproduce and fix missing telemetry projection/publish behavior; add rendered
   create/move/connect/delete/undo and reload/backup coverage.
2. Fix standalone IOC save feedback and form layout using established dialog
   primitives; add browser assertions for create/edit/delete, validation,
   persistence and conflict/error display.
3. Implement discoverable partial slash command behavior using BlockNote’s
   supported slash-menu API; add browser tests for partial search, keyboard
   choice, Escape and each command.
4. Rework MITRE event editor/panel styling and accessibility to match existing
   primitives; add tests for selection, tactic mapping, duplicates, removal,
   reload, backup, deletion undo/redo and panel navigation.
5. Complete `/mitre` selection controls, source toggle and preview; cover
   `/ioc`, timeline controls, image upload/reload and combined scenario flows.
6. Re-run actual website UI tests and inspect screenshots in supported browser;
   keep extension testing blocked accurately if Chromium remains unavailable.
7. Reconcile task requirement evidence/statuses and documentation only after
   each correction has evidence; leave manual acceptance to the user.

## Uncertainty

Reported Brave failures have not been replayed here. In particular, the IOC
save failure’s concrete runtime trigger and marker invisibility timing need a
browser reproduction. The source contains a marker snapshot shape inconsistency
and swallowed save-feedback path that warrant priority investigation, but those
are not presented as observed runtime traces.

## Source-driven refinement checkpoint

The separately authorized refinement added the native BlockNote slash menu
alongside custom investigation commands, partial command filtering, distinct
Query insertion source tabs with persistent multi-selection, direct Query
property creation, a searchable name/type library-field picker, wider/taller
Query editing, and nested MITRE technique choices. Shared SearchField and
selection helpers were reused; tests cover field search, command filtering,
additive selection and MITRE hierarchy. Lint, 107 unit tests, TypeScript and
both builds passed.

Native desktop inspection confirmed application rendering and a native slash
item displayed beside the custom Query command during partial input. The
shared synthetic case retained prior editor text, preventing reliable visual
inspection of the newly changed Query tabs, library-field combobox and Query
editor. Their rendered interaction verification remains outstanding. The
existing automated website and extension Playwright suites remain blocked by
Chromium SUID sandbox configuration. This checkpoint does not close the full
quality audit or claim user acceptance.
