# Lab: investigate a sign-in followed by a process start

**Question:** Did an unfamiliar remote sign-in lead to unauthorized activity on a finance workstation?

Use a separate Brave profile with a fresh installation and synthetic records only. Follow the [installation steps](USER_GUIDE.md) first. This exercise uses three manually entered events. No external system, real log file or command execution is required. Checkpoints describe expected results for you to verify.

## Source packet

All times below are **UTC on 2026-05-14**. The simulated alert says the source address is unusual for the account. No baseline or account-owner response accompanies the alert.

| Record | UTC time | Recorded information |
| --- | --- | --- |
| SYN-A101 | 09:12:00 | Remote interactive sign-in failed on FIN-WS07 for LAB/avery from 203.0.113.45. Security event 4625. No session ID recorded. |
| SYN-A102 | 09:14:00 | Remote interactive sign-in succeeded on FIN-WS07 for LAB/avery from 203.0.113.45. Security event 4624. Session ID 0x4B21. |
| SYN-P103 | 09:16:00 | Endpoint process-start record on FIN-WS07. Account LAB/avery, session ID 0x4B21, image powershell.exe, parent explorer.exe. No command line or script contents supplied. |

The source address is a documentation address. Treat it as a simulated pivot. The process name alone does not establish intent.

## 1. Open the case

Choose **Cases → New case**. Enter the following and select **Create investigation**.

| Field | Value |
| --- | --- |
| Case name | FIN-WS07 remote sign-in review |
| Offense reference | SYN-1042 |
| Description | Review a failed and successful remote sign-in followed by a process start. Verify whether the user authorized the session. |

Check the header for the case name and ticket. If you see **Workspace unavailable**, use the tab that owns the workspace or close it after saving and retry here.

## 2. Build reusable fields and a template

1. Open **Property library**. Search for **Session ID**. If absent, choose **New property**, enter that name, select **text** and **entity**, then **Save**. Text preserves the literal hexadecimal identifier.
2. Open **Node templates → New template**. Enter **Remote authentication** as the template name and **Authentication** as the event type.
3. Use **Library field…** repeatedly to add **Username**, **Hostname**, **Source IP** and **Session ID**. If a starter field was previously removed, recreate it using the formats in the [guide](USER_GUIDE.md).
4. Select **Custom field** twice. Add **Event ID** as **number / attribute** and **Successful** as **boolean / attribute**. Choose **Save**.
5. Return via **Investigation**. Choose **Remote authentication** in the top **Templates** selector. A new event should be selected. Double-click the card body.

**Checkpoint:** The form has six fields, an unknown event time and no investigation values. A template name and field labels are shared across cases. Keep case details out of them.

## 3. Enter the failed sign-in

Replace the event title with **Failed remote sign-in**. In **Event time (UTC)** enter 2026-05-14 at 09:12. Adapt date order to the browser picker. Set the following values under **Properties**.

| Field | Value |
| --- | --- |
| Username | LAB/avery |
| Hostname | FIN-WS07 |
| Source IP | 203.0.113.45 |
| Session ID | Leave empty |
| Event ID | 4625 |
| Successful | Select false |

Choose the crosshair on **Source IP** to flag the simulated pivot. In **Observations → Add observation**, name the field **Recorded fact** and enter “SYN-A101 records a failed remote interactive sign-in. No session ID is present.”

Open **Evidence → New reference**. Enter label **Failed logon record**, kind **siem-event**, locator **SYN-A101** and description **Synthetic security event 4625**. Select **Create and link**. Wait for **Saved locally** and minimize the editor with **−**.

**Checkpoint:** The event should show one IOC and one evidence link. False is an entered value. The empty session ID reflects a gap in the source.

## 4. Add the successful sign-in and label the comparison

1. Right-click **Failed remote sign-in** and select **Child from template… → Remote authentication**. The app creates an event and a line together. Move the new card if necessary.
2. Open its editor. Use **Successful remote sign-in**, 2026-05-14 at **09:14 UTC**. Reuse **LAB/avery**, **FIN-WS07** and **203.0.113.45**. Try selecting the matching suggestions. If they do not appear, enter the strings directly.
3. Enter **0x4B21** for Session ID, **4624** for Event ID and **true** for Successful. Check that the copied address has no inherited mark. Mark it with the crosshair and choose **Mark significant**.
4. In **Evidence**, create and link **Successful logon record**, kind **siem-event**, locator **SYN-A102**, description **Synthetic security event 4624**.
5. Minimize the editor. Double-click the connecting line, enter **Same account, host and IP · two minutes apart**, then **Save**.

