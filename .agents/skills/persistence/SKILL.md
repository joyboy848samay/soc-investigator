
---
name: persistence
description: Implement Dexie repositories, case ownership, transactions, autosave, history, workspace locks or backup and restore.
---

Read the relevant DATA_MODEL.md sections (3–5, 7–8) and ARCHITECTURE.md sections 4–6.

- Dexie is durable truth; Zustand is the working projection. No direct UI database writes or derived stores.
- Enforce case ownership, references and expected revisions in atomic transactions. Cascade deletes and seed idempotently.
- Serialize writes; preserve dirty drafts on failure. Never blindly retry revision conflicts. Saved means no pending edits and successful persistence.
- Flush before navigation/export; invalidate stale async work on switch/restore. Undo/redo persists validated inverse/forward patches before moving history.
- Require the exclusive workspace lock for all writes, including seed and restore. Fail closed if unavailable.
- Validate entire backup before confirmed atomic replacement; retain old data on failure.
- Test with isolated fake-indexeddb databases; browser locking and real persistence need Brave verification.
