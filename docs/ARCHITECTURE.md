SOC Investigator — Application Architecture
Status: proposed technical implementation contract for V1. Product scope: docs/FEATURES.md. Persisted records, types, invariants and backup format: docs/DATA_MODEL.md. This document specifies implementation boundaries and interaction patterns, not a second schema. If a conflict is discovered, report it and resolve it explicitly before coding. No future-version features are authorized by this document.
1. Baseline and constraints
The existing local repository is ~/Projects/soc-investigator. The owner verified the starter extension in Brave and committed baseline 68541cc on main. Native Manifest V3, React, TypeScript, Vite, React Flow (@xyflow/react), Zustand, Dexie, dexie-react-hooks, Tailwind v4, Lucide, Vitest, fake-indexeddb and Oxlint are already installed. Preserve package-lock.json; check actual installed versions and local type declarations before using APIs. Do not reintroduce WXT, web-ext, another framework, router, backend, MCP service or dependency without approval. No need to use all installed libraries merely because they are present.

Current verification commands: npm run check (Vitest then TypeScript/Vite build), npm audit, and the existing lint script if available (inspect package.json). The existing database smoke test uses fake IndexedDB; it is not proof of real browser persistence or actual feature implementation. Last reported audit had zero findings; recheck before release. Use only synthetic cases in development and tests.
2. Architecture and dependency direction
Use a small modular monolith inside the extension page, not microservices or a generic framework. The arrows below describe module imports, not event/data flow:
React features / app shell --> application commands and selectors --> domain
                          --> application store
application commands      --> repository interfaces (application ports)
Dexie repositories        --> repository interfaces + domain
app bootstrap             --> concrete repositories + application + browser adapters
- Domain: plain TypeScript record types, runtime validation, normalization, graph rules, creation helpers, derived selectors. No React, Zustand, Dexie, chrome APIs or DOM imports. Pure functions wherever practical; inject time and IDs for deterministic tests.
- Application: orchestrates commands, save queue, history, repository calls, active workspace projection and UI state. Uses repository interfaces rather than Dexie directly.
- Persistence: concrete Dexie database and repository implementation. Transactions enforce domain invariants, ownership, expected revisions and cascade rules. No React components.
- Presentation: React components consume application selectors, dispatch commands, and render domain data through adapters. No direct database writes; no second authoritative graph.
- Browser platform: native extension APIs, workspace ownership lock, local file download/upload interactions. Do not make domain code depend on them.
- Composition root: wires concrete adapters and services once, starts initialization, controls workspace ownership and handles loading/errors. Do not perform writes merely because a React component mounted; StrictMode can repeat effects.
Separate responsibilities where there is a real boundary. Do not introduce generic event buses, DI containers, CQRS/event sourcing, microservices or elaborate repository hierarchies for V1.
3. Proposed source layout
Keep the existing working configuration and evolve incrementally. Create files only when implementing the relevant milestone; no empty placeholder modules or folders. Names may be adjusted if boundaries remain intact.
soc-investigator/
  public/
    manifest.json                 # native MV3; no broad permissions
    background.js                 # toolbar action, no investigation state
  src/
    main.tsx                      # existing React entrypoint
    App.tsx                       # thin root component
    index.css                     # Tailwind import + shared design tokens
    app/
      bootstrap.ts                # DB initialization, adapters, ownership
      AppShell.tsx                # case dashboard / workspace navigation
    domain/
      model.ts                    # DATA_MODEL.md records and discriminated types
      validation.ts               # runtime record/value/graph validation
      normalize.ts                # conservative comparison normalization
      nodeFactory.ts              # all four node creation routes
      selectors.ts                # IOCs, observations, suggestions, significance
      graph.ts                    # graph traversal, relationship rules
    application/
      ports.ts                    # repository contracts, clock/id interfaces as needed
      commands.ts                 # typed mutation entrypoints and patch building
      workspaceStore.ts           # Zustand working case + transient UI state
      saveQueue.ts                # serialize mutations, debounce, retry, flush
      history.ts                  # bounded undo/redo of committed logical edits
      workspaceController.ts      # open/close case, lifecycle, conflict handling
    persistence/
      db.ts                       # six Dexie stores, versions and migration/seed
      repositories.ts             # consistent reads, atomic mutations, revision checks
      backup.ts                   # validate full backup and atomic replace/export
    platform/
      workspaceLock.ts            # single writable workspace in browser
      files.ts                    # local backup read/download; no network
    features/
      cases/                      # case list, CRUD, confirmation dialogs
      canvas/                     # controlled React Flow, node/edge adapters
      properties/                 # typed fields, editor, suggestions, IOC controls
      library/                    # global property definitions
      templates/                  # template list/editor and node creation
      evidence/                   # lightweight evidence-reference UI
      outputs/                    # IOC, observations, significant event views
      backup/                     # export/import and replace-all confirmation UI
    components/                   # shared buttons, dialogs, panels, inputs only as needed
  tests/                          # existing setup.ts/database.test.ts; extend here
    domain/
    persistence/
    application/
  docs/
    FEATURES.md
    DATA_MODEL.md
    ARCHITECTURE.md
  .agents/skills/                 # later: targeted Codex skills
  tasks/                          # later: bounded implementation specifications
  AGENTS.md                       # later: repository-wide coding rules
