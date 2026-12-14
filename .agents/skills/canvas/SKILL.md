
---
name: canvas
description: Implement or debug React Flow investigation nodes, edges, selection, viewport and canvas interactions.
---

Read applicable ARCHITECTURE.md sections (4–5, 7) and DATA_MODEL.md sections 4.2, 4.4.

- Check installed @xyflow/react types for unfamiliar APIs; avoid assuming v12 examples match.
- Use a controlled canvas adapted from domain records. Do not persist renderer objects or maintain a second authoritative graph.
- Route graph edits through application commands. Validate ownership and endpoints; allow disconnected components and cycles, reject self-links and duplicate directed pairs.
- Keep node/edge type registration stable; use scoped subscriptions and stable callbacks where useful.
- Drag previews are transient; persist one move on drag end. Save viewport separately from history.
- Import package stylesheet; give canvas a usable height. Avoid shortcuts while editing text.
- Verify changed behavior in tests and flag actual browser interaction for manual testing.
