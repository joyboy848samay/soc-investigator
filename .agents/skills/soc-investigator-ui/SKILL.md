---
name: soc-investigator-ui
description: Project-specific guidance for implementing, reviewing, and verifying SOC Investigator user interfaces. Use for any task that changes rendered UI, interaction, layout, or UI state integration.
---

# SOC Investigator UI

Use this skill for UI work. Read only the relevant references below; do not load
the full maps or architecture documents unless the task crosses those areas.

## Workflow

1. Understand the approved feature requirements and UI specifications.
2. Activate `soc-investigator-ui`; inspect only relevant working components,
   styles, application logic and navigation references.
3. Consult `frontend-design` for substantial interface design and refinement.
   Project requirements, architecture and UI standards take precedence.
4. Design and implement with existing application patterns and UI primitives.
   Route state changes through Graph/commands, validation and persistence;
   await saves, retain drafts on failure and show actionable feedback.
5. Launch the actual website development runtime. Use the native cloud browser
   or desktop to navigate and interact with the shared application.
6. Review the rendered interface and representative workflows autonomously.
   Check keyboard/focus, narrow layouts, long content, overflow and browser
   errors where available. Add focused UI assertions when a supported runner
   works. Screenshots alone, source review, tests and builds do not prove
   interactive behavior.
7. Correct every discovered defect and repeat the affected interactions and
   checks. Record failed or unavailable checks accurately.
8. Deploy the reviewed shared application to GitHub Pages only when the user
   authorizes public deployment. Keep investigation data local in IndexedDB;
   publish no data, backend, telemetry or separate frontend.
9. Treat website review as an acceptance boundary. Await user acceptance before
   claiming final extension acceptance; extension builds remain regression
   checks until then.

For cloud UI inspection, the agent's remote browser/desktop is distinct from the
user's Codex client. Use a user-facing HTTP preview URL or `open_in_codex`
desktop action only when exposed and confirmed. Record access limits; a cloud
browser screenshot or remote window alone is not a user-facing preview.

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
