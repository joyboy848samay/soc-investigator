import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { Bookmark, Crosshair, Copy, Plus, Trash2, Unlink } from 'lucide-react'
import { Button, IconButton, SearchField } from '../../components/ui'
import type { Graph } from '../../application/graph'
import type { CaseSnapshot } from '../../application/ports'
import { workspace } from '../../app/bootstrap'
import { dataTypes, queryLanguages, semanticRoles, propertyValueLabel, type DataType, type QueryValue,
  type InvestigationNode, type PropertyDefinition, type PropertyInstance, type QueryLibraryRecord, type SemanticRole } from '../../domain/model'
import { EventTypeInput } from '../EventTypeInput'
import { Timestamp } from './Timestamp'
import { Extract } from './Extract'
import { Attachments } from '../Attachments'
import { inputValue, occurrenceDurationLabel, parseValue, suggestionCounts } from './fields'
import { validPropertyValue } from '../../domain/validation'
import { QueryLibraryDialog, QueryLibraryPicker, type FormState } from '../QueryLibrary'
import { newQueryLibraryRecord } from '../queryLibraryShared'
import { filterLibraryFields } from './libraryFieldSearch'
import { groupMitrePickerTechniques, type MitrePickerTechnique } from './mitrePickerTree'
import mitreCatalog from '../../data/mitreEnterprise.json'

interface Props {
  graph: Graph
  snapshot: CaseSnapshot
  definitions: PropertyDefinition[]
  node: InvestigationNode
  open: (id: string) => void
  edge: (id: string) => void
  pivot: (value: string) => void
}

const tabs = ['Properties', 'Observations', 'Attachments', 'Relationships'] as const
type Tab = typeof tabs[number]

function section(role: SemanticRole): Tab {
  if (role === 'observation') return 'Observations'
  if (role === 'evidence') return 'Attachments'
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

const emptyQuery: QueryValue = { language: 'AQL', customLanguage: '', text: '' }

function LibraryFieldPicker({ definitions, choose }: { definitions: PropertyDefinition[]; choose: (definition: PropertyDefinition) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const results = filterLibraryFields(definitions, query)

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', outside)
    return () => window.removeEventListener('pointerdown', outside)
  }, [open])

  function select(definition: PropertyDefinition) {
    choose(definition)
    setOpen(false)
    setQuery('')
    trigger.current?.focus()
  }

  return <div className="library-field-picker" ref={root}>
    <Button ref={trigger} className="library-field-trigger" aria-haspopup="listbox" aria-expanded={open} disabled={!definitions.some(definition => definition.dataType !== 'evidenceRef')} onClick={() => { setOpen(value => !value); setQuery(''); setActive(0) }}>Use a library field</Button>
    {open && <div className="library-field-menu">
      <SearchField label="Search library fields by name or type" placeholder="Search name or type…" value={query} change={value => { setQuery(value); setActive(0) }} autoFocus className="library-field-search" inputProps={{ role: 'combobox', 'aria-expanded': true, 'aria-controls': listId, 'aria-activedescendant': results[active] ? `${listId}-${active}` : undefined, onKeyDown: event => {
        if (event.key === 'ArrowDown' && results.length) { event.preventDefault(); setActive(index => (index + 1) % results.length) }
        else if (event.key === 'ArrowUp' && results.length) { event.preventDefault(); setActive(index => (index - 1 + results.length) % results.length) }
        else if (event.key === 'Enter' && results.length) { event.preventDefault(); select(results[active] ?? results[0]!) }
        else if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus() }
      } }} />
      <div id={listId} className="library-field-options" role="listbox" aria-label="Library fields">
        {results.map((definition, index) => <button id={`${listId}-${index}`} key={definition.id} type="button" role="option" aria-selected={index === active} className={index === active ? 'library-field-option active' : 'library-field-option'} onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => select(definition)}><strong>{definition.name}</strong><small>{definition.dataType}</small></button>)}
        {!results.length && <p className="library-field-empty">No fields match this name or type.</p>}
      </div>
      <p className="library-field-hint">Use ↑ and ↓ to browse · Enter to select · Esc to close</p>
    </div>}
  </div>
}

