import { memo, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import {
  Background, Controls, Handle, MarkerType, MiniMap, Position, ReactFlow, ReactFlowProvider, SelectionMode, useReactFlow,
  type Node, type NodeProps, type OnNodesChange, type OnEdgesChange, type XYPosition,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useStore } from 'zustand'
import {
  Bookmark, CheckSquare, Clock3, Crosshair, Ellipsis, FileText, Network, Paperclip, Plus, Redo2, Save, Undo2,
} from 'lucide-react'
import type { Graph } from '../../application/graph'
import type { CaseSnapshot } from '../../application/ports'
import { workspace } from '../../app/bootstrap'
import type { InvestigationNode, MissingTelemetryMarker, NodeTemplate, PropertyDefinition } from '../../domain/model'
import { SaveTemplate } from '../Library'
import { FloatingWindow } from '../../components/FloatingWindow'
import { Button, Dialog, IconButton, Message } from '../../components/ui'
import { parseTimestamp } from '../../domain/time'
import { occurrenceRangeLabel } from './fields'
import { SearchPanel } from './SearchPanel'
import { NodeEditor } from './NodeEditor'
import { PresentationWindow } from './PresentationWindow'
import { ChecklistPanel } from './ChecklistPanel'
import { shouldOpenNodeEditor } from './selection'
import './Canvas.css'

interface Props {
  focusId?: string
  graph: Graph
  snapshot: CaseSnapshot
  templates: NodeTemplate[]
  definitions: PropertyDefinition[]
}

type Menu = { x: number; y: number; id?: string; marker?: boolean; point?: XYPosition }
type Card = Node<{
  attachments?: number
  event?: InvestigationNode
  menu: (menu: Menu) => void
  child: (id: string) => void
  marker?: MissingTelemetryMarker
}, 'event' | 'marker'>

const EventCard = memo(function EventCard({ data, selected }: NodeProps<Card>) {
  const { event, menu, child } = data
  if (!event) return null
  const indicators = event.properties.filter(field => field.ioc).length
  return <article className="event-card">
    <Handle type="target" position={Position.Top} />
    <div className="event-meta">
      <Network /><span className="truncate">{event.eventType || 'Investigation event'}</span>
      {event.significant && <Bookmark aria-label="Significant" fill="currentColor" />}
      <button type="button" className="nodrag nopan" aria-label="Event actions" onDoubleClick={e => e.stopPropagation()}
        onClick={e => {
          e.stopPropagation()
          const rect = e.currentTarget.getBoundingClientRect()
          menu({ id: event.id, x: rect.left, y: rect.bottom })
        }}><Ellipsis /></button>
    </div>
    <strong>{event.title}</strong>
    <div className="event-meta"><Clock3 />{event.occurrenceCount !== 1 && <span aria-label="Occurrence count">×{event.occurrenceCount ?? '?'}</span>}{occurrenceRangeLabel(event)}</div>
    <div className="event-meta">
      <FileText />{event.properties.length} fields <Paperclip aria-label="Attachments" />{data.attachments} <Crosshair />{indicators}
    </div>
    <Handle type="source" position={Position.Bottom} />
    {selected && <button className="quick-child nodrag nopan" aria-label="Create connected node"
      title="Create connected node" onDoubleClick={e => e.stopPropagation()}
      onClick={e => { e.stopPropagation(); child(event.id) }}><Plus /></button>}
  </article>
})

const MarkerCard = memo(function MarkerCard({ data }: NodeProps<Card>) {
  const { marker, menu } = data
  if (!marker) return null
  return <article className="telemetry-card" onContextMenu={event => { event.preventDefault(); menu({ x: event.clientX, y: event.clientY, id: marker.id, marker: true }) }}>
    <Handle type="target" position={Position.Top} />
    <div className="event-meta"><Crosshair /><span>Missing telemetry</span><button type="button" aria-label="Marker actions" onClick={event => { event.stopPropagation(); const rect = event.currentTarget.getBoundingClientRect(); menu({ id: marker.id, marker: true, x: rect.left, y: rect.bottom }) }}><Ellipsis /></button></div>
    <strong>{marker.title}</strong>
    <p>{marker.reason}</p>
    <Handle type="source" position={Position.Bottom} />
  </article>
})

const nodeTypes = { event: EventCard, marker: MarkerCard }
function timeInput(time: MissingTelemetryMarker['affectedPeriod'] | undefined) {
  return time && time.kind !== 'unknown' ? new Date(time.utcMs).toISOString().slice(0, 16) : ''
}
type Transient = Pick<Card, 'selected' | 'measured' | 'dragging'> & { position?: XYPosition }
type Editor = { id: string; minimized: boolean; layer: number }
type ChecklistWindow = { open: boolean; minimized: boolean; layer: number }
type Prompt = { kind: 'rename' | 'remove' | 'edge'; id: string }

function Board({ graph, snapshot, templates, definitions, focusId }: Props) {
  const flow = useReactFlow<Card>()
  const [initialViewport] = useState(snapshot.case.viewport)
  const focused = useRef(false)
  const host = useRef<HTMLDivElement>(null)
  const [transient, setTransient] = useState<Record<string, Transient>>(focusId ? { [focusId]: { selected: true } } : {})
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [menu, setMenu] = useState<Menu>()
  const [editors, setEditors] = useState<Editor[]>(focusId ? [{ id: focusId, minimized: false, layer: 0 }] : [])
  const [checklistWindow, setChecklistWindow] = useState<ChecklistWindow>({ open: false, minimized: false, layer: 0 })
  const layerCounter = useRef(focusId ? 0 : -1)
  const [source, setSource] = useState<InvestigationNode>()
  const [prompt, setPrompt] = useState<Prompt>()
  const [notice, setNotice] = useState('')
  const [markerEditor, setMarkerEditor] = useState<{ marker?: MissingTelemetryMarker; point?: XYPosition }>()
  const [markerError, setMarkerError] = useState('')
  const [markerPeriodKind, setMarkerPeriodKind] = useState<'unknown' | 'exact' | 'approximate'>('unknown')
  const [search, setSearch] = useState<{ value?: string }>()
  const feedback = useStore(graph.feedback)
  const locked = !!feedback.error || feedback.replaying
  const historyBlocked = feedback.pending || !!feedback.invalid.length
  const byId = useMemo(() => new Map(snapshot.nodes.map(item => [item.id, item])), [snapshot.nodes])
  const markerById = useMemo(() => new Map((snapshot.missingTelemetryMarkers ?? []).map(item => [item.id, item])), [snapshot.missingTelemetryMarkers])
  if (editors.some(item => !byId.has(item.id))) {
    const remaining = editors.filter(item => byId.has(item.id)).sort((a, b) => a.layer - b.layer)
    setEditors(remaining.map((item, layer) => ({ ...item, layer })))
  }
  const target = byId.get(menu?.id ?? '')
  const markerTarget = markerById.get(menu?.id ?? '')
  const edge = snapshot.relationships.find(item => item.id === prompt?.id)
  const event = byId.get(prompt?.id ?? '')

  useEffect(() => {
    function key(event: KeyboardEvent) { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f' && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) { event.preventDefault(); setSearch({}) } }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [])

  function open(id: string) {
    const layer = ++layerCounter.current
    setEditors(items => {
      const current = items.find(item => item.id === id)
      if (!current) return [...items, { id, minimized: false, layer }]
      return items.map(item => item.id === id ? { ...item, minimized: false, layer } : item)
    })
  }

  function focusChecklist() {
    const layer = ++layerCounter.current
    setChecklistWindow(current => ({ ...current, open: true, minimized: false, layer }))
  }

  function toggleChecklist() {
    if (!checklistWindow.open || checklistWindow.minimized) {
      focusChecklist()
      return
    }
    setChecklistWindow(current => ({ ...current, open: false }))
  }

  function close(id: string) {
    if (feedback.invalid.some(key => key.startsWith(id + ':'))) {
      setNotice('Finish or cancel pending edits before closing this editor.')
      return
    }
    graph.flush()
    setEditors(items => {
      const removed = items.find(item => item.id === id)
      if (!removed) return items
      return items.filter(item => item.id !== id).map(item =>
        item.layer > removed.layer ? { ...item, layer: item.layer - 1 } : item)
    })
  }

  const add = useCallback((parent?: string, point?: XYPosition, template?: NodeTemplate) => {
    const bounds = host.current!.getBoundingClientRect()
    const center = flow.screenToFlowPosition({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 })
    const created = graph.add(point ?? { x: center.x - 154, y: center.y - 80 }, parent, template)
    if (!created) return
    open(created.id)
    setTransient({ [created.id]: { selected: true } })
    setMenu(undefined)
    const { x, y } = created.position
    const screen = flow.flowToScreenPosition({ x: x + 308, y: y + 180 })
    if (screen.x > bounds.right || screen.y > bounds.bottom) {
      void flow.setCenter(x + 154, y + 90, { zoom: flow.getZoom() })
    }
  }, [flow, graph])

  const attachmentCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const file of snapshot.attachments) {
      if (file.nodeId) counts.set(file.nodeId, (counts.get(file.nodeId) ?? 0) + 1)
    }
    return counts
  }, [snapshot.attachments])
  const cards = useMemo<Card[]>(() => snapshot.nodes.map(item => ({
    id: item.id, type: 'event', position: item.position,
    data: { attachments: attachmentCounts.get(item.id) ?? 0, event: item, menu: setMenu, child: add },
    ariaLabel: item.title,
  }) as Card).concat((snapshot.missingTelemetryMarkers ?? []).map(marker => ({
    id: marker.id, type: 'marker' as const, position: marker.position,
    data: { marker, menu: setMenu, child: add }, ariaLabel: 'Missing telemetry: ' + marker.title,
  }) as Card)), [snapshot.nodes, snapshot.missingTelemetryMarkers, attachmentCounts, add])
  const nodes = useMemo(() => cards.map(card => ({ ...card, ...transient[card.id] })), [cards, transient])

  const markerIds = useMemo(() => new Set((snapshot.missingTelemetryMarkers ?? []).map(item => item.id)), [snapshot.missingTelemetryMarkers])
  const edges = useMemo(() => snapshot.relationships.map(item => {
    const markerEdge = markerIds.has(item.sourceNodeId) || markerIds.has(item.targetNodeId)
    return {
      id: item.id, source: item.sourceNodeId, target: item.targetNodeId, label: item.label || undefined,
      selected: !!selected[item.id], markerEnd: { type: MarkerType.ArrowClosed },
      style: { stroke: selected[item.id] ? '#111' : '#888', strokeWidth: selected[item.id] ? 2.5 : 1.6, ...(markerEdge ? { strokeDasharray: '6 4' } : {}) },
    }
  }), [snapshot.relationships, selected, markerIds])

  const onNodesChange = useCallback<OnNodesChange<Card>>(changes => {
    const events = changes.toArray()
    if (!events.length) return
    setTransient(previous => {
      const next = { ...previous }
      for (const change of events) {
        const item = { ...next[change.id] }
        if (change.type === 'select') item.selected = change.selected
        if (change.type === 'dimensions') item.measured = change.dimensions
        if (change.type === 'position') {
          item.dragging = change.dragging
          if (change.dragging && change.position) item.position = change.position
          else delete item.position
        }
        next[change.id] = item
      }
      return next
    })
    const final = changes.getByType('position').flatMap(change => change.position && !change.dragging ? [{ id: change.id, position: change.position }] : [])
    if (final.length) {
      graph.move(final.filter(item => byId.has(item.id)))
      for (const item of final.filter(item => markerById.has(item.id))) graph.missingTelemetryMarker({ ...markerById.get(item.id)!, position: item.position }, markerById.get(item.id))
    }
  }, [graph, byId, markerById])

  const onEdgesChange = useCallback<OnEdgesChange>(changes => {
    const selection = changes.getByType('select')
    setSelected(previous => {
      const next = { ...previous }
      for (const change of selection) next[change.id] = change.selected
      return next
    })
  }, [])

  function copy(id: string, kind: 'duplicate' | 'copyStructure') {
    const created = graph.copy(id, kind)
    if (created) {
      setTransient({ [created.id]: { selected: true } })
      void flow.setCenter(created.position.x + 154, created.position.y + 80, { zoom: flow.getZoom() })
    }
  }

  function context(e: MouseEvent | ReactMouseEvent, id?: string) {
    e.preventDefault()
    const screen = { x: e.clientX, y: e.clientY }
    setMenu({ ...screen, id, point: flow.screenToFlowPosition(screen) })
  }

  function ask(kind: Prompt['kind'], id: string) {
    setPrompt({ kind, id })
    setMenu(undefined)
  }

  function updatePresentation(kind: 'timeline' | 'details', id: string, include: boolean) {
    if (kind === 'timeline') {
      graph.presentation({ ...snapshot.presentation, timelineNodeIds: include
        ? [...snapshot.presentation.timelineNodeIds, id]
        : snapshot.presentation.timelineNodeIds.filter(item => item !== id), updatedAt: Date.now() })
      return
    }
    const node = byId.get(id)
    if (!node) return
    graph.presentation({ ...snapshot.presentation, eventDetails: include
      ? [...snapshot.presentation.eventDetails, { nodeId: id,
        propertyIds: node.properties.filter(item => item.semanticRole !== 'observation').map(item => item.id),
        observationIds: node.properties.filter(item => item.semanticRole === 'observation').map(item => item.id) }]
      : snapshot.presentation.eventDetails.filter(item => item.nodeId !== id), updatedAt: Date.now() })
  }

  return <div className="board" ref={host} tabIndex={-1} onKeyDown={e => {
    if (e.key === 'Escape' && menu) {
      setMenu(undefined)
      return
    }
    if (source || prompt || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return
    if (e.key === 'Escape') {
      setMenu(undefined)
      setNotice('')
      setSelected({})
      setTransient(previous => Object.fromEntries(Object.entries(previous).map(([id, item]) => [id, { measured: item.measured }])))
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      graph.history(e.shiftKey ? 'redo' : 'undo')
    }
  }}>
    <ReactFlow<Card> onInit={instance => {
      const node = focusId && byId.get(focusId)
      if (!node || focused.current) return
      focused.current = true
      const width = host.current!.clientWidth
      const inset = Math.min(335, Math.max(0, (width - 350) / 2))
      void instance.setCenter(node.position.x + 154 + inset, node.position.y + 80, { zoom: 1 })
    }} nodes={nodes} edges={edges} nodeTypes={nodeTypes}
      onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
      defaultViewport={initialViewport} minZoom={0.15} maxZoom={2.5}
      onMoveEnd={(_, viewport) => graph.viewport(viewport)}
      selectionKeyCode="Shift" selectionMode={SelectionMode.Partial} multiSelectionKeyCode={['Control', 'Meta']}
      onNodeClick={(event, node) => { if (shouldOpenNodeEditor(event)) open(node.id) }}
      onNodeDoubleClick={(event, node) => { if (shouldOpenNodeEditor(event)) open(node.id) }}
      onPaneClick={event => { if (!event.shiftKey) for (const item of [...editors]) close(item.id) }}
      onPaneContextMenu={e => context(e)} onNodeContextMenu={(e, node) => context(e, node.id)}
      onEdgeDoubleClick={(_, item) => ask('edge', item.id)}
      onEdgeContextMenu={(e, item) => { e.preventDefault(); ask('edge', item.id) }}
      onConnect={({ source, target }) => {
        try { graph.connect(source, target) }
        catch (error) { setNotice((error as Error).message) }
      }}
      nodesDraggable={!locked} nodesConnectable={!locked} zoomOnDoubleClick={false}
      deleteKeyCode={null} edgesReconnectable={false}>
      <Background color="#cecece" gap={22} size={1} bgColor="#f5f5f5" />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable nodeColor="#ccc" nodeStrokeColor="#888" />
    </ReactFlow>
    <div className="graph-tools">
      <Button onClick={() => setSearch({})}>Search</Button>
      <Button aria-pressed={checklistWindow.open && !checklistWindow.minimized} onClick={toggleChecklist}><CheckSquare />Checklist {snapshot.checklist.filter(task => task.completed).length}/{snapshot.checklist.length}</Button>
      <Button primary disabled={locked} onClick={() => add()}><Plus />Add node</Button>
      {!!templates.length && <select aria-label="Create from template" value="" disabled={locked}
        onChange={e => add(undefined, undefined, templates.find(item => item.id === e.target.value))}>
        <option disabled value="">Templates</option>
        {templates.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select>}
      <div className="tool-group">
        <IconButton label="Undo" icon={Undo2} disabled={!feedback.undo || historyBlocked} onClick={() => graph.history('undo')} />
        <IconButton label="Redo" icon={Redo2} disabled={!feedback.redo || historyBlocked} onClick={() => graph.history('redo')} />
        <IconButton label="Save now" icon={Save} disabled={!feedback.pending || locked} onClick={graph.flush} />
      </div>
      {edges.filter(item => item.selected).map(item =>
        <Button key={item.id} onClick={() => ask('edge', item.id)}>Edit relationship</Button>)}
    </div>
    {search && <SearchPanel nodes={snapshot.nodes} caseId={snapshot.case.id} pivot={search.value} close={() => setSearch(undefined)} focus={id => { open(id); setTransient(current => ({ ...current, [id]: { selected: true } })) }} />}
    {checklistWindow.open && <FloatingWindow title="Checklist" layer={checklistWindow.layer} minimized={checklistWindow.minimized}
      className="checklist-window" bodyClassName="checklist-window-body" initialBounds={{ x: 18, y: 18, width: 430, height: 620 }}
      focus={focusChecklist} minimize={() => setChecklistWindow(current => ({ ...current, minimized: true }))}
      close={() => setChecklistWindow(current => ({ ...current, open: false }))} closeLabel="Close checklist">
      <ChecklistPanel tasks={snapshot.checklist} graph={graph} disabled={locked} close={() => setChecklistWindow(current => ({ ...current, open: false }))} />
    </FloatingWindow>}
    {!nodes.length && <div className="onboard"><Message icon={Network} title="Start your investigation">
      <p>Create your first node to begin connecting events.</p>
      <Button primary disabled={locked} onClick={() => add()}><Plus />Create first node</Button>
    </Message></div>}
    <PresentationWindow graph={graph} snapshot={snapshot} locked={locked || historyBlocked} focus={open} />
    {editors.map(({ id, minimized, layer }) => {
      const node = byId.get(id)
      if (!node) return null
      return <FloatingWindow title={node.title} key={id} minimized={minimized} layer={layer}
        focus={() => open(id)} close={() => close(id)}
        minimize={() => setEditors(items => items.map(item => item.id === id ? { ...item, minimized: true } : item))}>
        <fieldset disabled={locked}>
        <NodeEditor {...{ graph, node, definitions, snapshot, open }} pivot={value => setSearch({ value })} edge={key => ask('edge', key)} />
        </fieldset>
      </FloatingWindow>
    })}
    <div className="dock" hidden={!checklistWindow.open && !editors.some(item => item.minimized && byId.has(item.id))}>
      {checklistWindow.open && checklistWindow.minimized && <Button onClick={focusChecklist}><CheckSquare /><span className="truncate">Checklist</span></Button>}
      {editors.filter(item => item.minimized && byId.has(item.id)).map(({ id }) =>
        <Button key={id} onClick={() => open(id)}><span className="truncate">{byId.get(id)?.title}</span></Button>)}
    </div>
    {source && <SaveTemplate source={source} close={() => setSource(undefined)} />}
    {menu && <div className="menu-layer" onPointerDown={e => {
      if (e.target === e.currentTarget) setMenu(undefined)
    }} onBlur={e => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setMenu(undefined)
    }} onContextMenu={e => e.preventDefault()}>
      <div className="actions" style={{ left: Math.max(4, Math.min(menu.x, innerWidth - 235)),
        top: Math.max(4, Math.min(menu.y, innerHeight - 425)) }} onClick={e => { if ((e.target as Element).closest('button')) setMenu(undefined) }}>
        {markerTarget ? <>
          <button autoFocus onClick={() => { setMarkerPeriodKind(markerTarget.affectedPeriod.kind); setMarkerError(''); setMarkerEditor({ marker: markerTarget }) }}>Edit missing telemetry</button>
          <button onClick={() => { graph.removeMissingTelemetryMarker(markerTarget.id, markerTarget); setMenu(undefined) }}>Delete missing telemetry</button>
        </> : target ? <>
          <button autoFocus onClick={() => open(target.id)}>Open node details</button>
          <button onClick={() => ask('rename', target.id)}>Rename event</button>
          <button onClick={() => add(target.id)}>Create connected node</button>
          {templates.length > 0 && <select aria-label="Connected child from template" value="" onChange={e =>
            add(target.id, undefined, templates.find(item => item.id === e.target.value))}>
            <option disabled value="">Child from template…</option>
            {templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>}
          <button disabled={locked || historyBlocked} onClick={() => setSource(target)}>Save structure as template</button>
          <button onClick={() => copy(target.id, 'copyStructure')}>Copy structure</button>
          <button onClick={() => copy(target.id, 'duplicate')}>Duplicate with values</button>
          <button onClick={() => graph.update(target.id, { significant: !target.significant })}>
            {target.significant ? 'Unmark significant' : 'Mark significant'}</button>
          <button disabled={locked || historyBlocked} onClick={() => updatePresentation('timeline', target.id, !snapshot.presentation.timelineNodeIds.includes(target.id))}>
            {snapshot.presentation.timelineNodeIds.includes(target.id) ? 'Remove from presentation timeline' : 'Include in presentation timeline'}</button>
          <button disabled={locked || historyBlocked} onClick={() => updatePresentation('details', target.id, !snapshot.presentation.eventDetails.some(item => item.nodeId === target.id))}>
            {snapshot.presentation.eventDetails.some(item => item.nodeId === target.id) ? 'Remove event details' : 'Include event details'}</button>
          <button onClick={() => ask('remove', target.id)}>Delete node</button>
        </> : <><button autoFocus onClick={() => add(undefined, menu.point)}><Plus />Add node here</button><button onClick={() => { setMarkerPeriodKind('unknown'); setMarkerError(''); setMarkerEditor({ point: menu.point }) }}>Add missing telemetry</button></>}
      </div>
    </div>}
    {markerEditor && <Dialog title={markerEditor.marker ? 'Edit missing telemetry' : 'Add missing telemetry'} busy={false} cancel={() => setMarkerEditor(undefined)}>
      <form onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const title = String(data.get('title') ?? '').trim()
        const reason = String(data.get('reason') ?? '').trim()
        const kind = String(data.get('periodKind') ?? 'unknown')
        let affectedPeriod: MissingTelemetryMarker['affectedPeriod'] = { kind: 'unknown' }
        try {
          if (!title || !reason) throw new Error('Provide a title and reason for the evidence gap.')
          if (kind === 'exact') affectedPeriod = parseTimestamp(String(data.get('periodStart') ?? ''), 'UTC')
          if (kind === 'approximate') {
            const start = parseTimestamp(String(data.get('periodStart') ?? ''), 'UTC')
            const end = parseTimestamp(String(data.get('periodEnd') ?? ''), 'UTC')
            if (end.utcMs < start.utcMs) throw new Error('The period end must be after its start.')
            affectedPeriod = { kind: 'approximate', utcMs: start.utcMs + (end.utcMs - start.utcMs) / 2, earliestUtcMs: start.utcMs, latestUtcMs: end.utcMs }
          }
          const marker = markerEditor.marker
          const saved = graph.missingTelemetryMarker({ title, expectedSource: String(data.get('source') ?? '').trim(), reason, affectedPeriod, position: marker?.position ?? markerEditor.point ?? { x: 0, y: 0 } }, marker)
          if (!saved) throw new Error('The marker could not be queued. Check the workspace status and try again.')
          setMarkerError('')
          setMarkerEditor(undefined)
        } catch (error) { setMarkerError(error instanceof Error ? error.message : 'The marker could not be saved.') }
      }}>
        <label>Title<input data-focus name="title" defaultValue={markerEditor.marker?.title ?? ''} required /></label>
        <label>Expected log source<input name="source" defaultValue={markerEditor.marker?.expectedSource ?? ''} /></label>
        <label>Reason / Description<textarea name="reason" defaultValue={markerEditor.marker?.reason ?? ''} required /></label>
        <label>Affected period<select name="periodKind" value={markerPeriodKind} onChange={event => setMarkerPeriodKind(event.target.value as typeof markerPeriodKind)}><option value="unknown">Unknown</option><option value="exact">Exact time</option><option value="approximate">Approximate range</option></select></label>
        {markerPeriodKind === 'exact' && <label>Timestamp (UTC)<input type="datetime-local" name="periodStart" defaultValue={timeInput(markerEditor.marker?.affectedPeriod)} required /></label>}
        {markerPeriodKind === 'approximate' && <>
          <label>Start (UTC)<input type="datetime-local" name="periodStart" defaultValue={markerEditor.marker?.affectedPeriod.kind === 'approximate' ? timeInput({ kind: 'exact', utcMs: markerEditor.marker.affectedPeriod.earliestUtcMs ?? markerEditor.marker.affectedPeriod.utcMs }) : ''} required /></label>
          <label>End (UTC)<input type="datetime-local" name="periodEnd" defaultValue={markerEditor.marker?.affectedPeriod.kind === 'approximate' ? timeInput({ kind: 'exact', utcMs: markerEditor.marker.affectedPeriod.latestUtcMs ?? markerEditor.marker.affectedPeriod.utcMs }) : ''} required /></label>
        </>}
        {markerError && <p role="alert">{markerError}</p>}
        <footer><Button onClick={() => { setMarkerError(''); setMarkerEditor(undefined) }}>Cancel</Button><Button primary type="submit">Save marker</Button></footer>
      </form>
    </Dialog>}
    {prompt && (event || edge) && <Dialog title={edge ? 'Relationship' : prompt.kind === 'remove' ? 'Delete node?' : 'Rename event'}
      busy={false} cancel={() => setPrompt(undefined)}>
      <form onSubmit={e => {
        e.preventDefault()
        const value = String(new FormData(e.currentTarget).get('value') ?? '')
        if (edge) graph.changeEdge(edge.id, value)
        else if (prompt.kind === 'remove') {
          if (feedback.invalid.some(key => key.startsWith(prompt.id + ':'))) {
            setNotice('Correct or revert invalid fields before deleting the event.')
          } else {
            graph.remove(prompt.id)
            close(prompt.id)
          }
        } else if (value.trim()) graph.update(prompt.id, { title: value })
        else return
        setPrompt(undefined)
      }}>
        {edge && <p>{byId.get(edge.sourceNodeId)?.title} → {byId.get(edge.targetNodeId)?.title}</p>}
        {prompt.kind === 'remove' ? <p>Remove “{event?.title}” and all its connections?</p> :
          <label>{edge ? 'Relationship label' : 'Event title'}
            <textarea onFocus={e => { if (event?.title === 'Untitled event') e.target.select() }} data-focus name="value" defaultValue={edge ? edge.label ?? '' : event?.title} required={!edge} />
          </label>}
        <footer>
          {edge && <Button onClick={() => {
            if (window.confirm('Disconnect these events?')) {
              graph.changeEdge(edge.id)
              setPrompt(undefined)
            }
          }}>Disconnect</Button>}
          <Button onClick={() => setPrompt(undefined)}>Cancel</Button>
          <Button primary disabled={locked} type="submit">{prompt.kind === 'remove' ? 'Delete node' : 'Save'}</Button>
        </footer>
      </form>
    </Dialog>}
    {(feedback.error || notice || feedback.invalid.length > 0) && <div className="graph-alert" role="alert">
      {feedback.error || notice || 'Finish or cancel pending edits before leaving this case.'}
      {feedback.error && !feedback.conflict && <Button onClick={graph.retry}>Retry</Button>}
      {feedback.conflict && <Button onClick={() => {
        if (window.confirm('Reload this case from local storage? Unsaved changes in this case will be discarded.')) {
          void workspace.reloadActive()
        }
      }}>Reload case</Button>}
      {!feedback.error && notice && <Button onClick={() => setNotice('')}>Dismiss</Button>}
    </div>}
  </div>
}

export default function Canvas(props: Props) {
  return <ReactFlowProvider><Board {...props} /></ReactFlowProvider>
}
