# SOC Investigator — Data Model

Status: approved V1 requirements; proposed technical design for implementation.
Scope: V1 smart manual investigation workspace. This document is a contract for later coding tasks, not an implemented schema. `docs/FEATURES.md` remains the product scope authority.

## 1. Design goals

- Local-first: Dexie/IndexedDB is the durable source of truth; no server, external telemetry or cloud dependency.
- Model investigation facts independently of React Flow, React, Zustand and browser APIs. Render graph nodes and edges using adapters; do not persist renderer objects.
- Case isolation: every investigation record is owned by exactly one case. Global property definitions and templates contain structure only, never case values.
- Analyst authority: relationships, IOC labels and significant event flags are explicit analyst decisions, not inferred facts.
- Avoid duplicate data sources: IOC/observation lists, suggestions and connected components are derived views. Do not create stores for them in V1.
- Preserve stable identity, provenance and time uncertainty; allow additive migration for future imports, QRadar capture, timelines, entity pivots and evidence handling.

## 2. Conventions

IDs are UUID strings generated with `crypto.randomUUID()` (injectable in tests). Never use array offsets, labels or React Flow temporary IDs as domain IDs. Domain records use JSON-compatible values, finite numbers, and no functions, DOM objects, Map/Set or undefined values; optional fields may be omitted. Use null for explicitly unknown/unset values. Timestamps used for application bookkeeping are UTC epoch milliseconds. Distinguish event occurrence time from record creation, observation/discovery and future capture times. `createdAt` is immutable; `updatedAt` changes on committed edits.

The TypeScript shapes below specify logical persisted data. Implement runtime validation for untrusted inputs and imports; TypeScript alone is not validation. Do not install extra libraries without approval. Use browser-safe text rendering, never HTML interpretation or execution of investigation data.

## 3. Object stores and indexes

Database name: `soc-investigator`. Database schema version 5 adds the independent `queryLibrary` store; product release version and backup format version remain separate from database schema version. The migration is additive and non-destructive.

```ts
// Dexie schema declaration; indexes only, not a field/type definition.
{
  cases: 'id, updatedAt',
  nodes: 'id, caseId, [caseId+updatedAt]',
  relationships: 'id, caseId, [caseId+sourceNodeId], [caseId+targetNodeId]',
  evidenceReferences: 'id, caseId, [caseId+updatedAt]',
  propertyDefinitions: 'id, updatedAt',
  nodeTemplates: 'id, updatedAt'
}
```

Schema version 2 adds `attachments` (id, caseId, [caseId+nodeId]), `contents` (id) and global `eventTypes` (name). Attachment metadata records contain filename, mediaType, byte size, optional description represented by an empty string, owning case, nullable node ID and record metadata. The separate contents store holds a Blob under the same ID. Node and case deletion remove owned metadata and bytes atomically. Upgrading preserves legacy references and registers existing node and template event types.

All IDs are primary keys. Do not add indexes speculatively. Nested properties are embedded in nodes and are queried in memory within the loaded case in V1; later add a derived index or separate store if profiling justifies it. IndexedDB does not enforce foreign keys: repositories must enforce ownership, referential integrity and transactional deletes. Do not index booleans, nulls or object values. No store may contain executable payloads or renderer state.

## 4. Record shapes

Notation: all `id`, `caseId`, `*Id` fields are strings; timestamps below are numbers unless specified. The following fields are required unless marked optional (`?`).

### 4.1 Case

| Field | Type / rule |
|---|---|
| id | UUID |
| name | non-empty trimmed string |
| description | string, default empty |
| offenseReference | string or null; external reference, not unique, not necessarily a URL |
| createdAt, updatedAt | UTC ms |
| revision | nonnegative integer, starts at 0; increment on committed investigation changes |
| viewport | `{ x: number, y: number, zoom: number }`; positive finite zoom; default `{x:0,y:0,zoom:1}` |

A case contains a graph, not a mandatory rooted tree. Disconnected components, multiple parents and cycles are valid; graph analysis must be cycle-safe. Case names may repeat. Deleting a case requires confirmation and removes its nodes, relationships and evidence references in one transaction; global definitions/templates remain. No case-delete undo in V1; advise backup before destructive operations.