function QueryEditor({ nodeId, field, graph, setError }: { nodeId: string; field: PropertyInstance; graph: Graph; setError: (value: string) => void }) {
  const [draft, setDraft] = useState<QueryValue>(field.value && typeof field.value === 'object' ? field.value : emptyQuery)
  const key = field.id + ':value'
  function change(next: QueryValue) {
    setDraft(next)
    if (validPropertyValue('query', next) as boolean) {
      setError('')
      graph.invalid(key, false)
      graph.property(nodeId, { ...field, value: next }, true)
    } else {
      graph.invalid(key, true)
      setError(next.language === 'Other' && !next.customLanguage.trim() ? 'Enter a custom language name.' : 'Enter query text before saving.')
    }
  }
  return <div className="query-editor" onBlur={() => graph.flush()}>
    <div className="query-editor-grid"><label>Query language<select aria-label="Query language" value={draft.language} onChange={event => change({ ...draft, language: event.target.value as QueryValue['language'] })}>{queryLanguages.map(language => <option key={language}>{language}</option>)}</select></label>{draft.language === 'Other' && <label>Custom language name<input aria-label="Custom language name" value={draft.customLanguage} maxLength={100} onChange={event => change({ ...draft, customLanguage: event.target.value })} placeholder="For example, XQL" /></label>}</div>
    <label>Query text<textarea aria-label={field.name + ' query text'} value={draft.text} maxLength={100000} rows={12} onChange={event => change({ ...draft, text: event.target.value })} placeholder="Enter a query as literal text" /></label>
    <small>Stored as literal text · never executed</small>
  </div>
}

function PropertyRow({ node, graph, snapshot, field, newlyAdded, pivot, saveQuery }: Pick<Props, 'node' | 'graph' | 'snapshot' | 'pivot'> & { field: PropertyInstance; newlyAdded: boolean; saveQuery: (field: PropertyInstance) => void }) {
  const [editing, setEditing] = useState(newlyAdded)
  const list = useId()
  const [error, setError] = useState('')
  const [menu, setMenu] = useState<{ x: number; y: number }>()
  useEffect(() => { if (!menu) return; const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(undefined) }; const outside = () => setMenu(undefined); window.addEventListener('keydown', escape); window.addEventListener('click', outside); return () => { window.removeEventListener('keydown', escape); window.removeEventListener('click', outside) } }, [menu])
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

  const display = type === 'evidenceRef' ? snapshot.evidenceReferences.find(r => r.id === field.value)?.label ?? ''
    : type === 'datetime' && typeof field.value === 'number' ? new Date(field.value).toISOString() : propertyValueLabel(field.value)
  const query = type === 'query' && field.value && typeof field.value === 'object' ? field.value : null
  const mark = ['text', 'ip', 'hostname', 'url', 'username', 'hash'].includes(type) && !!field.value && field.semanticRole !== 'observation'
    && <IconButton icon={Crosshair} label={field.ioc ? 'Unmark IOC' : 'Mark as IOC'} aria-pressed={!!field.ioc}
        onClick={() => configure({ ioc: field.ioc ? null : { markedAt: Date.now() } })}/>
  if (!editing) return <article className={'property' + (type === 'query' ? ' query-property' : '')}>
    <div className="editor-row"><strong className="grow">{field.name}</strong><small>{field.rawPayload ? 'Raw payload' : type}{field.ioc && ' · IOC'}</small>
      {mark}<IconButton icon={Copy} label="Copy value" disabled={!display} onClick={() => {
        void navigator.clipboard.writeText(type === 'query' && query ? query.text : display).catch(() => setError('Clipboard unavailable. Select the value to copy it.'))
      }}/>{type === 'query' && query && <Button onClick={() => saveQuery(field)}>Save to Library</Button>}<Button onClick={() => setEditing(true)}>Edit</Button></div>
    {type === 'query' && query ? <details open={false}><summary>{query.language === 'Other' ? query.customLanguage || 'Other' : query.language} · Show query</summary><pre>{query.text}</pre></details>
    : type === 'longText' && display ? <details><summary>{display.slice(0, 90)}</summary><pre>{display}</pre></details>
    : <div className="original" onContextMenu={event => { if (!display) return; event.preventDefault(); setMenu({ x: Math.min(event.clientX, window.innerWidth - 170), y: Math.min(event.clientY, window.innerHeight - 90) }) }}>{display || 'Unset'}{menu && <div className="value-menu" style={{ left: menu.x, top: menu.y }} onMouseLeave={() => setMenu(undefined)}><button onClick={() => { pivot(display); setMenu(undefined) }}>Pivot on value</button><button onClick={() => { void navigator.clipboard.writeText(display); setMenu(undefined) }}>Copy value</button></div>}</div>}
    {error && <p role="alert">{error}</p>}
  </article>
  const value = type === 'query' ? <QueryEditor nodeId={node.id} field={field} graph={graph} setError={setError} />
  : type === 'datetime' ? <Timestamp time={typeof field.value === 'number'
    ? { kind: 'exact', utcMs: field.value, ...field.timeSource } : { kind: 'unknown' }}
    dirty={pending => graph.invalid(node.id + ':' + field.id + ':value', pending)} save={time => {
      const updated = { ...field }
      delete updated.timeSource
      if (time.kind !== 'unknown' && time.originalText && time.sourceZone) updated.timeSource = { originalText: time.originalText, sourceZone: time.sourceZone }
      return graph.property(node.id, { ...updated, value: time.kind === 'unknown' ? null : time.utcMs })
    }}/> : <Draft field={node.id + ':' + field.id + ':value'} graph={graph} value={inputValue(type, field.value)}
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
        <input aria-label={field.name} type="text"
          inputMode={type === 'port' ? 'numeric' : type === 'number' ? 'decimal' : undefined}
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
        {props => <input autoFocus onFocus={e => { if (['New property','Observation'].includes(field.name)) e.target.select() }} aria-label="Property name" {...props} />}
      </Draft>
      <select disabled={invalid} aria-label="Data type" value={type} onChange={event => {
        const dataType = event.target.value as DataType
        const semanticRole = dataType === 'evidenceRef' ? 'evidence' : field.semanticRole === 'evidence' ? 'attribute' : field.semanticRole
        configure({ dataType, semanticRole })
      }}>{dataTypes.filter(t => t !== 'evidenceRef' || type === 'evidenceRef').map(item => <option key={item} value={item}>{item === 'datetime' ? 'datetime (UTC)' : item}</option>)}</select>
      <select disabled={invalid} aria-label="Semantic role" value={field.semanticRole}
        onChange={event => configure({ semanticRole: event.target.value as SemanticRole })}>
        {semanticRoles.filter(r => r !== 'evidence' || type === 'evidenceRef').map(role => <option key={role}>{role}</option>)}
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
      {mark}
      <Button disabled={invalid} onClick={() => setEditing(false)}>Done</Button>
    </div>
    {type === 'longText' && <label><input type="checkbox" checked={!!field.rawPayload}
      onChange={e => configure({ rawPayload: e.target.checked })}/>Raw event payload</label>}
    {error && <p role="alert">{error}</p>}
  </div>
}

