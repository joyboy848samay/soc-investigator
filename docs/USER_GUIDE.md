# SOC Investigator V1 user guide

SOC Investigator helps you reconstruct an incident from information you have already collected. A **case** holds one investigation. A **node** is an event card, a **relationship** is a directed line you draw, and a **property** is one named value on an event. An **IOC** (indicator of compromise) is a value you explicitly flag for review.

For example, enter a successful sign-in and a later process start as separate events. Connect them because they share a session identifier. Record “same session” on the line and “possible account misuse” as an observation. The line records your interpretation. Its direction alone establishes neither chronology nor cause.

Use your SIEM or endpoint console to retrieve and verify records. V1 has no automatic collection, correlation, reputation lookup, file acquisition or response actions.

[Practice incident](INVESTIGATION_WALKTHROUGH.md) · [All shortcuts and gestures](KEYBOARD_SHORTCUTS.md) · [Limitations](KNOWN_LIMITATIONS.md) · [Verification checklist](FEATURE_VERIFICATION.md)

## 1. Install and open

1. Use a desktop Brave profile. For a first exercise, use an isolated profile containing only synthetic data.
2. If starting from source, install Node.js 22.12+ and npm. In the project directory run `npm ci`, then `npm run build`. If you already have the unpacked build, locate its folder containing `manifest.json`.
3. Open `brave://extensions`, enable **Developer mode**, click **Load unpacked** and choose **dist** or the equivalent built folder. Selecting the repository root will miss the generated manifest.
4. Open Brave's extensions menu, pin **SOC Investigator** if desired, then click the shield extension action. The extension tries to focus an existing workspace. If that fails it opens its own full-page tab.
5. Wait for **Initializing…** and **Loading cases…** to finish. With no remembered case you see **Investigations**. Otherwise the last open case can appear directly.

Keep the same browser profile, installed extension and build path for later sessions. A Vite development page has separate storage. For updates, export a backup, wait for saving to finish, close the workspace, rebuild and reload the existing extension entry.

### If the workspace is unavailable

One tab holds exclusive write access across all cases and the shared library. This prevents two editors from overwriting each other's work. A second tab is blocked. Use the original tab, or finish saving there, close it and choose **Retry** in the blocked tab. Retry loads fresh state. The toolbar can focus a blocked tab when several tabs exist, so check the others.

If no owner is open, check browser support for Web Locks, extension access and available local storage. A failed lock or database initialization blocks the workspace. Avoid clearing browser data to troubleshoot a missing case. First check which profile and extension installation you opened.

## 2. Find your way around

The top bar shows the shield and product name, the current page or investigation, an optional offense reference and local status. Click the brand to return to **Cases**. Hover over a truncated case name or reference to see the full title. The bottom panel icon expands or collapses the left rail. Hover over an icon to identify it.

| Rail destination | Use it for |
| --- | --- |
| Folder · **Cases** | Find a ticket, review node counts, create or manage a case. |
| Branches · **Investigation** | Resume the active graph and inspect events. |
| Crosshair · **IOC collection** | Review explicitly marked values and copy an original string. |
| Notebook · **Observations** | Compare notes and competing hypotheses across events. |
| Bookmark · **Significant events** | Review the events you chose for a handoff. |
| Paperclip · **Attachments** | Add case files, inspect node attachments and review legacy references. |
| Book · **Property library** | Define reusable fields such as Session ID. |
| Layout · **Node templates** | Assemble reusable event forms such as Authentication. |
| Gear · **Backup and settings** | Export or replace the local workspace. This page provides backup controls only. |

The investigation and four output pages need an active case. Returning to Cases keeps the most recently active case available. Check the header before using its outputs. The two library pages and backups are workspace-wide. Navigation can pause while the app saves, a draft needs attention or a command fails.

## 3. Manage cases

