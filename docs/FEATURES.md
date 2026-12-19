# SOC Investigator — Version 1 Requirements

## Product objective

Build a local-first browser extension for manually reconstructing security incidents through an interactive investigation graph.

The application complements existing SIEM platforms. It does not replace their log collection, searching, correlation or detection capabilities.

## CM — Case Management

- CM-01: Create, open, rename and delete investigation cases.
- CM-02: Support case descriptions and offense references.

## IC — Investigation Canvas

- IC-01: Create, edit and delete investigation nodes.
- IC-02: Connect and disconnect nodes.
- IC-03: Support multiple independent and interconnected event trees.
- IC-04: Support canvas zoom, pan and minimap.
- IC-05: Support undo and redo for investigation changes.

## SP — Smart Property System

- SP-01: Support custom property names, data types and values.
- SP-02: Provide a reusable global property library.
- SP-03: Provide case-specific value suggestions.
- SP-04: Allow analysts to mark individual property values as IOCs.
- SP-05: Support observations, optional case and node attachments, and existing legacy references.

## AP — Analyst Productivity

- Preview selected fields from pasted JSON, XML or key-value text. Support reusable event types and timezone-aware manual entry.
- AP-01: Support reusable node templates.
- AP-02: Save existing node structures as templates.
- AP-03: Copy node structures without copying investigation values.
- AP-04: Duplicate ordinary values with their IOC markings and reset event-specific information.

## IO — Investigation Outputs

- IO-01: Automatically extract property values explicitly marked as IOCs.
- IO-02: Generate an observation list from investigation data.
- IO-03: Allow analysts to mark significant events.

## DM — Data Management

- DM-01: Persist investigation data using IndexedDB.
- DM-02: Automatically save changes and restore saved investigations.
- DM-03: Support investigation backup and restoration.
- DM-04: Maintain isolation between investigation cases.

## Core product principles

1. The analyst remains responsible for investigative decisions.
2. Never automatically infer causal relationships between events.
3. Never automatically classify a property value as an IOC solely because of its data type.
4. Reuse property definitions and templates without leaking investigation values between cases.
5. Derive investigation outputs from existing investigation data instead of requiring duplicate manual entry.
6. Preserve investigation data integrity.
7. Operate locally without requiring an external backend.
8. Design for future integrations without implementing future-version features prematurely.

## Version 1 boundaries

The following capabilities are outside the Version 1 implementation scope:

- Automatic QRadar data capture
- Automated SIEM event imports
- Raw log parsing and indexing
- Automatic incident correlation
- Advanced chronological timelines
- MITRE ATT&CK mapping
- Advanced entity pivoting
- Advanced evidence attachment management
- Automated report generation
- Cloud synchronization
- Multi-user collaboration

The architecture should accommodate future capabilities without unnecessarily implementing them in Version 1.

## Discussed future concepts — not authorized

The following concepts were discussed alongside F-023 but are intentionally not implemented and have no finalized architecture or delivery authorization:

- Playbook templates and reusable playbook authoring.
- Playbook import/export.
- Conditional instructions.
- Instruction-to-event linking.
- Automatic checklist task generation.
- Additional investigation-playbook features.

The approved direction supersedes separate notebook, hypotheses and findings proposals: use one case-owned Investigation Analysis workspace with independent Analysis and Rough Work documents. Rough Work is persistent but excluded from future reports by default. Analyst Conclusion and Recommendations remain separate retained functionality. Investigation Statistics is removed from the current roadmap. Query System development is approved in this order: (1) dedicated Query custom property data type, (2) global Query Library, (3) Save to Library and Insert from Library, and (4) `/query` insertion into Investigation Analysis. Stage 1 and Stage 2 production integrations are engineering-verified but practical acceptance is deferred until the complete Query System is implemented. Stage 3 exchange is now implemented and engineering-verified with practical acceptance also deferred; `/query` remains unimplemented.

The next approved product task is implementation of the global Ivory Light and Charcoal Dark themes. A persistent Node REPL plus Playwright browser experiment is recorded separately as proposed tooling work only; it is not an approved implementation task.

## Investigation Analysis data insertion prototype — design review pending

An isolated prototype at `/tmp/soc-investigator-blocknote-prototype/` explores case-specific `@` property insertion and `/event` structured event snapshots in both Analysis and Rough Work. It uses synthetic events and local browser storage only. Production integration is not authorized until the prototype receives explicit design approval.

The current revision uses value-first inline autocomplete: values are deduplicated across current-case events, ranked exact/prefix/substring, and shown with property/event context. Structured insertion has dedicated event and property search fields with immediate filtering and preserved selections. The prototype remains design-review pending.

## Query System — Stage 1 prototype

The isolated Stage 1 prototype is `/tmp/soc-investigator-query-prototype/`. It demonstrates a dedicated Query property containing the existing property name, one of AQL/SPL/KQL/SQL/Lucene/EQL, or a custom Other language name, and multiline query text. It supports multiple Query properties beside ordinary properties, read-mode display, copy, long-query expansion and local synthetic editing. The prototype does not add Save to Library, Query Library or `/query` insertion controls.

Production Stage 1 now uses an additional `DataType` value, `query`, with a structured JSON-safe value `{ language, customLanguage, text }` while retaining the existing `PropertyInstance.name`, `definitionId`, `semanticRole` and IOC marker shape. Validation, the property editor, library definitions, templates, node duplication, search, backup, undo/redo and BlockNote insertion consumers preserve the structured value. Query is not IOC-eligible as a whole, is excluded from pivoting and `@` autocomplete, and is never executed or coerced silently into an ordinary string. The Global Query Library, exchange actions and `/query` insertion remain future stages.

The prototype design was explicitly approved for production integration. The production implementation remains engineering-verified and awaits practical acceptance; it uses current case snapshot events and does not change the database schema.

## Query System — Stage 2 Global Query Library

The global Query Library is an independent navigation page available without an active case. Records use a dedicated Dexie v5 `queryLibrary` store and contain stable metadata, a revision, the Stage 1 structured Query value `{ language, customLanguage, text }`, description, category and optional tags. Repository validation and revision checks prevent malformed records and stale-tab overwrites. Case deletion does not affect library records.

Backups containing the library use format version 5 and validate every record before the atomic restore transaction. Backups from versions 1–4 remain readable; because those files have no global-library section, restoring one preserves the existing library rather than silently erasing it. A version-5 restore explicitly replaces the library. Stage 3 exchange creates independent snapshots through existing workspace and graph commands without schema changes or references. `/query` insertion is not implemented.

## Query System — Stage 3 library exchange

Committed Query properties in the Event Editor expose Save to Library, which pre-fills the shared Query Library creation dialog and creates a new global record through the existing validated repository command without changing the source event or graph history. Property creation exposes Insert from Library, which searches the current global collection, previews literal query text and inserts a fresh ordinary Query property through the graph mutation path. Multiline text, language and custom language are preserved; source and destination remain independent. Practical acceptance remains deferred, and rendered runtime verification is currently blocked by the Chromium Crashpad startup restriction documented in HANDOVER.

## Definition of completion

Version 1 is complete when:

- All approved requirements are implemented.
- Investigation data survives browser and extension-page restarts.
- Cases remain isolated.
- IOC and observation outputs reflect investigation changes correctly.
- Backup and restoration are verified.
- Automated tests pass.
- The production extension builds successfully.
- The extension functions inside Brave.
- At least one realistic synthetic SOC investigation is successfully reconstructed.

## Requirements status

Approved for Version 1 development.

Changes to the approved scope require explicit project-owner approval.
