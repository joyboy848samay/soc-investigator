import { useState } from 'react'
import { useStore } from 'zustand'
import { Folder, FolderOpen, Grid2X2, List, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import type { WorkspaceController } from '../../application/workspace'
import { Actions, Button, Message, SearchField } from '../../components/ui'
import { CaseDialog, type CaseAction } from './CaseDialog'

export function Dashboard({ controller }: { controller: WorkspaceController }) {
  const { cases, counts, phase, error, conflict } = useStore(controller.store)
  const [query, setQuery] = useState('')
  const [list, setList] = useState(false)
  const [action, setAction] = useState<CaseAction>()
  const term = query.trim().toLowerCase()
  const visible = cases.filter(record => [record.name, record.offenseReference, record.description]
    .some(value => value?.toLowerCase().includes(term)))
  function showDialog(next: CaseAction) {
    controller.dismissError()
    setAction(next)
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
          return <article key={record.id} className="case">
            <button className="case-content" onClick={open} aria-label={'Open ' + record.name}>
              <span className="case-heading">
                <span className="tile"><Folder /></span>
                <span className="min-w-0">
                  <strong title={record.name}>{record.name}</strong>
                  <span className="metadata block truncate">{record.offenseReference || 'No offense reference'}</span>
                </span>
              </span>
              <span className="description">{record.description || 'No description'}</span>
              <span className="case-footer">
                <span>{count} node{count === 1 ? '' : 's'}</span>
                <span>Modified {new Date(record.updatedAt).toLocaleDateString()}</span>
              </span>
            </button>
            <Actions name={record.name} actions={[
              { label: 'Open investigation', icon: FolderOpen, run: open },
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
  </div>
}