1. On **Cases**, choose **New case** or **Create investigation** in the empty state.
2. Enter a nonblank **Case name**. Optionally enter an **Offense reference** such as `SYN-1042` and a **Description** summarizing the alert. Names and references can repeat. Include a date or ticket to distinguish investigations.
3. Choose **Create investigation**. After creation the empty canvas opens. **Cancel** or **×** discards an unsubmitted form.
4. Return to **Cases**. Search by any part of the name, reference or description, ignoring case. Clear the text to see everything. **List** and **Grid** change presentation. The count reflects matches. Cards show the node count and modification date, most recently modified first.
5. Click a card or choose **… → Open investigation**. To change its metadata, choose **… → Rename / edit case**, edit and select **Save changes**. The graph stays attached to that case.
6. To switch incidents, wait for saves and resolve drafts. Choose **Cases** and open a different card. Reopening a case loads its stored graph and view. Finish any needed undo operations first.

**Delete a case only after reviewing the target.** Export first if you may need the data. Choose **… → Delete case**, check the name and confirm **Delete case**. This removes the case, all its nodes, lines and evidence records together. Shared definitions and templates remain. Deleting the active case clears its remembered selection. Graph undo cannot recover a case.

## 4. Build and navigate a graph

### Canvas controls

| Location | Action | Example |
| --- | --- | --- |
| Center, empty case | **Create first node** | Start with the alert that opened the case. |
| Top left | **+ Add node** | Place an independent event near the view center, even when another node is selected. |
| Beside Add node | **Templates** | Choose a saved template to create an independent event. The selector appears only when templates exist. |
| Curved arrows | **Undo**, **Redo** | Recover a deleted node or repeat a move after persistence finishes. |
| Disk | **Save now** | Request immediate processing of pending accepted edits. Wait for the status before leaving. |
| After selecting a line | **Edit relationship** | Describe the link or disconnect it. Multiple selected lines can expose multiple buttons. |
| Bottom left | **+**, **−**, **Fit view** | Zoom in, zoom out, or frame the graph after adding a distant branch. |
| Bottom right | Minimap | Drag to another cluster or use the wheel over the map to zoom. |

Drag empty canvas to pan. Scroll over the graph to zoom toward the pointer, or pinch on supported devices. The zoom range is 15–250%. The dotted grid is a guide. Moving the view does not change event coordinates or consume an undo step. When lost, minimize large editors and use **Fit view**.

### Create, rename and move events

1. Click **Add node** or right-click empty space and choose **Add node here**. The app selects the new card. Placement can shift right to avoid another event.
2. Select the card and click **… → Rename event**, or right-click its body and choose **Rename event**. Replace **Untitled event** with a concise description, then **Save**. For example, enter “Successful sign-in to FIN-WS07”.
3. Drag the card body to reposition it. Release to commit the move. To move a cluster, Ctrl-click several cards (⌘-click on macOS) or Shift-drag a box fully around them, then drag the selection. A selection box can also select incident lines.
4. Click blank space to clear selection. Double-click a card or use **Open node details** for its editor.

A card shows its event type or a generic label, title, time or unknown time, field count, attachment count and marked IOC count. A filled bookmark means the event is significant. Long titles are clipped on cards. Open the editor to read them in full. Counts include fields that may appear under other tabs.

### Branch and connect

- **Create a child.** Select a sign-in, then click the small **+** near its lower-right corner or choose **Create connected node** from its menu. The child appears below the parent, shifted right if needed, with a line already attached. Repeat for parallel processes. **Child from template…** does the same with predefined fields.
- **Connect existing nodes.** Drag from the source card's bottom circle to the target's top circle. Alternatively click the two handles in sequence. Click empty canvas to abandon a pending click connection. Connect a separate authentication cluster this way if later evidence supports a link.
- **Explain a link.** Double-click or right-click the line, or select it and choose **Edit relationship**. Check the endpoint names. Enter a label such as “same host and logon ID” and **Save**. Clear the label and save to retain an unlabeled link.
- **Remove a line.** Open its dialog, choose **Disconnect** and confirm. Both nodes remain. To change endpoints, disconnect and draw the intended link.
- **Delete an event.** Open its menu, choose **Delete node**, review the title and confirm. Incident lines disappear with the node. Node attachments are removed with the node. Legacy citation records stay in the case. Use **Undo** after the change saves to restore the node and lines.

