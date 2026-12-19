import { useState } from 'react'
import { Button } from '../../components/ui'
import type { Graph } from '../../application/graph'
import { extractFields, insertExtracted, type Candidate } from '../../domain/extraction'
import { dataTypes, type DataType, type InvestigationNode, type PropertyDefinition } from '../../domain/model'
import { parseValue } from './fields'
import { parseTimestamp } from '../../domain/time'

export function Extract({ node, definitions, graph, close }: {
  node: InvestigationNode; definitions: PropertyDefinition[]; graph: Graph; close: () => void
}) {
  const [payload, setPayload] = useState('')
  const [source, setSource] = useState('')
  const [rows, setRows] = useState<(Candidate & { selected: boolean })[]>([])
  const [error, setError] = useState('')
  function finish() { graph.invalid(node.id + ':extract', false); close() }
  function change(text: string, id: string) { setPayload(text); setSource(id); setRows([]); graph.invalid(node.id + ':extract', !!text) }
  return <section className="property">
    <label>Payload source<select value={source} onChange={e => {
      const field = node.properties.find(f => f.id === e.target.value)
      change(String(field?.value ?? ''), field?.id ?? '')
    }}><option value="">Paste payload</option>{node.properties.filter(p => p.dataType === 'longText').map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <textarea aria-label="Event payload" readOnly={!!source} value={payload} onChange={e => change(e.target.value, '')}/>
    <Button onClick={() => {
      try { setRows(extractFields(payload).map(row => {
        const def = definitions.find(d => {
          if (d.name.trim().toLowerCase() !== row.name.trim().toLowerCase() || d.dataType === 'evidenceRef') return false
          try {
            if (d.dataType === 'datetime') parseTimestamp(row.raw, '')
            else parseValue(d.dataType, row.raw)
            return true
          } catch { return false }
        })
        return { ...row, dataType: def?.dataType ?? row.dataType, selected: !node.properties.some(f => f.name.toLowerCase() === row.name.toLowerCase()) }
      })); setError('') } catch (e) { setError((e as Error).message) }
    }}>Preview fields</Button>
    {rows.map((row, i) => {
      function edit(patch: Partial<typeof row>) { setRows(items => items.map((old, j) => j === i ? { ...old, ...patch } : old)) }
      return <div key={i} className="property"><div className="editor-row">
        <input type="checkbox" aria-label={'Include ' + row.name} checked={row.selected} onChange={e => edit({ selected: e.target.checked })}/>
        <input aria-label="Extracted name" value={row.name} onChange={e => edit({ name: e.target.value })}/>
        <select aria-label="Extracted type" value={row.dataType} onChange={e => edit({ dataType: e.target.value as DataType })}>
          {dataTypes.filter(t => t !== 'evidenceRef' && t !== 'query').map(t => <option key={t}>{t}</option>)}</select></div>
        {node.properties.some(p => p.name.trim().toLowerCase() === row.name.trim().toLowerCase()) &&
          <small>A field already uses this name. Rename it here or leave it unchecked.</small>}
        <pre>{row.raw}</pre></div>
    })}
    {error && <p role="alert">{error}</p>}
    <Button disabled={!rows.some(r => r.selected)} onClick={() => {
      try {
        const current = graph.node(node.id)
        if (source && !current.properties.some(p => p.id === source && p.dataType === 'longText' && p.value === payload)) {
          throw new Error('The source field changed. Select it again and review the new preview.')
        }
        const properties = insertExtracted(current, rows.filter(r => r.selected), definitions)
        if (!source) {
          let name = 'Raw payload'
          for (let i = 2; properties.some(p => p.name.toLowerCase() === name.toLowerCase()); i++) name = 'Raw payload ' + i
          properties.push({ id: crypto.randomUUID(), name, dataType: 'longText', semanticRole: 'attribute', definitionId: null, ioc: null, rawPayload: true, value: payload })
        }
        if (graph.update(node.id, { properties: properties.map(p => p.id === source ? { ...p, rawPayload: true } : p) })) finish()
      } catch (e) { setError((e as Error).message) }
    }}>Add selected fields</Button><Button onClick={finish}>Cancel</Button>
  </section>
}
