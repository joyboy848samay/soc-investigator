# SOC Investigator

SOC Investigator is a local-first, full-page Manifest V3 extension for analysts working alongside a SIEM. Build a case from events you select, connect related activity, document uncertainty, and trace indicators and notes back to their sources. Analysts enter the information and decide what matters.

**Start here:** [User guide](docs/USER_GUIDE.md) · [Synthetic incident tutorial](docs/INVESTIGATION_WALKTHROUGH.md) · [Keyboard and pointer reference](docs/KEYBOARD_SHORTCUTS.md)

## What you can do

- Organize investigations by name, offense reference and description. Search and switch between cases.
- Map events on a zoomable graph. Compare floating editors, label directed links, move groups and undo investigation edits.
- Reuse field definitions and node templates. Copy a structure or duplicate values within a case.
- Review explicit indicators of compromise (IOCs), observations, significant events, local attachments and legacy citations. Return to the source event from each view.
- Save locally and export or restore a full-workspace JSON backup.

## Install from source in Brave

Use a desktop Brave profile you control. For evaluation, use a separate profile and the synthetic tutorial. The installed Vite release requires Node.js 20.19+ within the 20.x series or 22.12+. Use npm and the supplied lockfile.

1. Open a terminal in the repository root, where `package.json` lives.
2. Install the locked packages and build the extension.

   ```sh
   npm ci
   npm run build
   ```

3. Open `brave://extensions`, enable **Developer mode**, choose **Load unpacked** and select the generated **dist** directory containing `manifest.json`.
4. Open the extensions menu, optionally pin **SOC Investigator**, then click the extension action. It tries to focus an existing workspace or opens a tab.
5. Choose **New case** or resume the remembered investigation. See [installation and recovery](docs/USER_GUIDE.md) if access is blocked.

For updates, export first, close the workspace after edits finish saving, rebuild at the same path, then use **Reload** on the existing extension entry. Keep the profile and extension identity stable. Removing the extension can erase local data.

## Storage and privacy

Dexie stores the workspace in IndexedDB under the extension origin. Attachment bytes load separately from the graph. Local preferences remember the last case and input timezone. A Web Lock allows one writable workspace across the origin. The application has no backend, telemetry, host access or automatic evidence fetching. The manifest declares no extra permissions. Installing dependencies and running the npm audit can contact the package registry.

Use **Backup and settings → Export workspace** to keep a separate copy. Exports contain **all cases** and shared structures in plaintext. Protect downloads and copied clipboard values. Restore replaces the entire workspace. Browser profile loss, extension removal and interrupted writes can cause data loss. A citation is a pointer to material held elsewhere.

## Development

The UI uses React 19, TypeScript, Vite, Tailwind CSS, Lucide and React Flow 13. Zustand holds the working view. Domain rules and application commands mediate Dexie transactions. Vitest uses fake-indexeddb for automated persistence tests. Oxlint checks source quality.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server with hot module replacement |
| `npm run build` | TypeScript project build and Vite production bundle in `dist/` |
| `npm run preview` | Serve the built page locally |
| `npm test` | Run Vitest once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run lint` | Run the configured Oxlint rules |
| `npm run check` | Run tests followed by the production build |
| `npm audit` | Check dependency advisories for release review |

Development, preview and extension origins can have different databases. Verify toolbar behavior, locking and persistence in the loaded extension. Edit source files and rebuild generated assets.

### React Compiler and lint notes

Vite may report `MODULE_LEVEL_DIRECTIVE` for `"use no memo"` in `react-compiler-runtime@1.0.0`, bundled through `@xyflow/react@13.1.0`. This directive opts out of React Compiler optimization. The current build uses the Vite React plugin without that compiler pass, so dropping the directive during bundling has no expected runtime effect. Recheck this warning if the compiler configuration changes.

The starter's optional type-aware Oxlint setup is outside the configured lint command. See the [Oxlint rules reference](https://oxc.rs/docs/guide/usage/linter/rules) and [React Compiler installation notes](https://react.dev/learn/react-compiler/installation) for background.

## Scope and verification

V1 supports manual, single-workspace investigations. It provides no automatic SIEM ingestion, threat enrichment, evidence acquisition, cloud synchronization or team editing. Undo history is session-only. Browser acceptance remains a separate check.

- [Known limitations and recovery risks](docs/KNOWN_LIMITATIONS.md)
- [Verification matrix for all 23 requirements](docs/FEATURE_VERIFICATION.md)
- [Approved features](docs/FEATURES.md) · [Data model](docs/DATA_MODEL.md) · [Architecture](docs/ARCHITECTURE.md)