Multiple roots, disconnected groups, branching, reverse links and cycles are allowed. Self-links, links between cases and repeated pairs in the same direction are rejected. There is no automatic graph layout. Arrange cards to convey your reasoning and use labels to state what connects them.

The event menu also offers **Mark significant** / **Unmark significant**, **Save structure as template**, **Copy structure** and **Duplicate with values**, described below.

## 5. Compare events in floating editors

1. Double-click two different events. Click or focus a field in either editor to bring it forward. Reopening the same event raises or restores its existing editor.
2. Drag the title bar by its grip to move a window. Drag the lower-right corner to resize. Scroll within the window for long forms. The board bounds constrain placement.
3. Click **−** to minimize into the bottom dock. Click its title to reopen. The square maximizes within the board. **Restore** returns to the prior size. Restore before dragging or resizing.
4. Click **×** to close. Closing requests a flush of accepted edits. Correct or revert invalid fields and finish or cancel pending time or extraction edits first. Window position and open tabs are temporary.

For example, place the authentication and process editors side by side to compare host, identity and session ID. A relationship also provides a shortcut to a related editor.

Choose an **Event type** or type a custom category and press Enter. Categories are reusable across cases. Type over the selected title of a new event. Under **Event time → Edit time**, paste a timestamp or choose a date and time. A suffix such as Z or +05:30 supplies its zone. For input without a suffix, choose UTC, local, or an explicit offset. Check the UTC preview and select **Apply time**. The editor remembers your chosen input zone. Use **Set unknown** when the source lacks a time. Datetime properties use the same editor.

Choose **Mark significant** to include a pivotal event in the review list. Click **Significant** again to clear it. The node menu has the same toggle. A bookmark and an IOC flag are independent.

**Properties** displays attributes and entity fields. **Observations** holds analyst notes. **Attachments** stores files for the event and displays any legacy citation fields. **Relationships** lists incoming and outgoing links. Select a related event to open it.

## 6. Record structured properties

1. Under **Properties**, choose **Use a library field…** to insert a snapshot, or **Add property** to create a local text attribute. The editor switches to the matching section for an observation field.
2. New properties open for editing. For an existing property, choose **Edit**. Set its name, type, role and value, then **Done**. Use **text** for identifiers with leading zeros. Expand long text to see the complete value or use the copy button.
3. Repeat the same field for additional values. Each instance has its own value and marking. Use the trash icon to remove one. Confirm removal when it holds a value.
4. If a change is incompatible, correct the entry or choose **Revert**. Clear the previous value before changing to an incompatible format. Changing the role can move the row to another tab.

### Extract fields from a payload

In **Properties → Extract fields**, paste JSON, XML, quoted key-value fields, or multiline `name: value` text. Alternatively select a long-text field already on the event. Choose **Preview fields**. Review names, types and selections. Rename or deselect conflicts before **Add selected fields**. Confirmation adds the selected fields in one undoable edit and identifies the original long text as a raw payload. A pasted source is saved verbatim in its own long-text field. Mark an IOC separately after review.

### Value formats

| Type | What to enter | Example or constraint |
| --- | --- | --- |
| text | Short string or custom identifier | `SYN-SESSION-42` |
| longText | Multiline notes or excerpts | Analyst hypothesis |
| ip | Valid IPv4 or IPv6 | `203.0.113.45` or `2001:db8::45` |
| hostname | Host or domain name | `FIN-WS07` or `fin-ws07.example.test` |
| username | Account string, retaining case | `LAB/avery` |
| url | Absolute HTTP or HTTPS address | `https://portal.example.test/login`, stored as text |
| hash | Hexadecimal digest | 32, 40, 64 or 128 hex characters |
| port | Integer from 0 through 65535 | `443` |
| number | Finite numeric value | `0` failed attempts |
| boolean | Choose true, false or Unset | False and zero are meaningful values |
| datetime | Timestamp with an explicit or selected timezone | Auxiliary ingestion time |
| evidenceRef | Choose an existing case citation | Select its label and locator or choose Unlinked |