### 4.2 Node

| Field | Type / rule |
|---|---|
| id, caseId | UUID; case must exist |
| title | non-empty string |
| eventType | string or null; optional analyst category, not a closed incident taxonomy |
| properties | ordered array of PropertyInstance (section 4.3) |
| position | `{x:number,y:number}`; finite world coordinates |
| eventTime | EventTime (section 4.7); default unknown |
| significant | boolean, default false |
| provenance | `{kind:'manual'|'template'|'copy', templateId?:string, sourceNodeId?:string}` |
| createdAt, updatedAt | UTC ms |

Provenance IDs record lineage, not mandatory foreign keys: deleting a template/source node must not invalidate descendants. Future import/capture provenance variants are added through migrations. Node has no `parentId`; relationships define connections. Do not store derived labels, DOM dimensions, selected/dragging state or React Flow data objects. Event time is distinct from creation time; do not infer occurrence from the latter.

### 4.3 PropertyInstance (embedded in a node)

| Field | Type / rule |
|---|---|
| id | UUID, unique across all property instances |
| definitionId | UUID or null; optional provenance to global definition |
| name | non-empty display label snapshot |
| dataType | DataType (below) |
| semanticRole | SemanticRole (below) |
| value | typed scalar or structured reference; null when empty |
| ioc | `null` or `{markedAt:number}`; applies only to the current value |

One instance = one value. Multiple values can be represented by repeated property instances, each with its own ID and IOC marker. Instance name/type/role are snapshots, so changing a library entry never silently rewrites old investigation records. Instance edits do not change the global definition. Property order is array order. No arbitrary JavaScript, HTML or unvalidated object values.

Supported V1 data types and value representations:

| DataType | Non-null value | Validation/notes |
|---|---|---|
| text, longText | string | preserve entered text; whitespace-only treated as empty for outputs |
| ip | string | IPv4 or IPv6; validate and normalize for comparison only |
| hostname | string | hostname/domain including internal names; case-insensitive comparison, no network lookup |
| username | string | preserve case and realm; do not assume case-insensitivity |
| url | string | absolute HTTP(S) URL; no automatic fetch; preserve original |
| hash | string | hex MD5/SHA-1/SHA-256/SHA-512 lengths; lowercase for comparison |
| port | number | integer 0–65535; zero valid |
| number | number | finite number; zero valid |
| boolean | boolean | false is a value, not empty |
| datetime | number | UTC epoch ms, valid date; auxiliary field, not canonical node eventTime |
| evidenceRef | string | ID of an existing evidence reference in same case |

SemanticRole = `attribute | entity | observation | evidence`. Types describe value format, roles describe meaning. Observations are text or longText; evidence role requires evidenceRef type and vice versa. Entity role is allowed for meaningful identifiers; it does not classify them as malicious. Attribute is default. Structured tags, arrays and arbitrary JSON property editors are outside V1. If the analyst needs an unusual value, use text. Changing type must revalidate the value; never silently coerce an incompatible value.

IOC marker is independent of semantic role/type. Allow explicit marking of nonempty identifier-like text, ip, hostname, username, url or hash values (including custom identifier text); exclude observation/evidence roles, booleans, ports, numbers and timestamps in V1. Empty or invalid values cannot be marked. Changing the actual stored value, type or role clears its marker in the same edit; the analyst can re-mark it. A definition or template never contains an IOC marker. No automatic marking by data type, event category or severity. Undo restores the old value and its old marker together. Keep original entered value even when normalization is used for grouping.

### 4.4 Relationship

| Field | Type / rule |
|---|---|
| id, caseId | UUID |
| sourceNodeId, targetNodeId | existing node IDs in this case |
| label | string or null; analyst-entered optional description |
| kind | `association` by default; reserved for typed relationships in later versions |
| createdAt, updatedAt | UTC ms |

Arrow direction is the analyst's chosen graph orientation, not proof of causality or time order. No automatic edge creation. Reject self-links and duplicate directed endpoint pairs in V1; reverse direction is permitted. No cross-case links. Deleting a node deletes incident relationships atomically. Future versions can add verification/confidence, evidence links and typed relations; these are not V1 UI requirements.

### 4.5 EvidenceReference

