import { useStore } from 'zustand'
import { Attachments } from './Attachments'
import type { Graph } from '../application/graph'
import { useMemo, useState } from 'react'
import { ArrowUpRight, Copy, Search } from 'lucide-react'
import { workspace } from '../app/bootstrap'
import type { CaseSnapshot } from '../application/ports'
import type { OutputPage } from '../application/workspace'
import { IconButton, Message, SearchField } from '../components/ui'
import { outputs } from '../domain/outputs'
import type { InvestigationNode } from '../domain/model'
import { eventTimeLabel } from './canvas/fields'

const titles = {
  'IOC collection': ['Indicators of compromise', 'Values explicitly marked in this investigation.'],
  Observations: ['Investigation observations', 'Analyst notes in their original event context.'],
  'Significant events': ['Significant events', 'Events explicitly bookmarked during this investigation.'],
  Attachments: ['Attachments', 'Case files and attachments from individual events.'],
  Timeline: ['Timeline', 'Chronological view of investigation activity.'],
}

function Source({ node }: { node: InvestigationNode }) {
  return <button className="source" onClick={() => workspace.focus(node.id)}>
    <ArrowUpRight /><span><strong>{node.title}</strong>
      <small>{node.eventType || 'Event'} · {eventTimeLabel(node)}</small></span>
  </button>
}

export function Outputs({ page, snapshot, graph }: { graph: Graph; page: OutputPage; snapshot: CaseSnapshot }) {
  const feedback = useStore(graph.feedback)
  const { pending } = feedback
  const { nodes, evidenceReferences } = snapshot
  const id = snapshot.case.id
  const { indicators, observations, significant, evidence } = useMemo(() =>
    outputs(id, nodes, evidenceReferences), [id, nodes, evidenceReferences])
  const [query, search] = useState('')
  const [type, filter] = useState('')
  const [status, setStatus] = useState('')
  const [title, subtitle] = titles[page]
  const term = query.toLowerCase().trim()
  function matches(...parts: (string | null)[]) {
    return parts.some(value => value?.toLowerCase().includes(term))
  }
  function sourceMatches(node: InvestigationNode) {
    return matches(node.title, node.eventType, eventTimeLabel(node))
  }
  const results = []
  if (page === 'IOC collection') {
    for (const group of indicators) {
      const { field } = group[0]
      if (type && type !== field.dataType) continue
      if (!group.some(item => sourceMatches(item.node) || matches(item.value, item.field.name, item.field.dataType, item.field.semanticRole))) continue
      results.push(<article className="note" key={field.id}>
        <p>{field.dataType} · {group.length} {group.length === 1 ? 'occurrence' : 'occurrences'}</p>
        {group.map(item => <div className="output-row" key={item.field.id}>
          <div><strong>{item.value}</strong>
            <IconButton icon={Copy} label="Copy value" onClick={async () => {
              try {
                await navigator.clipboard.writeText(item.value)
                setStatus('Value copied')
              } catch { setStatus('Clipboard unavailable. Select the value to copy it manually.') }
            }} /><p>{item.field.name} · {item.field.semanticRole}</p>
          </div><Source node={item.node} />
        </div>)}
      </article>)
    }
  } else if (page === 'Observations') {
    for (const { node, field, value } of observations) {
      if (sourceMatches(node) || matches(value, field.name)) results.push(<article key={field.id} className="note">
        <p>{field.name}</p><div className="original">{value}</div><Source node={node} />
      </article>)
    }
  } else if (page === 'Significant events') {
    for (const node of significant) {
      if (sourceMatches(node)) results.push(<article key={node.id} className="note">
        <Source node={node} /><p>{node.properties.length} fields · {node.properties.filter(field => field.ioc).length} marked indicators</p>
      </article>)
    }
  } else {
    for (const { reference, sources } of evidence) {
      if (matches(reference.label, reference.kind, reference.locator, reference.description) || sources.some(sourceMatches)) {
        results.push(<article key={reference.id} className="note">
          <p>{reference.kind}</p><h3>{reference.label}</h3><div className="original">{reference.locator}</div>
          <p>{reference.description}</p>
          {sources.length ? sources.map(node => <Source key={node.id} node={node} />) : <p>Unlinked reference</p>}
        </article>)
      }
    }
  }

  return <div className="page"><div className="page-inner">
    <header className="page-head"><div><h1>{title}</h1><p>{subtitle}</p></div></header>
    {page === 'Attachments' && <>
      <div className="editor-row">
        <button className="button" disabled={pending || !feedback.undo} onClick={() => graph.history('undo')}>Undo</button>
        <button className="button" disabled={pending || !feedback.redo} onClick={() => graph.history('redo')}>Redo</button>
      </div>
      {feedback.error && <p role="alert">{feedback.error} {!feedback.conflict && <button onClick={() => graph.retry()}>Retry</button>}</p>}
      <h2>Case attachments</h2><Attachments files={snapshot.attachments} graph={graph} pending={pending} nodeId={null}/>
      {nodes.filter(node => snapshot.attachments.some(f => f.nodeId === node.id)).map(node => <section key={node.id}>
        <Source node={node}/><Attachments files={snapshot.attachments} graph={graph} pending={pending} nodeId={node.id}/>
      </section>)}
      {evidence.length > 0 && <h2>Legacy references</h2>}
    </>}
    {(page !== 'Attachments' || evidence.length > 0) && <div className="search-row">
      <SearchField value={query} change={search} label={page === 'Attachments' ? 'Search legacy references' : 'Search ' + page.toLowerCase()} />
      {page === 'IOC collection' && <select value={type} aria-label="Filter by data type" onChange={e => filter(e.target.value)}>
        <option value="">All types</option>
        {[...new Set(indicators.map(group => group[0].field.dataType))].map(item => <option key={item}>{item}</option>)}
      </select>}
    </div>}
    <p role="status">{status}</p>
    {results.length ? results : page !== 'Attachments' && <Message icon={Search} title={term || type ? 'No matches' : 'No entries yet'} />}
  </div></div>
}
