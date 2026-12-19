import { useState, type DragEvent, type PointerEvent, type WheelEvent } from 'react'
import { CheckSquare, GripVertical, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import type { Graph } from '../../application/graph'
import type { InvestigationChecklistTask } from '../../domain/model'
import { Button, IconButton } from '../../components/ui'

interface Props {
  tasks: InvestigationChecklistTask[]
  graph: Graph
  disabled: boolean
  close: () => void
}

type DropTarget = { id: string; before: boolean }

export function ChecklistPanel({ tasks, graph, disabled, close }: Props) {
  const [newTitle, setNewTitle] = useState('')
  const [draftTitles, setDraftTitles] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [menuId, setMenuId] = useState<string>()
  const [draggedId, setDraggedId] = useState<string>()
  const [dropTarget, setDropTarget] = useState<DropTarget>()
  const completed = tasks.filter(task => task.completed).length

  function update(next: InvestigationChecklistTask[]) {
    setError('')
    if (!graph.checklist(next)) setError('Could not save checklist changes.')
  }

  function add() {
    const title = newTitle.trim()
    if (!title) { setError('Enter a task title before adding it.'); return }
    update([...tasks, { id: crypto.randomUUID(), title, notes: '', completed: false }])
    setNewTitle('')
  }

  function edit(id: string, changes: Partial<InvestigationChecklistTask>) {
    const task = tasks.find(item => item.id === id)
    if (!task) return
    update(tasks.map(item => item.id === id ? { ...item, ...changes } : item))
  }

  function editTitle(id: string, title: string) {
    setDraftTitles(previous => ({ ...previous, [id]: title }))
    if (title.trim()) edit(id, { title })
  }

  function move(id: string, direction: -1 | 1) {
    const index = tasks.findIndex(task => task.id === id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= tasks.length) return
    const next = [...tasks]
    const [task] = next.splice(index, 1)
    next.splice(target, 0, task!)
    update(next)
  }

  function remove(id: string) {
    update(tasks.filter(task => task.id !== id))
    setDraftTitles(previous => { const next = { ...previous }; delete next[id]; return next })
    setMenuId(undefined)
  }

  function closePanel() {
    if (Object.values(draftTitles).some(title => !title.trim())) {
      setError('Task titles cannot be empty. Complete or restore the title before closing.')
      return
    }
    close()
  }

  function stop(event: PointerEvent<HTMLElement> | WheelEvent<HTMLElement>) { event.stopPropagation() }

  function startDrag(event: DragEvent<HTMLButtonElement>, id: string) {
    if (disabled) { event.preventDefault(); return }
    setDraggedId(id)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', id)
  }

  function dragOver(event: DragEvent<HTMLElement>, id: string) {
    if (!draggedId || draggedId === id) return
    event.preventDefault()
    const bounds = event.currentTarget.getBoundingClientRect()
    setDropTarget({ id, before: event.clientY < bounds.top + bounds.height / 2 })
  }

  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    if (!draggedId || !dropTarget || draggedId === dropTarget.id) return clearDrag()
    const from = tasks.findIndex(task => task.id === draggedId)
    let target = tasks.findIndex(task => task.id === dropTarget.id)
    if (from < 0 || target < 0) return clearDrag()
    const next = [...tasks]
    const [task] = next.splice(from, 1)
    target = next.findIndex(item => item.id === dropTarget.id) + (dropTarget.before ? 0 : 1)
    next.splice(target, 0, task!)
    update(next)
    clearDrag()
  }

  function clearDrag() { setDraggedId(undefined); setDropTarget(undefined) }

  return <aside className="checklist-panel nowheel" aria-label="Investigation checklist" onPointerDown={stop} onWheel={stop} onKeyDown={event => {
    event.stopPropagation()
    if (event.key === 'Escape') {
      if (menuId) setMenuId(undefined)
      else closePanel()
    }
  }}>
    <div className="checklist-panel-heading"><div><strong><CheckSquare />Checklist</strong><span>{completed} of {tasks.length} complete</span></div></div>
    <div className="checklist-progress" aria-label={`${completed} of ${tasks.length} tasks complete`}><span style={{ width: tasks.length ? `${completed / tasks.length * 100}%` : '0%' }} /></div>
    <div className="checklist-list">
      {tasks.map((task, index) => {
        const title = draftTitles[task.id] ?? task.title
        const droppingBefore = dropTarget?.id === task.id && dropTarget.before
        const droppingAfter = dropTarget?.id === task.id && !dropTarget.before
        return <article className={`checklist-task${task.completed ? ' complete' : ''}${droppingBefore ? ' drop-before' : ''}${droppingAfter ? ' drop-after' : ''}`} key={task.id}
          onDragOver={event => dragOver(event, task.id)} onDrop={drop}>
          <div className="checklist-task-row">
            <button className="checklist-drag-handle nodrag nopan" type="button" draggable={!disabled} aria-label={`Reorder ${task.title}`} title="Drag to reorder"
              onDragStart={event => startDrag(event, task.id)} onDragEnd={clearDrag}><GripVertical /></button>
            <input className="nodrag nopan" type="checkbox" checked={task.completed} disabled={disabled} aria-label={`Complete ${task.title}`} onChange={event => edit(task.id, { completed: event.target.checked })} />
            <input className="checklist-title nodrag nopan" data-task-title={task.id} value={title} disabled={disabled} aria-label="Task title" onChange={event => editTitle(task.id, event.target.value)} />
            <IconButton label={`More actions for ${task.title}`} icon={MoreHorizontal} disabled={disabled} onClick={() => setMenuId(menuId === task.id ? undefined : task.id)} />
          </div>
          <details className="checklist-notes-disclosure" open={!!task.notes}><summary>{task.notes ? 'Notes' : 'Add notes'}</summary>
            <textarea className="checklist-notes nodrag nopan" value={task.notes} disabled={disabled} placeholder="Optional notes" aria-label={`Notes for ${task.title}`} onChange={event => edit(task.id, { notes: event.target.value })} />
          </details>
          {menuId === task.id && <div className="checklist-task-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => { setMenuId(undefined); document.querySelector<HTMLInputElement>(`[data-task-title="${task.id}"]`)?.focus() }}>Edit title</button>
            <button type="button" role="menuitem" onClick={() => { setMenuId(undefined); move(task.id, -1) }} disabled={index === 0}>Move up</button>
            <button type="button" role="menuitem" onClick={() => { setMenuId(undefined); move(task.id, 1) }} disabled={index === tasks.length - 1}>Move down</button>
            <button type="button" role="menuitem" onClick={() => remove(task.id)}><Trash2 />Delete task</button>
          </div>}
        </article>
      })}
      {!tasks.length && <p className="checklist-empty">No tasks yet. Add the first investigation step below.</p>}
    </div>
    <div className="checklist-add"><input className="nodrag nopan" value={newTitle} disabled={disabled} placeholder="New task title" aria-label="New checklist task" onChange={event => setNewTitle(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add() } }} /><Button disabled={disabled} onClick={add}><Plus />Add task</Button></div>
    {error && <p className="checklist-error" role="alert">{error}</p>}
  </aside>
}