| Field | Type / rule |
|---|---|
| id, caseId | UUID |
| label | non-empty string |
| kind | `siem-event | url | file-reference | note | other` |
| locator | non-empty string, original reference |
| description | string, default empty |
| createdAt, updatedAt | UTC ms |

An evidence reference is a pointer or citation, not an acquired or verified forensic artifact. A node references it through an evidenceRef property. Multiple nodes may reference the same record within one case. Legacy references remain readable after migration. New file attachments use separate metadata and content stores. Treat locators as untrusted text; only explicitly approved HTTP(S) links may open after analyst action. Never read local file paths automatically. Unlinking a property does not delete the evidence record; deleting a referenced evidence record is blocked until references are removed. Retain unreferenced records until explicit deletion or case deletion. UI may offer basic list/edit/delete as part of reference handling, not a full evidence manager.

### 4.6 Global reusable structures

**PropertyDefinition:** `id`, `name`, `dataType`, `semanticRole`, `createdAt`, `updatedAt`. No value, caseId, evidence IDs or IOC flag. Seed common fields: Source IP, Destination IP, Username, Hostname, Destination Port, File Hash and Observation. Seed idempotently, with stable IDs or equivalent migration logic; do not restore deliberately deleted entries every startup. User can create custom definitions and edit/delete them; old node instances remain valid via snapshots.

**NodeTemplate:** `id`, `name`, `description`, `eventType` (nullable), `fields` (ordered array of `{definitionId:string|null,name:string,dataType:DataType,semanticRole:SemanticRole}` snapshots), `createdAt`, `updatedAt`. No values, case IDs, IOC flags, actual evidence references, positions, relationships or source event IDs. Saving a node as template asks for a reusable template name (do not automatically copy sensitive case title/description). Template instantiation creates a new node and new property IDs with null values, unknown eventTime and significant=false. Editing/deleting a template does not mutate existing nodes. Templates remain usable even if a definition is deleted. Basic starter templates may use generic fields for authentication, network connection, process and file activity.

### 4.7 EventTime

```ts
type EventTime =
  | { kind: 'unknown'; originalText?: string; sourceZone?: string }
  | { kind: 'exact'; utcMs: number; originalText?: string; sourceZone?: string }
  | { kind: 'approximate'; utcMs: number; earliestUtcMs?: number;
      latestUtcMs?: number; originalText?: string; sourceZone?: string };
```

`sourceZone` records the source timezone/offset when known; never invent it. Validate time bounds and ordering if provided. V1 may expose simple unknown/exact event time input (no full timeline or advanced range editor); do not fabricate midnight or current time for unknown values. Approximate representation is reserved for future supported UI/imports. Future duration/end times and distinct discovery/capture timestamps can be added without changing node identity. Show timezone explicitly when accepting/displaying timestamps.

## 5. Creation, copy and mutation rules

All four node creation routes use one domain creation service: blank/manual, instantiate template, copy structure, duplicate with values. Assign fresh node and property IDs every time. No connections copied in V1. Copy structure copies only category and field snapshots; no values, evidence links, IOC markers, time, or significance. Duplicate with values retains the event title, category, ordinary values and their explicit IOC markers. It clears significance, event time, datetime values, observations, legacy evidence links, attachments and longText values flagged rawPayload. Use the original title on duplication and a copy suffix for a structure copy, new position and provenance pointing to source node. Copy/duplicate are within the active case only. Creating a global template from any node strips all investigation values.

No mutation should bypass the repository/command boundary. A graph edit (node/field/relationship/evidence edit, move, significant flag, etc.) must verify case existence, record ownership and any reference targets. Use a transaction spanning all affected stores and cases; validate first, then commit all or nothing. Use a single shared ID namespace per entity type; never accept a foreign ID as a valid target merely because it exists.

## 6. Derived outputs

