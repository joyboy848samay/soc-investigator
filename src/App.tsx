import { lazy, Suspense, useState } from 'react'
import { useStore } from 'zustand'
import {
  Bookmark, BookOpen, CircleAlert, CircleCheck, Crosshair, Database, Folder, LayoutTemplate,
  LoaderCircle, LockKeyhole, Network, NotebookPen, PanelLeft, Paperclip, Settings, ShieldCheck,
} from 'lucide-react'
import { workspace } from './app/bootstrap'
import { Button, Message } from './components/ui'
import { Dashboard } from './features/cases/Dashboard'
import './App.css'

const Canvas = lazy(() => import('./features/canvas/Canvas'))

const navigation = [
  ['Cases', Folder], ['Investigation', Network], ['IOC collection', Crosshair],
  ['Observations', NotebookPen], ['Significant events', Bookmark], ['Evidence', Paperclip],
  ['Property library', BookOpen], ['Node templates', LayoutTemplate], ['Backup and settings', Settings],
] as const

function Sidebar({ enabled, canResume, dashboard }: { enabled: boolean; canResume: boolean; dashboard: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const toggle = expanded ? 'Collapse navigation' : 'Expand navigation'
  return <aside className={expanded ? 'expanded' : ''}>
    <nav aria-label="Workspace">
      {navigation.map(([label, Icon]) => {
        const cases = label === 'Cases'
        const investigation = label === 'Investigation'
        const disabled = !enabled || (!cases && !(investigation && canResume))
        const hint = cases ? label : investigation ? canResume ? label : 'Investigation · Open a case first'
          : label + ' · Coming soon'
        return <button key={label} aria-label={label} title={hint} disabled={disabled}
          aria-current={(cases && dashboard) || (investigation && !dashboard) ? 'page' : undefined}
          onClick={() => workspace.navigate(cases)}>
          <Icon />{expanded && label}
        </button>
      })}
    </nav>
    <button aria-label={toggle} title={toggle} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      <PanelLeft />{expanded && toggle}
    </button>
  </aside>
}

const status = {
  draft: ['Unsaved draft', CircleAlert], initializing: ['Initializing…', LoaderCircle], loading: ['Loading cases…', LoaderCircle],
  ready: ['Local storage', Database], opening: ['Loading case…', LoaderCircle],
  saving: ['Saving…', LoaderCircle], saved: ['Saved locally', CircleCheck],
  failed: ['Operation failed', CircleAlert], blocked: ['Unavailable', LockKeyhole],
} as const

export default function App() {
  const { phase, active, dashboard, warning, error, conflict, graph, templates, definitions } = useStore(workspace.store)
  const [label, Icon] = status[phase]
  const loading = phase === 'initializing' || phase === 'loading'
  const blocked = phase === 'blocked'
  const enabled = !loading && !blocked && phase !== 'opening' && phase !== 'saving' && phase !== 'draft' && !graph?.feedback.getState().error && !conflict
  const record = dashboard ? undefined : active?.case

  return <>
    <header className="topbar">
      <button className="brand" disabled={!enabled} onClick={() => workspace.navigate(true)} aria-label="SOC Investigator cases">
        <span><ShieldCheck /></span><strong>SOC Investigator</strong>
      </button>
      <div className="crumb">
        {record ? <>
          <span>Investigation</span><span>/</span>
          <strong className="truncate" title={record.name}>{record.name}</strong>
          {record.offenseReference && <span className="reference truncate" title={record.offenseReference}>{record.offenseReference}</span>}
        </> : <strong>Cases</strong>}
      </div>
      <span className="status" role="status"><Icon />{label}</span>
    </header>
    <div className="shell">
      <Sidebar enabled={enabled} canResume={!!active} dashboard={dashboard} />
      <main>
        {warning && <p className="warning" role="alert">{warning}</p>}
        {blocked ? <Message icon={LockKeyhole} title="Workspace unavailable">
          <p role="alert">{error}</p><Button primary onClick={workspace.start}>Retry</Button>
        </Message> : loading ? <Message icon={LoaderCircle} title={label} />
          : record && active && graph ? <Suspense fallback={<Message icon={LoaderCircle} title="Loading canvas…" />}>
            <Canvas key={record.id} snapshot={active} graph={graph} definitions={definitions} templates={templates} />
          </Suspense> : <Dashboard controller={workspace} />}
      </main>
    </div>
  </>
}
