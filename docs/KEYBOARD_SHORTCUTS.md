# Keyboard and pointer reference

[User guide](USER_GUIDE.md) · [Practice incident](INVESTIGATION_WALKTHROUGH.md) · [Verification gaps](KNOWN_LIMITATIONS.md)

This reference follows the application handlers and the installed React Flow 13.1.0 source. Browser and OS defaults can intercept gestures. The tables describe configured behavior, with Brave checks still pending.

## Keyboard by focus

| Keys | Where | Effect |
| --- | --- | --- |
| Ctrl+V or ⌘V | Node editor | Paste a clipboard screenshot as an attachment. Text paste keeps the normal editing behavior. |
| Ctrl+Z or ⌘Z | Focus inside the investigation board | Undo the last committed graph action. |
| Ctrl+Shift+Z or ⌘Shift+Z | Same scope | Redo an undone action. A new graph change clears the forward path. |
| Escape | Board context menu open | Dismiss the menu first. |
| Escape | Board outside text controls and modal prompts | Clear the board notice, node and edge selection, and temporary position state. A focused React Flow element also receives its deselection handler. |
| Escape | Case actions popover or native modal dialog | Request dismissal. Busy dialogs block cancellation. Use the explicit Cancel button when unsure. |
| Tab / Shift+Tab | Page, dialog, graph, editor | Move focus forward/back through focusable controls. Keyboard focus on an off-screen node can pan the view. Focusing an editor brings it forward. |
| Enter / Space | Focused native button, including case card, editor tab, action or toolbar control | Activate the button. A case card opens the case. The ellipsis opens its actions. |
| Enter / Space | Focused React Flow node or edge | Select the element. On a node, use **Event actions → Open node details** to edit it. |
| Arrow keys | Selected, focused movable node or focused selection box | Move selected nodes by 5 canvas units per press. |
| Shift+Arrow | Same scope | Move by 20 units. Held keys may generate repeated edits. |
| Enter | Single-line form input with a submit action, e.g. case name | Browser form submission may run validation and save. In multiline titles, descriptions, labels and notes, Enter inserts a line break. Use the visible Save or Create button for certainty. |
| Arrow keys, Enter, Escape | Native selects, date controls and value suggestions | Browser-native choice and dismissal behavior varies. Select the intended value explicitly. |
| Tab or click away | Inline editor draft | Blur requests a flush of accepted edits. An invalid value stays available to correct or revert. |

**History scope.** The board listens for the letter Z with Ctrl or Meta. Shift chooses redo. It skips inputs, textareas, selects, editable content, the rename/relationship/delete prompt and the save-template dialog. Native text undo can therefore operate on a field. A toolbar or floating editor button inside the board can still pass keys to the board. If focus is in the header, sidebar or another page, use the board's curved-arrow buttons. Wait for saves and resolve drafts first. Replay is blocked during queued changes, including pending viewport saves.

**No assigned application shortcut** for Ctrl+Y, Ctrl+S, adding nodes, opening search, copying graph nodes or deleting with Delete/Backspace. Use the toolbar or menus. Browser shortcuts may still run. Escape does not close a floating editor or guarantee cancellation of a live drag. For a pending click connection, click empty canvas.

## Canvas gestures