**Roles describe meaning.** Use **attribute** for a detail such as a port, **entity** for an identifier such as a host, **observation** for text or longText commentary, and **evidence** for an evidenceRef. The evidence type and role must occur together. Switch out of observation before changing a note to an incompatible type.

### Suggestions and IOC marking

For repeated values, insert the same definition in another event and focus or type in the value input. Choose a matching suggestion to populate it. The browser controls the dropdown and may show occurrence counts. The app checks the active case, type, role and either the same definition or matching trimmed, case-insensitive field name. It excludes the current field, blanks, observation and evidence fields, longText, boolean, datetime and strings matching its sensitive-name/value filter. The filter is heuristic. Keep credentials out of cases.

To flag an identifier for review, enter a valid nonempty **text**, **ip**, **hostname**, **username**, **url** or **hash** value in an attribute or entity field. Click its crosshair **Mark as IOC**. A dark pressed control denotes marking. Click **Unmark IOC** to remove it. A port, timestamp, observation or evidence reference cannot be marked.

An actual change to the stored value, type or role clears the flag, even if the new spelling would group with the previous one. Renaming the field alone preserves it. Selecting a suggestion does not inherit another field's mark. Verify and re-mark the new value when appropriate.

## 7. Reuse definitions and templates

### Property library

Open **Property library** and search by name, data type or role. A fresh database starts with Source IP, Destination IP, Username, Hostname, Destination Port, File Hash, and Observation. Deliberate deletions persist across restarts.

1. Select **New property**. Enter “Session ID”, choose **text** and **entity**, then **Save**.
2. Open an event and add it through **Use a library field…**. Enter the incident-specific ID there.
3. Use the library pencil to revise the definition or the trash can and **Delete** to remove it. Existing event and template fields retain their saved names, types and roles.

### Node templates

1. Open **Node templates → New template**. Name it “Authentication”. Set an optional event type and reusable description.
2. Pick library fields in the desired order or use **Custom field** and complete the name, type and role. Remove a draft row with **×**. Click **Save**.
3. Search templates by name, description, event type or field name. Use the pencil to edit or trash and confirm to delete. Existing events retain their fields.
4. On **Investigation**, choose the template from **Templates** or from **Child from template…** on a parent. The template name becomes the starting title. Enter a specific title, time and values.

To reuse a completed event form, choose **… → Save structure as template**. Supply a new reusable name and review the event type and field names before saving. These labels become global and may themselves contain case details. The app starts with an empty template name and description.

| Event menu choice | What carries over | What to check |
| --- | --- | --- |
| Save structure as template | Event type and field structures | Global form, no actual values or event links |
| Copy structure | Type, field snapshots and title with “(copy)” | New same-case node, empty fields, unknown time, no evidence links or marks |
| Duplicate with values | Event title, type, field definitions, ordinary values and their IOC marks | Set the new time and add event-specific details. |

Both actions assign fresh IDs and clear significance, relationships, timestamps, observations, attachments and legacy links. A duplicate also clears long-text fields explicitly marked **Raw event payload**.

## 8. Keep reasoning and citations separate

**Observations.** Open an event, choose **Observations → Add observation**, name the field and enter a note. Add one field for “Recorded facts” and another for “Hypothesis”. Edit in place or remove the individual row with the trash can. The consolidated page omits blank notes and keeps separate occurrences of identical text.

**Attachments.** Open the event’s **Attachments** tab. Drop or choose files, or paste a screenshot with Ctrl+V inside the editor. Text pastes into text inputs normally. Images in supported raster formats have a thumbnail you can enlarge. Add an optional description, download the original file, or choose **Remove**. Each file can be up to 8 MiB.

Use **Attachments** in the navigation rail for an offense summary or another general case file. The same page lists files by source event and preserves older text citations under **Legacy references**. Deleting an event removes its files; undo restores them.

## 9. Review the investigation

