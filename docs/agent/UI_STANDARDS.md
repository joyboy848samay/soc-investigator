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
- Ensure panels coexist with editors, search/pivot, minimaps and canvas controls without overlap or accidental dismissal.
- Design for small and complex investigations: repeated activity, incomplete timestamps, conflicting evidence, many relationships and large values.
- Use a lightweight HTML/SVG layout reference for a substantial new interface only when useful. Image generation is optional and never a substitute for existing product conventions.
