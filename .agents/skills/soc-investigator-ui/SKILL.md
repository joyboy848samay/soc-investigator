---
name: soc-investigator-ui
description: Project-specific guidance for implementing, reviewing, and verifying SOC Investigator user interfaces. Use for any task that changes rendered UI, interaction, layout, or UI state integration.
---

# SOC Investigator UI

Use this skill for UI work. Read only the relevant references below; do not load
the full maps or architecture documents unless the task crosses those areas.

## Workflow

1. Read the assigned requirements and relevant `UI_MAP.md` / `CODEBASE_MAP.md`
   sections. Inspect the working implementation you will extend. Treat the
   BATCH-001 interfaces listed in `batches/BATCH-001-QUALITY-AUDIT.md` as known
   defects, not examples.
2. Find an existing working component before adding markup. Reuse `Button`,
   `IconButton`, `Dialog`, `SearchField`, `Message`, `FloatingWindow`, and
   feature patterns where they fit. Keep styles scoped; check global selectors.
3. Follow `UI_STANDARDS.md` and approved task specs. When the UI is substantial
   or its visual direction is open, also apply the `frontend-design` skill for
   a brief plan and self-critique. Project architecture, specs and UI standards
   take precedence.
4. Route durable changes through existing domain commands, Graph, validation
   and repository boundaries. Subscribe to the authoritative store with the
   established state hooks. Await saves, retain drafts on failure, and show
   validation, saving, conflict and recovery feedback.
5. Review keyboard/focus behavior, dialog semantics, scroll containment,
   narrow layouts, long content, and interaction with canvas/panels. Add focused
   UI assertions for changed behavior when the supported browser runner works.
6. Inspect the rendered result and correct defects before claiming UI
   verification. If browser startup is blocked, record the exact command and
   blocker; source review, tests and builds do not prove rendered behavior.

## Project references

- `docs/agent/UI_STANDARDS.md` — visual and interaction authority.
- `docs/agent/UI_MAP.md` — locate the relevant interface.
- `src/components/ui.tsx` — buttons, dialogs, messages and search.
- `src/components/FloatingWindow.tsx` — movable workspace windows.
- `src/features/cases/CaseDialog.tsx` and `src/features/QueryLibrary.tsx` —
  working forms, validation, busy state and save feedback.
- `src/index.css` and feature CSS — tokens and scoped layout conventions.
- `src/application/workspace.ts`, `src/application/graph.ts`,
  `src/domain/validation.ts`, `src/persistence/repositories.ts` — state,
  mutation, validation and persistence boundaries.
- `playwright.website.config.ts`, `browser-tests/` — website UI verification.
- `docs/agent/batches/BATCH-001-QUALITY-AUDIT.md` — known Batch 1 quality gaps.
