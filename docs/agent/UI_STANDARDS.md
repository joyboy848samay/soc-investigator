# UI standards

These are durable interaction standards for future work. They preserve the existing approved design; they do not authorize a redesign.

## Visual language and hierarchy

- Use the existing minimal monochrome language, typography, controls, spacing and component vocabulary.
- Prefer spacious layouts and meaningful hierarchy over decoration, dense dashboards, redundant labels or duplicate controls.
- Keep the canvas the primary investigation surface. Supporting panels and editors should aid the current task without obscuring the investigation.
- Reuse existing `Button`, `IconButton`, `Dialog`, `SearchField`, `Message`, floating-window and panel patterns.

## Interaction behavior

- Floating editors are predictable: focused windows are visible, movable and resizable within their host; internal interaction must not trigger canvas actions.
- Empty-pane clicks, node focus, case navigation and panel dismissal should be consistent and reversible where possible.
- Preserve drafts and invalid input until the analyst explicitly cancels, corrects or discards it. Do not silently normalize away original information.
- Protect destructive actions with clear scope, confirmation when needed, and useful recovery through existing undo/history mechanisms.
- Make loading, saving, empty, error and revision-conflict states visible without shifting the main canvas unexpectedly. Offer recovery for recoverable conflicts.

## Content, layout and accessibility

- Long property values, observations, timestamps and filenames must wrap, truncate intentionally or scroll inside the correct container; never clip silently.
- Prefer one deliberate scroll region per panel. Avoid premature scrolling, nested scroll traps and fixed heights that hide content.
- Narrow viewports must preserve access to controls through responsive stacking or resizing. Test realistic complex cases, not only short labels.
- Keep keyboard focus, Enter/Escape behavior, native dialog semantics, labels, status messages, visible focus and button names predictable.
- Avoid unnecessary tooltips, decorative elements and controls whose purpose is not clear from context.

## CSS and scalability

- Scope feature styles to their component or feature. Check inherited global rules, especially generic `aside`, `button`, overflow, height and whitespace rules.
- Before adding a UI component, inspect global selectors and establish an explicit style boundary for the component. Navigation rules must target the navigation sidebar class, not semantic elements such as every `aside`.
- Floating and scrollable panels must define deliberate box sizing, control sizing, flexible children and overflow behavior. Verify long content and narrow layouts, including that action rows remain contained.
- Ensure panels coexist with editors, search/pivot, minimaps and canvas controls without overlap or accidental dismissal.
- Design for small and complex investigations: repeated activity, incomplete timestamps, conflicting evidence, many relationships and large values.
- Use a lightweight HTML/SVG layout reference for a substantial new interface only when useful. Image generation is optional and never a substitute for existing product conventions.

## Reusable floating-window conventions

- Use the shared `FloatingWindow` for movable workspace chrome. Keep durable investigation data in the existing domain/Graph path and keep open, minimized, layer and geometry state transient.
- A window header is the drag target; controls in the header must remain clickable and keyboard accessible. Foreground a window on pointer/focus, constrain it to the host, and provide an explicit lower-right resize handle.
- Minimize by hiding the mounted window rather than unmounting its form content. Show the bottom dock only when minimized windows exist; dock tabs must be labelled, keyboard accessible and positioned away from essential canvas controls.
- Give each window one internal scroll region, `min-width: 0`, explicit `box-sizing: border-box`, flexible form controls and a minimum usable size. Test long titles, large notes and narrow hosts for containment.
- For canvas-adjacent controls, use `nodrag`, `nopan` and `nowheel` where appropriate and stop local pointer/wheel/keyboard propagation so window interaction cannot trigger React Flow selection, panning, zooming, connections or node dragging.
- Feature-specific windows may add scoped content classes, initial bounds and close labels, but should not introduce a parallel window-management or persistence subsystem.

## UI-first prototyping for substantial interfaces

- Before production implementation of a substantial new interface, build an isolated interactive webpage prototype.
- Base the prototype on the approved requirements and analyst workflow, using existing styles, components, layout conventions, realistic synthetic data, surrounding panels and mock interactions where practical.
- Keep prototypes independent of production persistence, real investigation data and domain mutations. The user must be able to open and inspect the prototype locally.
- Refine the prototype from user feedback and obtain explicit design approval before integrating it into production architecture.
- This workflow does not apply to every minor UI correction. Do not introduce a new framework, dependency or permanent prototype subsystem without explicit approval.

## UI verification boundary

- Code verification (tests, lint, TypeScript and builds) does not establish rendered layout correctness.
- New or substantially changed UI requires focused rendered verification when the local browser/Playwright infrastructure is available. Inspect computed dimensions, containment, overflow, focus and representative long/narrow content.
- Record local browser availability separately from unavailable remote or cloud browser access. If rendered verification is blocked, report the exact blocker and do not claim it passed.

## Investigation Analysis editor conventions

- Use the shared native BlockNote editor for case-owned free-form writing; do not add custom formatting controls or parallel rich-text state.
- Keep independent documents in independent mounted editor instances when tab switching would otherwise risk losing an in-flight draft. Hide inactive panes rather than remounting them.
- Keep the editor surface spacious, left aligned, readable on narrow windows and bounded by one internal scrolling region. Preserve visible save/error status and keep long untrusted text as text.
- Restrict native block schemas when local media/file persistence is not available. Do not enable external uploads, collaboration, telemetry or remote content as a shortcut.

## Approved future theme palette — documentation only

Global Ivory Light and Charcoal Dark themes are approved for the next dedicated task. Do not implement them as part of F024. Future implementation should centralize these tokens and persist a Light/Dark/System preference.

### Investigation Analysis insertion conventions

- Keep evidence insertion as a compact, editor-anchored popover; the writing surface remains visually dominant.
- Inline autocomplete searches values first, ranks exact/prefix/substring, deduplicates repeated values and shows source context without live-reference styling.
- Structured insertion exposes event search before property search, preserves selections while filtering, previews the chosen native output and keeps long values inside an internal scroll region.
- Treat all source values as untrusted literal text. Do not add custom inline blocks, active HTML, external requests or a new persistence authority for insertion.

| Token | Ivory Light | Charcoal Dark |
| --- | --- | --- |
| Application background | `#F5F3EB` | `#121212` |
| Panel/editor background | `#FCFAF4` | `#1B1B1B` |
| Sidebar | `#ECE9DF` | `#181818` |
| Borders | `#D9D5C9` | `#363636` |
| Primary text | `#292824` | `#E6E6E6` |
| Secondary text | `#6E6B63` | `#999999` |
