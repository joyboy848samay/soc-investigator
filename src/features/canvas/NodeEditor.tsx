import { useId, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { Bookmark, Crosshair, Plus, Trash2, Unlink } from 'lucide-react'
import { Button, IconButton } from '../../components/ui'
import type { Graph } from '../../application/graph'
import type { CaseSnapshot } from '../../application/ports'
import { dataTypes, evidenceKinds, semanticRoles, type DataType, type EvidenceKind, type EvidenceReference,
  type InvestigationNode, type PropertyDefinition, type PropertyInstance, type SemanticRole } from '../../domain/model'
import { inputValue, parseValue, suggestionCounts } from './fields'

interface Props {
  graph: Graph
  snapshot: CaseSnapshot
  definitions: PropertyDefinition[]
  node: InvestigationNode
  open: (id: string) => void
  edge: (id: string) => void
}

const tabs = ['Properties', 'Observations', 'Evidence', 'Relationships'] as const
type Tab = typeof tabs[number]

function section(role: SemanticRole): Tab {
  if (role === 'observation') return 'Observations'
  if (role === 'evidence') return 'Evidence'
  return 'Properties'
}

function blank(role: SemanticRole, dataType: DataType, name: string): PropertyInstance {
  return { id: crypto.randomUUID(), name, dataType, semanticRole: role, definitionId: null, value: null, ioc: null }
}

function Draft({ graph, field, value, accept, children }: {
  graph: Graph
  field: string
  value: string
  accept: (value: string) => boolean
  children: (props: { value: string; onChange: (event: { target: { value: string } }) => void }) => ReactNode
}) {
  const [draft, setDraft] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  function reset() {
    setInvalid(false)
    graph.invalid(field, false)
    setDraft(undefined)
  }
  function change(event: { target: { value: string } }) {
    const raw = event.target.value
    try {
      if (accept(raw)) {
        graph.invalid(field, false)
        setInvalid(false)
        setDraft(raw)
        return
      }
    } catch {
      // Keep incomplete typed values outside the validated projection.
    }
    setInvalid(true)
    graph.invalid(field, true)
    setDraft(raw)
  }
  return <div className="draft" onBlur={() => {
    if (!invalid) setDraft(undefined)
    graph.flush()
  }}>
    {children({ value: draft ?? value, onChange: change })}
    {invalid && <div role="alert">Invalid or unsaved input. <button onClick={reset}>Revert</button></div>}
  </div>
}

function PropertyRow({ node, graph, snapshot, field }: Pick<Props, 'node' | 'graph' | 'snapshot'> & { field: PropertyInstance }) {
  const list = useId()
  const [error, setError] = useState('')
  const type = field.dataType
  const invalid = useStore(graph.feedback, state => state.invalid.some(key => key.startsWith(node.id + ':' + field.id + ':')))
  function edit(patch: Partial<PropertyInstance>, typing = false) {
    setError('')
    return graph.property(node.id, { ...field, ...patch }, typing)
  }

  function configure(patch: Partial<PropertyInstance>) {
    try {
      edit(patch)
    } catch {
      setError(patch.ioc ? 'Only nonempty identifier values can be marked.' : 'Incompatible type, role or value. Clear the value first.')
    }
  }

  const value = <Draft field={node.id + ':' + field.id + ':value'} graph={graph} value={inputValue(type, field.value)}
    accept={raw => edit({ value: parseValue(type, raw) }, true)}>
    {props => {
      if (type === 'boolean') return <select aria-label={field.name} {...props}>
        <option value="">Unset</option><option>true</option><option>false</option>
      </select>
      if (type === 'evidenceRef') return <select aria-label={field.name} {...props}>
        <option value="">Unlinked</option>
        {snapshot.evidenceReferences.map(ref => <option key={ref.id} value={ref.id}>{ref.label} · {ref.locator}</option>)}
      </select>
      if (type === 'longText') return <textarea aria-label={field.name} placeholder="Enter text" {...props} />
      const options = suggestionCounts(snapshot.nodes, field, node.caseId)
      return <>
        <input aria-label={field.name} type={type === 'datetime' ? 'datetime-local' : 'text'}
          step={type === 'datetime' ? '0.001' : undefined} inputMode={type === 'port' ? 'numeric' : type === 'number' ? 'decimal' : undefined}
          placeholder="Enter value" list={options.size ? list : undefined} {...props} />
        {options.size > 0 && <datalist id={list}>{Array.from(options, ([option, count]) =>
          <option key={option} value={option} label={count + (count === 1 ? ' occurrence' : ' occurrences')} />)}</datalist>}
      </>
    }}
  </Draft>

  return <div className="property">
    <div className="editor-row">
      <Draft graph={graph} field={node.id + ':' + field.id + ':name'} value={field.name}
        accept={name => edit({ name }, true)}>
        {props => <input aria-label="Property name" {...props} />}
      </Draft>
      <select disabled={invalid} aria-label="Data type" value={type} onChange={event => {
        const dataType = event.target.value as DataType
        const semanticRole = dataType === 'evidenceRef' ? 'evidence' : field.semanticRole === 'evidence' ? 'attribute' : field.semanticRole
        configure({ dataType, semanticRole })
      }}>{dataTypes.map(item => <option key={item} value={item}>{item === 'datetime' ? 'datetime (UTC)' : item}</option>)}</select>
      <select disabled={invalid} aria-label="Semantic role" value={field.semanticRole}
        onChange={event => configure({ semanticRole: event.target.value as SemanticRole })}>
        {semanticRoles.map(role => <option key={role}>{role}</option>)}
      </select>
      <IconButton label={type === 'evidenceRef' ? 'Unlink reference' : 'Remove property'} icon={type === 'evidenceRef' ? Unlink : Trash2}
        onClick={() => {
          if (field.value !== null && !window.confirm('Remove this property from the event?')) return
          if (graph.update(node.id, { properties: node.properties.filter(item => item.id !== field.id) })) {
            graph.invalid(node.id + ':' + field.id + ':value', false)
            graph.invalid(node.id + ':' + field.id + ':name', false)
          }
        }} />
    </div>
    <div className="editor-row">
      {value}
      {section(field.semanticRole) === 'Properties' && <IconButton disabled={invalid} icon={Crosshair}
        label={field.ioc ? 'Unmark IOC' : 'Mark as IOC'} aria-pressed={!!field.ioc}
        onClick={() => configure({ ioc: field.ioc ? null : { markedAt: Date.now() } })} />}
    </div>
    {error && <p role="alert">{error}</p>}
  </div>
}

function EvidenceForm({ graph, node, reference, close }: Pick<Props, 'graph' | 'node'> & {
  reference?: EvidenceReference; close: () => void
}) {
  const [error, setError] = useState('')
  return <form className="property" onChange={() => graph.invalid(node.id + ':reference', true)} onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (key: string) => String(form.get(key))
    try {
      if (graph.evidence(node.id, {
        label: text('label'), kind: text('kind') as EvidenceKind, locator: text('locator'), description: text('description'),
      }, reference)) close()
    } catch (error) {
      setError(error instanceof Error && error.message === 'Reference changed'
        ? 'This reference changed in another editor. Copy your edits and reopen it.'
        : 'Enter a label and locator for the reference.')
    }
  }}>
    <label>Label<input name="label" defaultValue={reference?.label} required /></label>
    <label>Kind<select name="kind" defaultValue={reference?.kind}>
      {evidenceKinds.map(kind => <option key={kind}>{kind}</option>)}
    </select></label>
    <label>Locator<input name="locator" defaultValue={reference?.locator} required /></label>
    <label>Description<textarea name="description" defaultValue={reference?.description} /></label>
    {error && <p role="alert">{error}</p>}
    <div className="editor-row">
      <Button onClick={close}>Cancel</Button>
      <Button primary type="submit">{reference ? 'Update shared reference' : 'Create and link'}</Button>
    </div>
  </form>
}