- IOC list: scan marked valid property instances in active case. Group by dataType + normalized value; show original values, contributing node/property IDs and count. IP normalization must canonicalize equivalent IPv6 forms; hostname lowercase and optional final DNS dot removal; hash lowercase; username, URL and custom text compare conservatively (exact stored text after appropriate validation; do not lowercase URL paths or usernames). Never conflate different types. Unmarked occurrences may be used for suggestions, not counted as marked IOC occurrences. Removing last marked occurrence removes the IOC entry.
- Observation list: select nonempty text/longText properties with observation role; preserve each observation and link to its source node and property. Do not infer observations from other fields or silently deduplicate distinct notes.
- Significant events: filter nodes with significant=true; do not infer significance or chronology.
- Suggestions: unique, valid, nonempty entity-like values from the active case, filtered by data type and preferably matching definition/name; show frequency and allow explicit choice. Exclude observations, evidence references, secrets-like freeform data and unrelated cases. Selecting a suggested value does not transfer IOC markings. No external enrichment or auto-fill.
- Connected components / event trees: compute from nodes and relationships; no duplicate graph storage. Use cycle-safe traversal.

Derived selectors use the current accepted investigation state and update after mutations/undo/redo. No persisted IOC, observation, suggestion or component store in V1.

## 7. Persistence, autosave and undo/redo

Dexie is durable storage. Zustand holds UI state and a working projection of the active case (including unsaved edits); React Flow receives adapted controlled nodes and edges. Avoid a second independent persistent graph. On opening a case, read case, nodes, relationships and references together; restore positions/viewport and clear transient selection/history. Keep global definitions/templates separately loaded. Never overwrite the active draft blindly when a live query refreshes.

Use an ordered per-case mutation/save queue. For discrete edits commit promptly; for typing debounce/coalesce within a short window (suggest 300–500 ms), flush on blur/case switch/explicit save; commit position at drag end. Viewport save is debounced and independent of domain history. Show Saving / Saved / Save failed clearly; only show Saved after successful transaction. On error keep the draft and provide retry; do not silently discard. Do not depend on asynchronous unload handlers to guarantee writes; a sudden crash may lose uncommitted edits. Flush before intentional navigation/export, or block until resolved.

Optimistic concurrency: each content mutation compares expected case revision in the same transaction and increments it once; on mismatch stop writing, preserve local draft and offer reload/conflict handling. V1 does not merge concurrent edits. Prefer one active editor per case; if multiple workspace tabs exist, detect stale data and avoid silent overwrites. Viewport-only updates must patch viewport only and never overwrite revision or other case fields. On case switch cancel stale loads and flush the correct case queue. On restore close/reset active state and history only after success; reject pending stale writes.

Undo/redo: per-active-case, in-memory command history (suggest 50 logical actions). Record before/after snapshots of affected records, not whole DB dumps. One drag or coalesced property edit is one action. Node deletion includes its incident edges; inverse operations restore original IDs and reference integrity. New edit after undo clears redo. Undo/redo is itself a validated persisted transaction, increments revision, refreshes derived outputs and only advances history when successful. No undo history across browser restart in V1; no undo for case deletion, backup restore or global library/template edits. Failed saves must not leave history claiming a successful commit. No forensic audit-log claims.

## 8. Backup and restore

V1 supports a full-workspace JSON backup (one file for all cases, graph records, references, definitions and templates); per-case transfer/merge and attachment archives are deferred. Include viewport data, not transient selection, pending edits or undo history. Format:

```ts
{
  format: 'soc-investigator-backup',
  formatVersion: 1,
  databaseSchemaVersion: 1,
  exportedAt: 0, // real UTC ms at export
  data: { cases: [], nodes: [], relationships: [], evidenceReferences: [],
          propertyDefinitions: [], nodeTemplates: [] }
}
```

Version 2 adds attachments with validated base64 contents and reusable event type names. V1 backups remain restorable. Datetime property instances may carry timeSource with originalText and sourceZone; longText fields may carry rawPayload.

Version 5 adds `data.queryLibrary`, containing validated global records. Restoring versions 1–4 preserves the current Query Library because those legacy files have no library section; restoring version 5 explicitly replaces it. Both paths remain atomic after complete validation.

Stage 3 Query exchange does not change the data model: Save creates a new validated `QueryLibraryRecord`, while Insert creates a new `PropertyInstance` embedding a copied `{ language, customLanguage, text }` value. The two records have independent identities and lifecycles; no reference or provenance field is stored.