Use existing TS configuration and import conventions; avoid adding path aliases unless necessary. The public background script is deliberately plain JS copied by Vite; it is not a compiled TypeScript entrypoint. Keep it small, or explicitly add a tested build entry if converting it later. Remove unused starter assets/styles only as part of UI implementation. Never edit generated dist/ files or commit node_modules/.
4. Source of truth and data ownership
Dexie is durable truth. The case stores and the global `queryLibrary` store are separate durable boundaries. The Zustand active-case projection is the working state, including accepted optimistic edits and unsaved drafts; global Query Library records are loaded separately into workspace state. React Flow is a controlled renderer, not a database; never persist its node/edge objects. UI selections, dialog state, active panel, temporary drag geometry and draft form errors are transient.

On open, read a consistent case snapshot in a single read transaction (case, nodes, relationships, attachment metadata and legacy evidence references); restore saved viewport, clear history and selection. Guard async reads with case ID and session generation so late results cannot overwrite a newly opened case. Use one loading path. Do not let dexie-react-hooks live queries independently replace a dirty working graph. Optional live queries may refresh a clean case list/library or signal external changes; they must not silently overwrite drafts.

IOC/observation/significant-event views, value suggestions and graph components use pure selectors over the accepted working case. Do not store derived copies in IndexedDB. Memoize only as needed, using stable immutable snapshots and narrowly scoped subscriptions. No cross-case values in suggestions or global templates. See DATA_MODEL.md for value/type/role rules and normalization.
5. Mutation and save lifecycle
All domain mutations follow one application command path. Example: editing a source IP:
1. Property editor submits typed input through a command (local incomplete/invalid input stays a draft, with validation feedback).
2. Domain validates the value and resets the IOC marker when value/type/role changes as specified in DATA_MODEL.md.
3. Command prepares before/after record patches and updates working projection; derived views update from the same projection.
4. Per-case ordered save queue commits validated patches through repositories. The repository checks case revision and ownership inside the same transaction, applies changes atomically and increments revision exactly once per content commit.
5. On success, advance committed revision/history and display Saved only when no unsaved draft or queued write remains. On failure, retain draft/patch, display error and stop dependent writes until retry or explicit discard/reload. Never retry revision conflicts as blind overwrites.
Use explicit commands for node/edge/property changes, evidence, case metadata and significance. Global definition/template/Query Library writes also pass through application/repository validation; no cross-case values. Query Library updates and deletes require the stored record revision, so stale tabs cannot silently overwrite changes. Case deletion and backup restore require confirmation and coordinated flushing. Deleting the case is not undoable. No raw Dexie writes in UI.

Query exchange preserves the same boundaries: Save to Library calls the global `workspace.query` command only, while Insert from Library clones the current structured value into a new case-owned property through `Graph.property`. Saving is outside case undo/redo; insertion is part of case graph history. Neither direction creates a synchronized reference, and a missing library selection cannot be inserted.

Queue details: serialize writes, including undo/redo, with one in-flight transaction per active editor. Coalesce valid text edits for roughly 300–500 ms; flush on blur, case navigation, export and explicit retry/save. Keep an incomplete invalid draft distinguishable from a saved value. Drag previews update ephemeral coordinates; one drag-end commits position and records one history action. Debounced viewport patches are independent of history and must not overwrite case content/revision. Drain or cancel viewport writes safely on navigation. Save errors must never be hidden; provide a retry path. Do not rely on async unload for guaranteed data persistence. A beforeunload warning may be used for dirty state but cannot guarantee saving.