| Gesture | Target and result |
| --- | --- |
| Click | A card selects it and shows the child **+**. A line selects it and exposes **Edit relationship**. Empty background clears selection and ends pending click-to-connect. |
| Double-click | Card body opens or raises its editor. A line opens **Relationship**. Background double-click zoom is disabled. Use one click on action buttons, which can fire twice on a double-click. |
| Right-click | Empty background → **Add node here**. Card → event actions. Relationship → edit its label or disconnect. The group box has no custom group menu. |
| Drag empty space with the primary button | Pan. Release to finish. Wheel movement over the ordinary canvas zooms by default. |
| Middle-button drag | Pan, including over nodes, edges and selection overlays where React Flow allows it. Browser autoscroll may compete. |
| Wheel / trackpad scroll | Zoom around the pointer, bounded to 15–250%. A supported pinch gesture also zooms. Ctrl-wheel can be interpreted as pinch. |
| Hold Space and scroll | React Flow temporarily enables scroll panning. Space also activates pan mode for dragging. On non-Mac systems Shift can redirect wheel deltas horizontally in scroll-pan mode, but Shift also requests selection. Test this combination on the target device. |
| Ctrl (⌘ on macOS) and scroll | React Flow's zoom activation modifier favors zoom over scroll panning. Plain wheel zoom is already enabled. |
| Ctrl-click (⌘-click on macOS) | Add or remove individual nodes or edges from the selection. |
| Shift + primary-button drag | Draw a selection rectangle. Fully enclose desired nodes. React Flow includes selectable edges attached to selected nodes, even when the other endpoint lies outside. |
| Drag a selected card or selection rectangle | Move selected events together. Dragging an unselected card normally selects and moves it. Positions commit on release. |
| Drag the bottom handle to another card's top handle | Create a directed link. You can also start from a target and finish at a source. The bottom source determines direction. |
| Click one handle, then a compatible handle | Alternative click-to-connect route. Click bare canvas to cancel. Same-end handles, self-links and repeat directed pairs cannot create a valid new link. |
| Drag near a viewport edge | React Flow enables automatic panning during node movement, connection drawing and rectangle selection. |
| Drag inside the lower-right minimap / wheel over it | Pan the main view / change zoom. No custom minimap click-to-jump action is wired. |
| Single-finger drag or two-finger pinch | React Flow supports touch panning, node and handle dragging, and pinch zoom where the device supplies compatible events. Use the ellipsis for menus on devices without right-click. Touch behavior remains unverified. |

The dots are a visual guide. Grid snapping is off. The **+**, **−** and **Fit view** controls at bottom left change the view. The toolbar **+ Add node** and selected card **+** create events instead. Read the target before clicking.

## Menus, forms and windows

| Pointer action | Result and context |
| --- | --- |
| Hover a rail icon or icon button | Read its title where supplied. Use the bottom panel button to show navigation text. The shield/brand and **Cases** return to the dashboard when enabled. |
| Click case ellipsis | Open a popover and focus the first action. Pick Open, Rename / edit or Delete. Click outside, move focus away or press Escape to dismiss. |
| Click **List** or **Grid** | Switch dashboard presentation. Search filters as you type. **Clear search** resets an empty result. |
| Click event ellipsis | Same menu as right-clicking the card. Click outside the menu layer, move focus to another control or press Escape to dismiss. |
| Click a floating window or focus one of its fields | Raise it. Opening the same node again raises or restores the existing window. |
| Primary-button drag on title bar / lower-right grip | Move / resize within the board. Header buttons do not start a drag. Restore a maximized window before moving or resizing it. |
| Click **−**, the dock title, square/restore icon or **×** | Minimize, reopen, maximize/restore or close. Correct blocked drafts first. Scroll inside the editor to reach lower fields. |
| Drag a multiline field's native resize grip where shown | Resize that text area independently of the floating window. |
| Click a tab, crosshair, bookmark, trash can or broken chain | Switch editor section, toggle IOC, toggle significance, remove the indicated item or unlink evidence. Check the confirmation target. |
| Click a source arrow/title or copy icon in an output | Jump to the event with its editor open, or copy the original IOC string to the clipboard. Clipboard access is browser dependent. |
| Click a pencil, trash can, field × or file chooser | Edit a reusable item, request deletion, remove one draft template field or select a local JSON file. Review the restore preview before replacing anything. |

**Source trail.** See [Canvas](../src/features/canvas/Canvas.tsx), [NodeEditor](../src/features/canvas/NodeEditor.tsx), [FloatingWindow](../src/components/FloatingWindow.tsx), [shared controls](../src/components/ui.tsx) and [graph commands](../src/application/graph.ts). For version-specific defaults after installation, inspect `@xyflow/react/src/container/ReactFlow`, `FlowRenderer`, `Pane`, node and edge wrappers, `useMoveSelectedNodes` and `@xyflow/system/src/xypanzoom` inside `node_modules`.
