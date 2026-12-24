# UI skill installation record

`AGENTS.md` activates `soc-investigator-ui` for UI changes. That skill points to
the relevant project references and calls `frontend-design` only for substantial
interfaces or open visual direction. Non-UI work should not load either skill.

## Upstream frontend-design

- Repository: `https://github.com/anthropics/skills`
- Path: `skills/frontend-design/`
- Revision: `719bc4d770751e89b8937629f83a2f87bcdef070` (`main` at install check)
- License: repository-provided `LICENSE.txt`; the skill metadata identifies
  complete terms in this file.
- Integrity: checked-out `SKILL.md` and `LICENSE.txt` byte-match files fetched
  from the recorded revision.
- Runtime compatibility: contents use Markdown instructions and YAML frontmatter;
  no executable install script or runtime dependency is required. Discovery by
  Codex is checked separately at validation time.

The generic design guidance is subordinate to SOC Investigator requirements,
architecture and `docs/agent/UI_STANDARDS.md`.