History: bounded in-memory stack (50 logical actions initially), per active case. Store affected record snapshots, including deleted node's incident edges. Undo/redo waits for pending writes, validates and persists inverse/forward patches, advances history only after success, increments revision. New successful edit clears redo. No history persistence or audit-log claims. Global edits, case deletion and restore are outside graph undo. Maintain accepted and committed snapshots sufficiently to recover from failed optimistic writes without discarding unrelated edits.
6. Browser lifecycle and concurrency
Keep manifest minimal: native MV3, toolbar action, service worker; no host permissions, broad tabs permission, network interception, content scripts, external messaging or web-accessible resources for V1. No external network access/telemetry in application code. All runtime code bundled locally, no eval or remote scripts. Audit the final generated package and manifest. public/ contents copy to dist/; inspect built HTML/assets and test the production extension, not just localhost. Development and extension origins have separate IndexedDB databases. Preserve the installed extension identity and path; uninstall/profile deletion can destroy data.

Toolbar: existing background currently opens a new tab per click. Improve it to focus an existing workspace when possible, using own extension contexts (chrome.runtime.getContexts with tab and document URL filters where supported) and tab/window focus APIs. Feature-detect and validate in actual Brave; if unavailable or stale context, open a workspace instead of requesting broad permissions. Register listeners synchronously; service worker suspension must not lose investigation data. Handle rapid repeated clicks and tab closure. Do not rely on service worker variables as durable locks or data.

V1 chooses one writable workspace for the entire extension origin (stronger and simpler than per-case ownership), preventing simultaneous edits and restore races. Acquire a named exclusive Web Lock from the extension page, hold it for the writable session, and perform all mutations, including seeding and restore, only while held. Additional tabs show a clear workspace-already-open notice and retry/reopen option; do not silently allow writes. Initialize lock outside repeatable React render/effects, or manage its lifecycle explicitly. When released or lost, stop writes; a new owner must load fresh state, not reuse a stale projection. Check Web Locks availability in the installed Brave extension context; if unavailable, fail closed for editing and report blocker rather than silently bypass locking or adding permissions. No background data writers in V1. Retain case revision checks as defense in depth. Fake IndexedDB tests cannot establish browser lock behavior; manually test two tabs and reload. This is a deliberate V1 limitation, not a collaboration implementation.

Restore: lock is already held by the writable workspace. Validate entire local JSON first; confirm replace-all, flush or explicitly resolve pending edits, suspend new commands, drain writes and invalidate old case/session generations before atomic replacement across six stores. If transaction fails, keep original data and usable prior state; if successful reload fresh state and clear history. Do not allow stale queued edits to recreate deleted data. Export requires flush and consistent read transaction. Follow DATA_MODEL.md's exact format and restrictions. Propose documented initial limits (e.g. 25 MiB JSON file, 50,000 total top-level records, bounded nested fields and strings); enforce consistently on import/export and explain limits in UI. Avoid arbitrary object merges, prototype keys, executable content and coercion; reconstruct allowed validated record fields explicitly. Backup is plaintext, not a forensic artifact or encrypted archive.
7. UI structure and workflow
Proposed layout (technical default, not final visual design):
Case dashboard: case list | create/open/rename/delete | backup/restore

Workspace:
+---------------------------------------------------------------+
| Cases / Case name | Add node | Template | Undo/Redo | Save state |
+-----------+---------------------------+-----------------------+
| Library / | Investigation canvas      | Selected node details |
| Templates |                           | title, time, properties|
| Outputs   | zoom, pan, minimap        | IOC, evidence, notes   |
|           |                           |                       |
+-----------+---------------------------+-----------------------+
Dashboard and active case are internal navigation states; a routing dependency is unnecessary in V1. Open case from dashboard; return only after save queue resolved. Include empty states, errors and confirmations. Left panel can switch between property library/templates and derived output lists; selecting a source in output focuses/selects corresponding node. Right panel edits selected node and shows typed inputs with explicit IOC marker, evidence reference and significant event controls. Connection label/edit can use a small selected-edge editor. Support mouse and keyboard access; avoid shortcuts while typing, provide visible focus and accessible names. No hidden automatic relationships, event ordering or malicious classification. Exact theme/colors and panel dimensions can be refined after working flow; favor readable dense SOC workspace over animation.

React Flow adapter maps node IDs, positions and lightweight display data and maps relationship records to edges. Keep node/edge type registration stable outside render; use stable callbacks and scoped subscriptions. Never mirror every drag event to IndexedDB or rebuild the entire graph on input focus. OnConnect validates endpoints through domain commands. Handle selection, deletion, move and keyboard undo/redo through application controller, not direct mutations of renderer state. Map viewport changes separately. Canvas parent has explicit usable height; import package stylesheet. No automatic causal arrows. Multiple independent components, cycles and reverse edges supported as DATA_MODEL.md defines. No layout library or auto-layout in V1.

