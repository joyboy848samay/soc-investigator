import { lazy, Suspense, useState } from 'react'
import { useStore } from 'zustand'
import {
  Bookmark, BookOpen, CircleAlert, CircleCheck, Crosshair, Database, Folder, LayoutTemplate, FlaskConical,
  LoaderCircle, LockKeyhole, Network, NotebookPen, PanelLeft, Paperclip, Settings, ShieldCheck, Clock3, LibraryBig,
} from 'lucide-react'
import { workspace } from './app/bootstrap'
import { Button, Message } from './components/ui'
import { Dashboard } from './features/cases/Dashboard'
import { Library } from './features/Library'
import { Outputs } from './features/Outputs'
import { Backup } from './features/Backup'
import { Timeline } from './features/Timeline'
import { QueryLibrary } from './features/QueryLibrary'
const DeveloperTools = import.meta.env.VITE_DEVTOOLS ? (await import('./features/DeveloperTools')).DeveloperTools : undefined
import './App.css'

const Canvas = lazy(() => import('./features/canvas/Canvas'))
const InvestigationAnalysis = lazy(() => import('./features/analysis/InvestigationAnalysis').then(module => ({ default: module.InvestigationAnalysis })))

const navigation = [
  ['Cases', Folder], ['Investigation', Network], ['Investigation Analysis', NotebookPen], ['IOC collection', Crosshair],
  ['Observations', NotebookPen], ['Significant events', Bookmark], ['Attachments', Paperclip], ['Timeline', Clock3],
  ['Property library', BookOpen], ['Node templates', LayoutTemplate], ['Query Library', LibraryBig], ['Backup and settings', Settings], ...(DeveloperTools ? [['Developer Tools', FlaskConical] as const] : []),
] as const

function Sidebar({ enabled, canResume, current }: { enabled: boolean; canResume: boolean; current: string }) {
  const [expanded, setExpanded] = useState(false)
  const toggle = expanded ? 'Collapse navigation' : 'Expand navigation'
  return <aside className={expanded ? 'workspace-sidebar expanded' : 'workspace-sidebar'}>
    <nav aria-label="Workspace">
      {navigation.map(([label, Icon]) => {
        const cases = label === 'Cases'
        const investigation = label === 'Investigation'
        const needsCase = !cases && label !== 'Property library' && label !== 'Node templates' && label !== 'Query Library' && label !== 'Backup and settings' && label !== 'Developer Tools'
        const unavailable = needsCase && !canResume
        return <button key={label} aria-label={label} title={unavailable ? label + ' · Open a case first' : label}
          disabled={!enabled || unavailable} aria-current={current === label ? 'page' : undefined}
          onClick={() => cases || investigation ? workspace.navigate(cases) : workspace.visit(label)}>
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
  exporting: ['Exporting…', LoaderCircle], draft: ['Unsaved draft', CircleAlert], initializing: ['Initializing…', LoaderCircle], loading: ['Loading cases…', LoaderCircle],
  ready: ['Local storage', Database], opening: ['Loading case…', LoaderCircle],
  saving: ['Saving…', LoaderCircle], saved: ['Saved locally', CircleCheck],
  failed: ['Operation failed', CircleAlert], blocked: ['Unavailable', LockKeyhole],
} as const

export default function App() {
  const { phase, active, dashboard, page, focusId, warning, error, conflict, graph, templates, definitions } = useStore(workspace.store)
  const [label, Icon] = status[phase]
  const loading = phase === 'initializing' || phase === 'loading'
  const blocked = phase === 'blocked'
  const enabled = !loading && !blocked && phase !== 'exporting' && phase !== 'opening' && phase !== 'saving' && phase !== 'draft' && !graph?.feedback.getState().error && !conflict
  const navigationReason = blocked ? error : conflict ? 'This case changed elsewhere. Reload it to continue.'
    : graph?.feedback.getState().error ? 'A save failed. Retry or reload the case to continue.'
      : phase === 'draft' ? 'Finish or cancel unsaved edits to continue.'
        : loading ? label : phase === 'opening' ? 'Opening case…'
          : phase === 'exporting' ? 'Preparing backup…' : undefined
  const current = page ?? (dashboard ? 'Cases' : 'Investigation')
  const library = page === 'Property library' || page === 'Node templates'
  const record = library || current === 'Cases' || current === 'Query Library' || current === 'Backup and settings' || current === 'Developer Tools' ? undefined : active?.case

  return <>
    <header className="topbar">
      <button className="brand" disabled={!enabled} onClick={() => workspace.navigate(true)} aria-label="SOC Investigator cases">
        <span><ShieldCheck /></span><strong>SOC Investigator</strong>
      </button>
      <div className="crumb">
        {record ? <>
          <span>{current}</span><span>/</span>
          <strong className="truncate" title={record.name}>{record.name}</strong>
          {record.offenseReference && <span className="reference truncate" title={record.offenseReference}>{record.offenseReference}</span>}
        </> : <strong>{current}</strong>}
      </div>
      {import.meta.env.MODE === 'development' && <span className="development-badge">Development</span>}
      <span className="status" role="status"><Icon />{label}</span>
    </header>
    <div className="shell">
      <Sidebar enabled={enabled} canResume={!!active} current={current} />
      <main>
        {navigationReason && !blocked && <p className="navigation-message" role="status">{navigationReason}</p>}
        {warning && <p className="warning" role="alert">{warning}</p>}
        {blocked ? <Message icon={LockKeyhole} title="Workspace unavailable">
          <p role="alert">{error}</p><Button primary onClick={workspace.start}>Retry</Button>
        </Message> : loading ? <Message icon={LoaderCircle} title={label} />
          : page === 'Backup and settings' ? <Backup />
          : page === 'Query Library' ? <QueryLibrary />
          : library ? <Library key={page} templates={page === 'Node templates'} />
          : page === 'Timeline' && active && graph ? <Timeline snapshot={active} />
          : page === 'Investigation Analysis' && active && graph ? <Suspense fallback={<Message icon={LoaderCircle} title="Loading analysis editor…" />}><InvestigationAnalysis snapshot={active} graph={graph} /></Suspense>
          : page === 'Developer Tools' && DeveloperTools ? <DeveloperTools />
          : page && page !== 'Developer Tools' && page !== 'Timeline' && page !== 'Investigation Analysis' && active && graph ? <Outputs graph={graph} key={page} page={page} snapshot={active} />
          : record && active && graph ? <Suspense fallback={<Message icon={LoaderCircle} title="Loading canvas…" />}>
            <Canvas focusId={focusId} key={record.id} snapshot={active} graph={graph} definitions={definitions} templates={templates} />
          </Suspense> : <Dashboard controller={workspace} />}
      </main>
    </div>
  </>
}
