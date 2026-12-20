import { useState } from 'react'
import { useStore } from 'zustand'
import type { Graph } from '../../application/graph'
import type { CaseSnapshot } from '../../application/ports'
import { BlockNoteEditor } from './BlockNoteEditor'
import type { DocumentKind } from './types'
import './Analysis.css'
import { workspace } from '../../app/bootstrap'

export function InvestigationAnalysis({ graph, snapshot }: { graph: Graph; snapshot: CaseSnapshot }) {
  const [kind, setKind] = useState<DocumentKind>('analysis')
  const feedback = useStore(graph.feedback)
  const queryLibrary = useStore(workspace.store, state => state.queryLibrary)
  const title = kind === 'analysis' ? 'Analysis' : 'Rough Work'
  return <div className="page analysis-page">
    <div className="analysis-inner">
      <header className="analysis-heading">
        <div><p className="eyebrow">CASE WORKSPACE</p><h1>Investigation Analysis</h1><p>Write freely alongside the investigation. No prescribed analytical structure is required.</p></div>
        <div className="analysis-case-meta"><strong>{snapshot.case.name}</strong><span>{snapshot.case.offenseReference || 'No offense reference'}</span></div>
      </header>
      {feedback.error && <p className="analysis-alert" role="alert">{feedback.error}</p>}
      <nav className="analysis-tabs" aria-label="Investigation documents">
        <button className={kind === 'analysis' ? 'selected' : ''} onClick={() => setKind('analysis')}>Analysis<span>Included in future reports</span></button>
        <button className={kind === 'roughWork' ? 'selected' : ''} onClick={() => setKind('roughWork')}>Rough Work<span>Persistent · excluded by default</span></button>
      </nav>
      <section className="analysis-card">
        <header><div><h2>{title}</h2><p>{kind === 'analysis' ? 'Record evidence, reasoning and working conclusions in your own structure.' : 'Keep exploratory thoughts and fragments separate from the report-facing analysis.'}</p></div><span className="analysis-native-label">BlockNote editor</span></header>
        <div hidden={kind !== 'analysis'}><BlockNoteEditor graph={graph} documents={snapshot.documents} kind="analysis" nodes={snapshot.nodes} queryLibrary={queryLibrary} standaloneIndicators={snapshot.case.standaloneIndicators ?? []} mitreMappings={snapshot.mitreMappings ?? snapshot.case.mitreMappings ?? []} /></div>
        <div hidden={kind !== 'roughWork'}><BlockNoteEditor graph={graph} documents={snapshot.documents} kind="roughWork" nodes={snapshot.nodes} queryLibrary={queryLibrary} standaloneIndicators={snapshot.case.standaloneIndicators ?? []} mitreMappings={snapshot.mitreMappings ?? snapshot.case.mitreMappings ?? []} /></div>
      </section>
      <p className="analysis-help">Analysis and Rough Work are case-owned and saved locally. Editor undo/redo stays inside BlockNote; investigation graph undo/redo remains separate.</p>
    </div>
  </div>
}