function EventType({ node, graph }: Pick<Props, 'node' | 'graph'>) {
  const [draft, setDraft] = useState<string>()
  function commit() {
    if (draft !== undefined && graph.update(node.id, { eventType: draft.trim() || null })) {
      graph.invalid(node.id + ':type', false)
      setDraft(undefined)
    }
  }
  return <EventTypeInput value={draft ?? node.eventType ?? ''} load={graph.eventTypes}
    change={text => { setDraft(text); graph.invalid(node.id + ':type', true) }} commit={commit}/>

}

export function NodeEditor({ node, graph, definitions, snapshot, open, edge, pivot }: Props) {
  const [tab, select] = useState<Tab>('Properties')
  const [newId, setNewId] = useState('')
  const [extracting, setExtracting] = useState(false)
  const pending = useStore(graph.feedback, state => state.pending)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [exchange, setExchange] = useState<FormState | { action: 'insert' }>()
  const [mitreOpen, setMitreOpen] = useState(false)
  const [mitreSearch, setMitreSearch] = useState('')
  const [mitreTactic, setMitreTactic] = useState('')
  const [mitreSelected, setMitreSelected] = useState<Set<string>>(new Set())
  const queryLibrary = useStore(workspace.store, state => state.queryLibrary)
  const time = node.eventTime
  const id = node.id
  const relationships = snapshot.relationships.filter(item => item.sourceNodeId === id || item.targetNodeId === id)
  const mappings = (snapshot.mitreMappings ?? snapshot.case.mitreMappings ?? []).filter(item => item.eventId === id)
  const catalogTechniques = (mitreCatalog.techniques as MitrePickerTechnique[])
  const catalogTactics = mitreCatalog.tactics as { id: string; name: string; shortName: string }[]
  const mitreGroups = catalogTactics.filter(tactic => !mitreTactic || tactic.shortName === mitreTactic).map(tactic => ({ tactic, groups: groupMitrePickerTechniques(catalogTechniques.filter(item => item.tactics.includes(tactic.shortName)), mitreSearch) })).filter(group => group.groups.length)
  const visibleMappingKeys = mitreGroups.flatMap(group => group.groups.flatMap(({ parent, children }) => [parent, ...children].map(technique => `${technique.id}|${group.tactic.id}`))).filter(key => !mappings.some(item => `${item.techniqueId}|${item.tacticId}` === key))
  function renderMitreTechnique(technique: MitrePickerTechnique, tacticId: string) {
    const key = `${technique.id}|${tacticId}`
    const existing = mappings.some(item => item.techniqueId === technique.id && item.tacticId === tacticId)
    return <label key={key}><input type="checkbox" disabled={existing} checked={existing || mitreSelected.has(key)} onChange={() => setMitreSelected(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next })} /><span><strong>{technique.id} · {technique.name}</strong><small>{technique.subtechnique ? 'Sub-technique' : 'Technique'}{existing ? ' · Already mapped' : ''}</small></span></label>
  }
  function saveMitre() {
    try {
      for (const key of mitreSelected) {
        const [techniqueId, tacticId] = key.split('|')
        const technique = catalogTechniques.find(item => item.id === techniqueId)
        const tactic = catalogTactics.find(item => item.id === tacticId)
        if (!technique || !tactic || !graph.mitreMapping({ eventId: id, tacticId, tacticName: tactic.name, techniqueId, techniqueName: technique.name, subtechnique: technique.subtechnique })) throw new Error('The selected mapping could not be queued. Check workspace status and try again.')
      }
      setNotice(''); setMitreSelected(new Set()); setMitreOpen(false)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'The selected mappings could not be saved.') }
  }
  function add(item: PropertyInstance) {
    if (graph.property(id, item)) { setNewId(item.id); select(section(item.semanticRole)); return true }
    return false
  }
  function saveQuery(field: PropertyInstance) {
    if (field.dataType !== 'query' || !field.value || typeof field.value !== 'object') return
    const item = newQueryLibraryRecord()
    item.name = field.name
    item.query = structuredClone(field.value as QueryValue)
    setNotice('')
    setExchange({ item, action: 'create' })
  }
  function insertQuery(item: QueryLibraryRecord) {
    const property = blank('attribute', 'query', item.name || 'Query')
    property.value = structuredClone(item.query)
    if (add(property)) {
      setNotice(`Inserted “${item.name}” as an editable event snapshot.`)
      setExchange(undefined)
    } else {
      setError('Could not insert this Query property. Resolve pending event changes and try again.')
    }
  }
  return <div tabIndex={-1} onPaste={e => {
    if (e.clipboardData.types.includes('text/plain') && e.clipboardData.getData('text/plain')) return
    const files = Array.from(e.clipboardData.files).filter(file => file.type.startsWith('image/'))
    if (!files.length) return
    e.preventDefault()
    select('Attachments')
    setError('')
    try { for (const file of files) if (!graph.attach(id, file)) throw new Error('Finish the pending operation and try again.') }
    catch (err) { setError((err as Error).message) }
  }}>
    <div className="editor-row">
      <EventType node={node} graph={graph}/>
      <Button aria-pressed={node.significant} onClick={() => graph.update(id, { significant: !node.significant })}>
        <Bookmark />{node.significant ? 'Significant' : 'Mark significant'}
      </Button>
    </div>
    <Draft field={id + ':title'} graph={graph} value={node.title} accept={title => graph.update(id, { title }, 'title')}>
      {props => <textarea autoFocus onFocus={e => { if (node.title === 'Untitled event') e.target.select() }} className="event-title" rows={2} aria-label="Event title" {...props} />}
    </Draft>
    <div className="occurrence-row">
      <label className="occurrence-field">Occurrence count<input type="number" min="1" step="1" value={node.occurrenceCount ?? ''} placeholder="Unknown" onChange={e => {
        const value = e.target.value === '' ? null : Number(e.target.value)
        if (value === null || (Number.isSafeInteger(value) && value > 0)) graph.update(id, { occurrenceCount: value })
      }} /></label>
      <div className="occurrence-field"><span>{node.occurrenceCount === 1 ? 'Event time' : 'First occurrence'}</span><Timestamp time={time} save={eventTime => graph.update(id, { eventTime })}
        dirty={pending => graph.invalid(id + ':time', pending)}/></div>
      {node.occurrenceCount !== 1 && <div className="occurrence-field"><span>Last occurrence</span><Timestamp time={node.lastOccurrenceTime ?? { kind: 'unknown' }} save={lastOccurrenceTime => graph.update(id, { lastOccurrenceTime })}
        dirty={pending => graph.invalid(id + ':last-time', pending)}/>{occurrenceDurationLabel(node) && <small>Duration: {occurrenceDurationLabel(node)}</small>}</div>}
    </div>
    <div className="tabs">{tabs.map(name =>
      <button key={name} aria-pressed={tab === name} onClick={() => select(name)}>
        {name} <small>{name === 'Relationships' ? relationships.length : name === 'Attachments' ? snapshot.attachments.filter(f => f.nodeId === id).length : node.properties.filter(item => section(item.semanticRole) === name).length}</small>
      </button>)}</div>
    {tab === 'Properties' && <div className="editor-row property-add-row">
      <LibraryFieldPicker definitions={definitions} choose={definition => add({ ...blank(definition.semanticRole, definition.dataType, definition.name), definitionId: definition.id })} />
      <Button primary onClick={() => add(blank('attribute', 'text', 'New property'))}><Plus />Add property</Button>
      <Button onClick={() => add(blank('attribute', 'query', 'New Query'))}><Plus />Add Query property</Button>
      <Button onClick={() => { setNotice(''); setExchange({ action: 'insert' }) }}>Insert from Library</Button>
      <Button onClick={() => setExtracting(true)}>Extract fields</Button>
    </div>}
    {tab === 'Properties' && <section className="mitre-editor">
      <button className="mitre-heading" aria-expanded={mitreOpen} onClick={() => setMitreOpen(value => !value)}>MITRE ATT&amp;CK <small>{mappings.length} mappings</small></button>
      {mappings.map(mapping => <div className="editor-row" key={mapping.id}><span className="grow"><strong>{mapping.techniqueId} · {mapping.techniqueName}</strong><small>{mapping.tacticName}</small></span><IconButton label="Remove MITRE mapping" icon={Trash2} onClick={() => graph.removeMitreMapping(mapping.id, mapping)} /></div>)}
      {mitreOpen && <div className="mitre-picker">
        <SearchField label="Search MITRE techniques" value={mitreSearch} change={setMitreSearch} />
        <label className="mitre-tactic-select">Filter by tactic<select aria-label="MITRE tactic" value={mitreTactic} onChange={event => setMitreTactic(event.target.value)}><option value="">All tactics</option>{catalogTactics.map(tactic => <option key={tactic.shortName} value={tactic.shortName}>{tactic.name}</option>)}</select></label>
        <div className="mitre-picker-actions"><button onClick={() => setMitreSelected(current => new Set([...current, ...visibleMappingKeys]))}>Select all visible</button><button onClick={() => setMitreSelected(new Set())}>Clear</button><span>{mitreSelected.size} selected · {visibleMappingKeys.length} available</span></div>
        <div className="mitre-picker-list">{mitreGroups.map(({ tactic, groups }) => <section className="mitre-picker-group" key={tactic.id}><h4>{tactic.name}</h4>{groups.map(({ parent, children }) => <div className="mitre-picker-parent" key={parent.id}>{renderMitreTechnique(parent, tactic.id)}{children.length > 0 && <div className="mitre-picker-children">{children.map(technique => renderMitreTechnique(technique, tactic.id))}</div>}</div>)}</section>)}{!mitreGroups.length && <p className="presentation-empty">No techniques match this search.</p>}</div>
        <footer><Button onClick={() => { setMitreSelected(new Set()); setMitreOpen(false) }}>Cancel</Button><Button primary disabled={!mitreSelected.size} onClick={saveMitre}>Done ({mitreSelected.size})</Button></footer>
      </div>}
    </section>}
    <div hidden={tab !== 'Properties'}>{extracting && <Extract {...{ node, graph, definitions }} close={() => setExtracting(false)}/>}</div>
    {tab === 'Observations' && <Button primary onClick={() => add(blank('observation', 'longText', 'Observation'))}>
      <Plus />Add observation</Button>}
    {tab === 'Attachments' && <Attachments graph={graph} files={snapshot.attachments} nodeId={id} pending={pending}/>}
    {error && <p role="alert">{error}</p>}
    {node.properties.map(field => <div key={field.id} hidden={section(field.semanticRole) !== tab}>
      <PropertyRow newlyAdded={field.id === newId} {...{ graph, node, snapshot, field, pivot, saveQuery }} />
    </div>)}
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
    {notice && <p role="status">{notice}</p>}
    {exchange?.action === 'create' && <QueryLibraryDialog initial={exchange} dialogTitle="Save to Query Library" close={() => { setExchange(undefined); workspace.dismissError() }} onSaved={() => setNotice('Saved an independent Query snapshot to the global library.')} />}
    {exchange?.action === 'insert' && <QueryLibraryPicker records={queryLibrary} close={() => setExchange(undefined)} insert={insertQuery} />}
  </div>
}
