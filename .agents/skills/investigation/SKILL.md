
---
name: investigation
description: Implement SOC nodes, typed properties, IOC rules, templates, evidence and derived outputs.
---

Read only the applicable DATA_MODEL.md sections (4.2–4.7, 5–6) and task requirements.

- Analyst decides IOC status, significance and relationships. Never infer causality or maliciousness.
- Keep type, semantic role and value separate. Clear IOC marker when stored value, type or role changes; undo restores both.
- Global definitions/templates contain structure only. Snapshot fields into nodes; library edits do not rewrite existing nodes.
- Use one node factory with fresh IDs; copy structure strips values, duplicate retains values but resets IOC/significance. Never copy edges.
- Derive outputs and suggestions from active case only; preserve source IDs and original values. Suggestions require explicit selection.
- Validate ownership and evidence references; render untrusted data as text.
- Test the changed rule, including negative and cross-case cases.
