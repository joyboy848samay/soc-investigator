import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { FileCheck2, Folder, FolderOpen, Grid2X2, List, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import type { WorkspaceController } from '../../application/workspace'
import { Actions, Button, Message, SearchField } from '../../components/ui'
import { CaseDialog, type CaseAction } from './CaseDialog'
import { ConclusionDialog } from './ConclusionDialog'

function CaseContextMenu({ x, y, choose, close }: { x: number; y: number; choose: (action: 'open' | 'conclusion' | 'edit' | 'delete') => void; close: () => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus() }, [])
  return <div className="actions case-context-menu" role="menu" style={{ left: Math.max(8, Math.min(x, innerWidth - 250)), top: Math.max(8, Math.min(y, innerHeight - 190)) }} onPointerDown={event => event.stopPropagation()} onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); close() }
  }}>
    <button ref={first} role="menuitem" onClick={() => choose('conclusion')}><FileCheck2 />Analyst Conclusion</button>
    <button role="menuitem" onClick={() => choose('open')}><FolderOpen />Open investigation</button>
    <button role="menuitem" onClick={() => choose('edit')}><Pencil />Rename / edit case</button>
    <button role="menuitem" onClick={() => choose('delete')}><Trash2 />Delete case</button>
  </div>
}

export function Dashboard({ controller }: { controller: WorkspaceController }) {
  const { cases, counts, phase, error, conflict } = useStore(controller.store)
  const [query, setQuery] = useState('')
  const [list, setList] = useState(false)
  const [action, setAction] = useState<CaseAction>()
  const [conclusionCase, setConclusionCase] = useState<typeof cases[number]>()
  const [context, setContext] = useState<{ x: number; y: number; record: typeof cases[number] }>()
  useEffect(() => {
    if (!context) return
    const close = () => setContext(undefined)
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key) }
  }, [context])
  const term = query.trim().toLowerCase()
  const visible = cases.filter(record => [record.name, record.offenseReference, record.description]
    .some(value => value?.toLowerCase().includes(term)))
  function showDialog(next: CaseAction) {
    setContext(undefined)
    controller.dismissError()
    setAction(next)
  }
  function chooseContext(kind: 'open' | 'conclusion' | 'edit' | 'delete', record: typeof cases[number]) {
    setContext(undefined)
    if (kind === 'open') void controller.open(record.id)
    else if (kind === 'conclusion') setConclusionCase(record)
    else showDialog({ kind, record })
  }
  const create = () => showDialog({ kind: 'create' })

  return <div className="page">
    {!action && error && <p role="alert">{error}</p>}
    <div className="page-inner" inert={phase === 'opening' || conflict}>
      <header className="page-head">
        <div><h1>Investigations</h1><p>Manage and resume your investigation cases.</p></div>
        <Button primary onClick={create}><Plus />New case</Button>
      </header>
      <div className="search-row">
        <SearchField value={query} change={setQuery} />
        <Button onClick={() => setList(!list)}>{list ? <Grid2X2 /> : <List />}{list ? 'Grid' : 'List'}</Button>
      </div>
      <p className="metadata" role="status">{visible.length} investigation{visible.length === 1 ? '' : 's'} · Last modified first</p>
      <div className={list ? 'cards rows' : 'cards'}>
        {visible.map(record => {
          const open = () => void controller.open(record.id)
          const count = counts[record.id]
          const conclusion = record.conclusion
          const preview = [conclusion?.summary, conclusion?.reasoning].filter(text => text?.trim()).join(' · ')
          return <article key={record.id} className="case" onContextMenu={event => {
            event.preventDefault()
            event.stopPropagation()
            setContext({ x: event.clientX, y: event.clientY, record })
          }}>
            <button className="case-content" onClick={open} aria-label={'Open ' + record.name}>
              <span className="case-heading">
                <span className="tile"><Folder /></span>
                <span className="min-w-0">
                  <strong title={record.name}>{record.name}</strong>
                  <span className="metadata block truncate">{record.offenseReference || 'No offense reference'}</span>
                  <span className="case-verdict">{conclusion?.verdict || 'Not determined'}</span>
                </span>
              </span>
              <span className="description">{record.description || 'No description'}</span>
              {preview && <span className="case-conclusion-preview" title={preview}>{preview}</span>}
              <span className="case-footer">
                <span>{count} node{count === 1 ? '' : 's'}</span>
                <span>Modified {new Date(record.updatedAt).toLocaleDateString()}</span>
              </span>
            </button>
            <Actions name={record.name} actions={[
              { label: 'Open investigation', icon: FolderOpen, run: open },
              { label: 'Analyst Conclusion', icon: FileCheck2, run: () => setConclusionCase(record) },
              { label: 'Rename / edit case', icon: Pencil, run: () => showDialog({ kind: 'edit', record }) },
              { label: 'Delete case', icon: Trash2, run: () => showDialog({ kind: 'delete', record }) },
            ]} />
          </article>
        })}
      </div>
      {!cases.length ? <Message icon={FolderOpen} title="No investigations yet">
        <Button primary onClick={create}><Plus />Create investigation</Button>
      </Message> : !visible.length && <Message icon={Search} title="No matching investigations">
        <Button onClick={() => setQuery('')}>Clear search</Button>
      </Message>}
    </div>
    {action && <CaseDialog action={action} controller={controller} close={() => setAction(undefined)} />}
    {conclusionCase && <ConclusionDialog record={conclusionCase} controller={controller} close={() => setConclusionCase(undefined)} />}
    {context && <CaseContextMenu x={context.x} y={context.y} choose={kind => chooseContext(kind, context.record)} close={() => setContext(undefined)} />}
  </div>
}