Export after flushing pending edits, using a consistent read transaction. Restore is explicit replace-all, not silent merge. Warn that all local investigations and reusable structures will be replaced; offer current backup first. Read locally, impose documented reasonable file/record/field limits, parse and validate the entire document (format/version, shapes, types, unique IDs, cross-case references, graph invariants, IOC eligibility, timestamps) before modifying anything. Reject unsupported newer versions and malformed data. Apply validated data in one read/write transaction across all stores; if failure, leave current data unchanged. Reset UI/history and reload after successful restore. Never send backups to an external service. JSON backups are plaintext, potentially sensitive; local storage is not encryption at rest. Browser data/extension uninstall or profile deletion can destroy data. No claim of tamper-evident forensic backup.

## 9. Future-version compatibility

| Future capability | Preparation in this model |
|---|---|
| Timeline and presentation | stable node IDs, eventTime, significant flag, graph relationships; later add lanes, end/duration, uncertainty UI |
| QRadar smart capture | single creation service, external offense reference, provenance discriminator; later add capture inbox, source identifiers, original record and capture/discovery times |
| Structured SIEM imports | reusable field definitions/templates; later add mapping profiles, batch provenance, deduplication keys, raw source record storage |
| MITRE/entity pivot | typed fields and semantic roles, normalized derived values; later add tactic/technique associations and indexed entities |
| Evidence and reports | separate references, stable case/node/property IDs; later add immutable artifacts, file metadata/checksums, attachment storage and report projections |
| Hypotheses and verification | separate relationship records; later add typed claims, confidence, supporting/contradictory references and missing telemetry |

Do not implement these future capabilities or placeholder stores now. Add explicit Dexie migrations when fields or indexes change. Never destroy existing user data to simplify a migration. Backup-format migration is separate from database migration. Maintain tests for supported upgrade paths when schema evolves.

## 10. Required automated verification

Tests use Vitest and fake-indexeddb for domain/repository behavior; run `npm run check` plus lint if configured. Browser smoke tests remain necessary for real IndexedDB, extension lifecycle and UI. Use synthetic data only (e.g. documentation IP 203.0.113.45).

Minimum acceptance tests tied to FEATURES.md:

- CM/DM: case CRUD, cascaded deletion, isolation, persistence/reopen, revision conflict rejection, failed transaction rollback, global structures retained on case delete.
- IC: node CRUD, valid edge creation/removal, reject cross-case/invalid/self/duplicate edges, disconnected/cyclic graph support, position/viewport restore, undo/redo of property edits and node deletion with incident edges.
- SP/AP: typed validation (including false and zero), reusable field snapshots, template strips values, deleted definition/template does not corrupt existing nodes, fresh IDs on every creation route, duplication behavior, case-scoped suggestions without inherited IOC.
- IO: marked values only, type-aware dedup, source references, marker cleared on value/type/role change, remove last marked occurrence, observation extraction and significant filter, update after undo/redo.
- Evidence: reference ownership enforced, unlink/delete behavior, no dangling refs after node/case operations.
- Backup: full round trip, reject malformed/foreign/dangling/unsupported-version data without altering existing data, replace-all rollback on failure.
- Browser: build loads in Brave, workspace opens, realistic synthetic investigation survives reload, save failures visible, backup/restore works. Do not claim these tests pass until run.

## 11. Decisions and limitations

These technical defaults are selected to fit the one-week V1 target: embedded node properties, versioned object stores, graph rather than strict tree, conservative duplicate/IOC policy, one-case edit history, JSON replace-all backup and optimistic concurrency instead of collaboration. Exact UI layout and implementation modules are defined in later architecture/task documents. No benchmark or real QRadar DOM testing has been performed. Data model is designed for extension, not a promise that migrations will never be necessary.

## Technical references

- Dexie schema/index declaration: https://dexie.org/docs/Version/Version.stores()
- Dexie compound indexes: https://dexie.org/docs/Compound-Index
- Dexie schema evolution: https://dexie.org/docs/Tutorial/Design
- Dexie transactions: https://dexie.org/docs/Dexie/Dexie.transaction()
- React Flow controlled graph: https://reactflow.dev/learn/concepts/adding-interactivity

These are API references, not sources of the product requirements. Verify signatures against the installed package versions before implementation.