export function NodeEditor({ node, graph, definitions, snapshot, open, edge }: Props) {
  const [tab, select] = useState<Tab>('Properties')
  const [reference, setReference] = useState<EvidenceReference | 'new'>()
  const [error, setError] = useState('')
  const time = node.eventTime
  const id = node.id
  const relationships = snapshot.relationships.filter(item => item.sourceNodeId === id || item.targetNodeId === id)
  function closeReference() {
    graph.invalid(id + ':reference', false)
    setReference(undefined)
  }
  function add(item: PropertyInstance) {
    if (graph.property(id, item)) select(section(item.semanticRole))
  }

  return <>
    <div className="editor-row">
      <Draft field={id + ':type'} graph={graph} value={node.eventType ?? ''}
        accept={eventType => graph.update(id, { eventType: eventType || null }, 'type')}>
        {props => <input aria-label="Event type" placeholder="Event type" {...props} />}
      </Draft>
      <Button aria-pressed={node.significant} onClick={() => graph.update(id, { significant: !node.significant })}>
        <Bookmark />{node.significant ? 'Significant' : 'Mark significant'}
      </Button>
    </div>
    <Draft field={id + ':title'} graph={graph} value={node.title} accept={title => graph.update(id, { title }, 'title')}>
      {props => <textarea className="event-title" rows={2} aria-label="Event title" {...props} />}
    </Draft>
    <div className="editor-row">
      <label>Event time (UTC)
        <input type="datetime-local" step="0.001" value={time.kind === 'unknown' ? '' : inputValue('datetime', time.utcMs)}
          onChange={event => {
            const value = event.target.valueAsNumber
            if (Number.isFinite(value)) graph.update(id, { eventTime: { kind: 'exact', utcMs: value } }, 'time')
          }} />
      </label>
      <Button disabled={time.kind === 'unknown'} onClick={() => graph.update(id, { eventTime: { kind: 'unknown' } })}>
        {time.kind === 'unknown' ? 'Time unknown' : 'Set unknown'}
      </Button>
    </div>
    <div className="tabs">{tabs.map(name =>
      <button key={name} aria-pressed={tab === name} onClick={() => select(name)}>
        {name} <small>{name === 'Relationships' ? relationships.length : node.properties.filter(item => section(item.semanticRole) === name).length}</small>
      </button>)}</div>
    {tab === 'Properties' && <div className="editor-row">
      <select className="grow" aria-label="Add from property library" value="" onChange={event => {
        const def = definitions.find(item => item.id === event.target.value)
        if (def) add({ ...blank(def.semanticRole, def.dataType, def.name), definitionId: def.id })
      }}>
        <option value="" disabled>Use a library field…</option>
        {definitions.map(def => <option key={def.id} value={def.id}>{def.name}</option>)}
      </select>
      <Button primary onClick={() => add(blank('attribute', 'text', 'New property'))}><Plus />Add property</Button>
    </div>}
    {tab === 'Observations' && <Button primary onClick={() => add(blank('observation', 'longText', 'Observation'))}>
      <Plus />Add observation</Button>}
    {tab === 'Evidence' && <div className="editor-row">
      <Button primary disabled={!!reference} onClick={() => setReference('new')}><Plus />New reference</Button>
      <Button onClick={() => add(blank('evidence', 'evidenceRef', 'Evidence'))}>Link existing</Button>
    </div>}
    {node.properties.map(field => <div key={field.id} hidden={section(field.semanticRole) !== tab}>
      <PropertyRow {...{ graph, node, snapshot, field }} />
    </div>)}
    <div hidden={tab !== 'Evidence'}>
      {reference && <EvidenceForm graph={graph} node={node}
        reference={reference === 'new' ? undefined : reference} close={closeReference} />}
      <h3>Case references</h3>
      {snapshot.evidenceReferences.map(item => <div className="editor-row" key={item.id}>
        <div className="grow"><strong>{item.label}</strong><p>{item.kind} · {item.locator}</p><p>{item.description}</p></div>
        <Button disabled={!!reference} onClick={() => setReference(item)}>Edit</Button>
        <IconButton disabled={!!reference} label="Delete reference" icon={Trash2} onClick={() => {
          if (!window.confirm('Delete this case reference?')) return
          try {
            if (graph.deleteEvidence(item.id)) {
              setError('')
            }
          } catch { setError('Unlink this reference from all events before deleting it.') }
        }} />
      </div>)}
      {error && <p role="alert">{error}</p>}
    </div>
    {tab === 'Relationships' && <>
      {!relationships.length && <p>No connected events.</p>}
      {relationships.map(item => {
        const outgoing = item.sourceNodeId === id
        const related = snapshot.nodes.find(other => other.id === (outgoing ? item.targetNodeId : item.sourceNodeId))!
        return <div className="editor-row" key={item.id}>
          <button className="related" onClick={() => open(related.id)}>
            <small>{outgoing ? 'Outgoing to' : 'Incoming from'}</small>
            <strong>{related.title}</strong>{item.label}
          </button>
          <Button onClick={() => edge(item.id)}>Edit relationship</Button>
        </div>
      })}
    </>}
  </>
}