**Interpretation:** The two records share identifiers. A failed attempt followed by success could be a password retry. Identity of the person at the keyboard remains unknown.

## 5. Add the process record independently

1. Right-click open canvas space and choose **Add node here**. Open the event and enter **PowerShell process started**, event type **Process start**, time **09:16 UTC** on the same date.
2. In **Properties**, choose **Use a library field…** for Username, Hostname and Session ID. Enter **LAB/avery**, **FIN-WS07** and **0x4B21**.
3. Choose **Add property** twice. Rename the local fields **Image** and **Parent image**. Keep **text / attribute** and enter **powershell.exe** and **explorer.exe** respectively. Leave Source IP off this event because the process record provides none.
4. Choose **Mark significant**. Under **Evidence**, create and link **Endpoint process record**, kind **siem-event**, locator **SYN-P103**, description **Synthetic process start. Command line unavailable.**
5. Choose **Link existing** and select **Successful logon record · SYN-A102** to cite the session context. This is the original sign-in citation shared with a second event. Editing that citation affects both.
6. Add two separate observations using the text below. Minimize the editor. Drag from the **bottom** circle of the successful sign-in to the **top** circle of the process card. Double-click the line and save **Matching host, account and session 0x4B21**.

| Observation name | Text |
| --- | --- |
| Recorded fact | SYN-P103 reports powershell.exe under explorer.exe in session 0x4B21. The successful sign-in record has the same session ID and host. |
| Working hypothesis | The session may have been used without authorization. An approved interactive task is also plausible. Request user confirmation and process telemetry before deciding. |

Use **Fit view**. Open both the successful sign-in and process editors. Move them by their title bars and compare the session IDs. In **Relationships**, check that the process has one incoming relationship. Click the related title to raise the other editor.

**Checkpoint:** Three nodes, two directed relationships, three distinct citations and four event-to-citation links. The failed sign-in has no demonstrated session ID match.

## 6. Practice undo, redo and IOC invalidation

Wait for saving to finish between actions. Use the toolbar arrows so text-field focus cannot intercept the shortcuts.

1. Minimize the editors. Drag the process card to the right and release. Choose **Undo** to restore its position, then **Redo** to reapply the move.
2. Open the successful sign-in. Select the entire Source IP value and replace it in one paste with **203.0.113.46**. This is a temporary exercise value. Click outside the field. The IOC marker should clear.
3. After saving, choose **Undo** once. Verify **203.0.113.45** and its marker return together. If editing produced several actions, check the value and flag after each undo until both match the source packet.
4. Optionally choose **Copy structure** on the process card. Inspect the empty fields and unknown time, then undo creation before continuing. **Duplicate with values** would also carry observations and shared evidence links. Neither action copies relationships.

## 7. Review the four outputs

| Destination | Action and expected result |
| --- | --- |
| IOC collection | Filter to **ip** and search **203.0.113.45**. Expect one group with two marked occurrences and two source events. Use the copy icon on one occurrence. |
| Observations | Search **hypothesis** to isolate the analyst's interpretation. Clear search to see all three notes. |
| Significant events | Expect the successful sign-in and the process start. Open the process via its source arrow and verify the editor and selected card refer to the same event. |
| Evidence | Search **SYN-A102**. Expect one shared citation with two event sources. Clear search to inspect the three distinct records. |

If counts differ, check filters, blank rows, duplicate fields and explicit marks. To correct data, follow a source, edit it, wait for saving and reopen the output. An output view does not store an independent copy.

## 8. Verify persistence and protect the work

1. Choose **Cases**, search **SYN-1042** and check the three-node count. Open the case. Pan and zoom, wait for the pending view save and verify the header shows **Saved locally**.
2. Reload the extension page. Check the title, graph, labels, view, process fields and IOC group. If the dashboard opens, search for the case again. Open windows and undo history are temporary.
3. Open **Backup and settings → Export workspace**. Check that a timestamped JSON download exists and keep it secure. It includes every case and reusable structure in that installation.
4. For a validation-only check, choose **Choose backup**, select the file and review the preview. In a clean lab it should report one case and three events. Choose **Cancel**.
5. For a replacement test use a separate disposable profile with an empty workspace. Load the extension there, choose the file again and confirm **Replace workspace**. Reopen the restored case and compare all four outputs. This operation replaces every existing case and library item in the destination.

**Suggested handoff:** “A failed remote sign-in preceded a successful one from the same reported IP. A process start shares the successful session's host, account and ID. Authorization and command contents remain unresolved. Review with the account owner and request additional endpoint records.”