Choose a left-rail output after the graph saves. These views are derived from the active case. Search on each page, then click a source arrow or event title to return to the canvas with the node selected and its editor open. The jump requests 100% zoom and offsets the event to allow room for the window. Minimize the editor if space is tight.

| Page | Review workflow | Interpretation |
| --- | --- | --- |
| IOC collection | Search a value, field, type, role or event. Filter by type. Use the copy icon beside an occurrence to copy its original string. If clipboard access fails, select the text manually. | Groups marked occurrences by type and comparison value. IPv6 equivalents group together. Hostname case and one final dot are ignored. Hash case is ignored. Other strings compare exactly. Search can return a whole matching group. |
| Observations | Search a note, field name, event title, type or displayed time. Open the source to correct a hypothesis. | Only nonblank observation fields appear. Editing the source updates the next review. |
| Significant events | Search for a title, type or displayed time and open a bookmarked event. | Membership is manual. Unknown times remain unknown. The list has no guaranteed chronological order. |
| Attachments | Inspect the case files and files grouped by source event. | Existing text citations remain available under Legacy references. |

## 10. Save, undo and recover

The app writes accepted graph changes to this profile's IndexedDB. Text edits normally wait about 400 ms and can be grouped. Leaving a field, closing its editor or choosing **Save now** requests a flush. Discrete actions normally start saving immediately. Drag previews are temporary. The final move is one logical edit. Viewport changes save separately. Hiding a tab requests a flush, but a crash or forced reload can still lose uncommitted work.

| Status or symptom | What to do |
| --- | --- |
| Local storage | Workspace is ready. Check the case name and use explicit submit buttons on forms. |
| Saving… | Wait. If the disk button is enabled, click it to flush pending work. |
| Saved locally | The accepted operation has committed. This says nothing about a separate backup or a form awaiting submission. |
| Unsaved draft | Return to the editor and tab you were using. Correct or revert invalid input. Apply or cancel a timestamp or extraction draft. Restore minimized editors from the dock to locate drafts. |
| Operation failed | Read the inline error. Keep the tab open. For a storage failure check space, then use **Retry** where offered or resubmit the form. The graph queue stops until resolved. **Dismiss** only hides a notice. |
| Revision conflict | Copy any needed draft text somewhere appropriate. Reload the workspace and inspect the stored case before reapplying changes. There is no automatic merge or blind retry. |
| Unavailable | Resolve the lock or storage problem described in section 1, then **Retry**. |

Use **Undo** to reverse a mistaken graph edit, including a deletion with incident lines. **Redo** reapplies it. Wait for each replay to save. A failed replay leaves history in place. Correct the failure before continuing. The session holds up to 50 committed graph actions. New graph edits replace the redo path. Case management, global library operations, viewport changes and workspace replacement are outside graph history. Reopening a case, replacing the workspace or ending the session can reset history.

## 11. Back up and restore safely

1. Finish forms and wait for pending edits. Open **Backup and settings → Export workspace**. Confirm the JSON file appears in browser downloads. It contains all cases, viewports, events, links, attachments with file contents, legacy citations, reusable event types, definitions and templates. Window geometry, draft input and undo stacks are excluded.
2. Protect the plaintext file. Keep a separate copy before changing profiles or replacing data. The app imposes a 25 MiB limit, 50,000 total top-level records, 1,000 fields per event or template and 100,000 characters per string on import and export.
3. To restore, choose **Choose backup**. Select a local UTF-8 V1 or V2 JSON file. The app checks the document, versions, IDs, values, ownership and references before offering replacement. On rejection, read the error and use an intact compatible file.
4. Check the filename and case and event counts. **Export workspace** in the dialog backs up the current contents. Verify that download before proceeding. **Cancel** leaves the workspace in place.
5. **Replace workspace overwrites every case and reusable structure.** Choose it only for a deliberate full replacement. The collections change in one transaction. On failure, retain the original file and address the error. On success the dashboard opens with the restored cases. Reopen a case and compare its events and citations with the source.

There is no per-case merge, backup encryption or restore undo. For an isolated rehearsal, use the [synthetic walkthrough](INVESTIGATION_WALKTHROUGH.md).
