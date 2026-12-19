import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { propertyValueLabel, type InvestigationNode } from '../../domain/model'
import { pivotNodes, searchNodes, type Match } from '../../domain/search'
import { eventTimeLabel } from './fields'

export function SearchPanel({ nodes, caseId, pivot, close, focus }: { nodes: InvestigationNode[]; caseId: string; pivot?: string; close: () => void; focus: (id: string) => void }) {
  const [mode, setMode] = useState<'search' | 'pivot'>(pivot ? 'pivot' : 'search')
  const [query, setQuery] = useState(pivot ?? '')
  const results = useMemo<Match[]>(() => mode === 'pivot' ? pivotNodes(nodes, query, caseId) : searchNodes(nodes, query, caseId), [caseId, mode, nodes, query])
  return <aside className="canvas-search"><header><strong>{mode === 'pivot' ? 'Pivot on value' : 'Search canvas'}</strong><button aria-label="Close search" onClick={close}><X /></button></header><div className="search-switch"><button aria-pressed={mode === 'search'} onClick={() => setMode('search')}><Search />Search</button><button aria-pressed={mode === 'pivot'} onClick={() => setMode('pivot')}>Pivot</button></div><input autoFocus aria-label={mode === 'pivot' ? 'Pivot value' : 'Search canvas'} value={query} placeholder={mode === 'pivot' ? 'Value' : 'Search events, properties or observations'} onChange={e => setQuery(e.target.value)} /><p role="status">{query.trim() ? `${results.length} matching events` : 'Enter a value to begin.'}</p><div className="search-results">{results.map(result => <button className="search-result" key={result.node.id} onClick={() => focus(result.node.id)}><strong>{result.node.title}</strong><small>{result.node.eventType || 'Event'} · {eventTimeLabel(result.node)}</small>{result.reasons.filter(reason => !result.fields.some(field => field.name === reason)).map(reason => <span key={reason}>{reason}</span>)}{result.fields.map(field => <small key={field.id}>{field.name}: {propertyValueLabel(field.value)}</small>)}</button>)}</div></aside>
}
