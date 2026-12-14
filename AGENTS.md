
# SOC Investigator

Local-first manual SOC investigation extension. Native MV3, React/TypeScript/Vite, React Flow, Zustand, Dexie, Tailwind, Vitest, Oxlint. Preserve existing build and lockfile.

## Task workflow
- Implement the assigned task only; do not expand V1 or redesign approved contracts.
- Inspect relevant code and named documentation sections. Do not load all docs or skills by default. Use applicable skills from `.agents/skills/`.
- Reference authority: `docs/FEATURES.md` (scope), `docs/DATA_MODEL.md` (schema/rules), `docs/ARCHITECTURE.md` (boundaries). Report material conflicts or blockers; do not guess critical requirements.
- Prefer small, complete changes. Avoid unnecessary abstractions, repeated exploration, and long explanations. Resolve routine implementation details independently.

## Constraints
- Pure domain logic; commands mediate mutations; Dexie is durable truth. Preserve case isolation, analyst control and local-only operation.
- No new dependencies, lockfile changes, broad permissions, WXT, backend or external telemetry without owner approval. Use synthetic data only; never send sensitive investigation data externally.
- Edit source, not `dist/`. Preserve user changes. No destructive Git operations, commits or pushes unless explicitly requested.

## Verification
- Add targeted regression tests. Run `npm run check` after implementation; run existing lint command when applicable. Run `npm audit` for dependency changes/release.
- Report changed behavior, test/build results, blockers and any required manual Brave checks concisely. Do not claim unperformed checks passed.