Node creation: blank, from template, copy structure, duplicate with values all call the same domain factory. Template edits never mutate old nodes. Evidence locators and imported values render as text, not HTML; opening approved HTTP(S) evidence links is explicit user action and should not grant opener access. No automatic remote loading of evidence. Present source links for IOCs/observations; case-specific value suggestions require explicit selection and do not transfer IOC flags.
8. Implementation ordering and release gates
These are suggested task boundaries; detailed task files will contain exact acceptance criteria and scope. Each task ends with a working build and tests of changed behavior.
1. Core domain model, validation, node factory, database schema/repositories, initial seed and case CRUD. Test ownership, transactions, persistence and case deletion. Basic dashboard and workspace lock/entry wiring.
2. Active workspace controller, save queue and controlled canvas. Create/edit/delete nodes, relationships, positions, viewport, multi-component graphs and error states. Integrate minimal history mechanism with command path from the start; expand coverage as edits are added.
3. Smart properties, library, templates, creation routes and evidence references. Typed inputs, validation, snapshots, explicit IOC behavior, suggestions. Tests for case isolation and all copy paths.
4. Derived outputs, significant event marking, full graph edit undo/redo and save failure/conflict behavior. Test no stale results or duplicated truth.
5. Backup/restore, browser lifecycle/focus behavior, security/usability review and release verification. Test replace-all rollback, stale-write prevention, reload, and multi-tab handling.
Do not postpone all persistence or history integration until UI is complete; they affect command architecture. Do not expand future scope. Preserve baseline Git commit; inspect changes and commit only after verification by owner. Codex should not commit unless asked. Maintain a concise task/progress note and list known failures, not invented success claims.
9. Testing and security gates
- Domain tests: pure validation, IP normalization including IPv6, value eligibility, factory fresh IDs and copy policy, selectors, graph rules/cycles.
- Persistence tests: Vitest/fake-indexeddb; isolated temporary DB names and cleanup; case CRUD, cascades, ownership, revision mismatch, rollback, migrations/seeding, backup validation and replacement.
- Application tests: inject repositories/clock/scheduler where useful; ordered queue, debounce, retries, case switch, undo/redo, dirty state, stale async results and restore generation invalidation. Do not use mocks as proof of browser behavior.
- Browser tests: actual Brave extension, toolbar open/focus, workspace lock/retry, real IndexedDB reload and persistence, canvas operations, typed fields and suggestions, template reuse, IOC changes, destructive confirmation, backup/restore, intentional save error if feasible. Synthetic incident only; verify zero unnecessary permissions and no network calls initiated by app. Document limitations if manual testing is incomplete.
- Run npm run check, existing lint script, and npm audit for release; inspect package changes and compiled manifest. A clean audit is not a security guarantee. No new dependencies, lockfile updates or audit overrides without owner approval. Do not upload sensitive logs/evidence to Codex, issue trackers or external services.
10. Future compatibility without premature implementation
Future QRadar content scripts/background messaging and SIEM import parsers will feed validated domain creation commands; add authorized capture/inbox and proper ownership arbitration then. Do not inject scripts now. Future timeline and reporting read the domain, not React Flow rendering. Attachment metadata and file contents use separate stores under the same workspace lock. File commands keep the bytes needed to replay deletions in session history. Raster previews use local object URLs. A desktop/backend implementation can reuse pure domain and command rules with different adapters, but UI and concurrency/storage integrations would still need porting. No promise of zero migrations or tested scalability.
11. Technical references and open verification
- Chrome runtime/context API: https://developer.chrome.com/docs/extensions/reference/api/runtime
- Chrome tabs API: https://developer.chrome.com/docs/extensions/reference/api/tabs
- Web Locks API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
- Vite public directory: https://vite.dev/guide/assets.html#the-public-directory
- React Flow: https://reactflow.dev/learn/concepts/adding-interactivity
- Dexie transactions: https://dexie.org/docs/Dexie/Dexie.transaction()
The owner verified only starter build, fake database test and starter extension opening. None of the feature modules, actual lock behavior, production persistence, focus behavior or scalability in this architecture has been implemented or verified. Check installed library types and Brave feature availability during implementation. Keep the UI simple and report blockers instead of adding architectural workarounds or packages without approval.
