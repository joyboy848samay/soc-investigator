import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Clock3, Eye, EyeOff, FileText, PanelRightClose, PanelRightOpen, Pin, PinOff } from 'lucide-react'
import type { Graph } from '../../application/graph'
import type { CaseSnapshot } from '../../application/ports'
import { timelineEntries, timelineSummary } from '../../domain/timeline'
import { propertyValueLabel, type InvestigationNode, type PresentationSelection, type PropertyInstance } from '../../domain/model'
import { eventTimeLabel, occurrenceDurationLabel, occurrenceRangeLabel } from './fields'
import './PresentationWindow.css'

interface Props { graph: Graph; snapshot: CaseSnapshot; locked: boolean; focus: (id: string) => void }
function zone() { try { return localStorage.getItem('soc-input-timezone') || 'UTC' } catch { return 'UTC' } }
function formatTime(value: number, timeZone: string) { return new Intl.DateTimeFormat(undefined, { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(value) }
function detailFor(presentation: PresentationSelection, nodeId: string) { return presentation.eventDetails.find(item => item.nodeId === nodeId) }
function valueLabel(property: PropertyInstance) { return property.value === null ? 'Not set' : propertyValueLabel(property.value) }

export function PresentationWindow({ graph, snapshot, locked, focus }: Props) {
  const [collapsed, setCollapsed] = useState(true)
  const [tab, setTab] = useState<'presentation' | 'mitre'>('presentation')
  const [openEvents, setOpenEvents] = useState<Set<string>>(new Set())
  const timeZone = zone()
  const presentation = snapshot.presentation
  const byId = useMemo(() => new Map(snapshot.nodes.map(node => [node.id, node])), [snapshot.nodes])
  const timelineNodes = useMemo(() => presentation.timelineNodeIds.flatMap(id => { const node = byId.get(id); return node ? [node] : [] }), [byId, presentation.timelineNodeIds])
  const entries = useMemo(() => timelineEntries(timelineNodes, timeZone), [timelineNodes, timeZone])
  const known = entries.filter(entry => entry.timestamp !== null)
  const unknown = entries.filter(entry => entry.timestamp === null)
  const summary = useMemo(() => timelineSummary(timelineNodes), [timelineNodes])
  const details = presentation.eventDetails.flatMap(item => { const node = byId.get(item.nodeId); return node ? [{ node, selection: item }] : [] })
  const mappings = snapshot.mitreMappings ?? snapshot.case.mitreMappings ?? []
  const mitreGroups = useMemo(() => {
    const groups = new Map<string, { name: string; techniques: Map<string, { id: string; name: string; events: string[] }> }>()
    for (const mapping of snapshot.mitreMappings ?? snapshot.case.mitreMappings ?? []) {
      const group = groups.get(mapping.tacticId) ?? { name: mapping.tacticName, techniques: new Map() }
      const technique = group.techniques.get(mapping.techniqueId) ?? { id: mapping.techniqueId, name: mapping.techniqueName, events: [] }
      if (!technique.events.includes(mapping.eventId)) technique.events.push(mapping.eventId)
      group.techniques.set(mapping.techniqueId, technique); groups.set(mapping.tacticId, group)
    }
    return groups
  }, [snapshot.mitreMappings, snapshot.case.mitreMappings])

  function update(next: PresentationSelection) { if (!locked) graph.presentation({ ...next, updatedAt: Date.now() }) }
  function toggleTimeline(node: InvestigationNode) {
    const included = presentation.timelineNodeIds.includes(node.id)
    update({ ...presentation, timelineNodeIds: included ? presentation.timelineNodeIds.filter(id => id !== node.id) : [...presentation.timelineNodeIds, node.id] })
  }
  function toggleDetails(node: InvestigationNode) {
    const current = detailFor(presentation, node.id)
    update({ ...presentation, eventDetails: current ? presentation.eventDetails.filter(item => item.nodeId !== node.id) : [...presentation.eventDetails, { nodeId: node.id, propertyIds: node.properties.filter(item => item.semanticRole !== 'observation').map(item => item.id), observationIds: node.properties.filter(item => item.semanticRole === 'observation').map(item => item.id) }] })
  }
  function toggleProperty(node: InvestigationNode, property: PropertyInstance, observation: boolean) {
    const current = detailFor(presentation, node.id) ?? { nodeId: node.id, propertyIds: [], observationIds: [] }
    const key = observation ? 'observationIds' : 'propertyIds'
    const ids = current[key]
    const nextIds = ids.includes(property.id) ? ids.filter(id => id !== property.id) : [...ids, property.id]
    const next = { ...current, [key]: nextIds }
    update({ ...presentation, eventDetails: presentation.eventDetails.some(item => item.nodeId === node.id) ? presentation.eventDetails.map(item => item.nodeId === node.id ? next : item) : [...presentation.eventDetails, next] })
  }
  function toggleOpen(id: string) { setOpenEvents(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next }) }

  if (collapsed) return <aside className="presentation-window presentation-window-collapsed" aria-label="Shared workspace panel"><button className="presentation-collapse" aria-label="Expand shared workspace panel" title="Expand shared workspace panel" onClick={() => setCollapsed(false)}><PanelRightOpen /></button><button className="rail-tab" aria-label="Presentation tab" onClick={() => { setTab('presentation'); setCollapsed(false) }}>Presentation</button><button className="rail-tab" aria-label="MITRE ATT&CK tab" onClick={() => { setTab('mitre'); setCollapsed(false) }}>MITRE ATT&CK</button><b>{presentation.timelineNodeIds.length + presentation.eventDetails.length}</b></aside>

  return <aside className="presentation-window" aria-label="Shared workspace panel">
    <nav className="workspace-tabs" aria-label="Shared workspace tabs"><button aria-selected={tab === 'presentation'} onClick={() => tab === 'presentation' ? setCollapsed(true) : setTab('presentation')}>Presentation</button><button aria-selected={tab === 'mitre'} onClick={() => tab === 'mitre' ? setCollapsed(true) : setTab('mitre')}>MITRE ATT&amp;CK</button><button className="presentation-icon" aria-label="Collapse shared workspace panel" title="Collapse shared workspace panel" onClick={() => setCollapsed(true)}><PanelRightClose /></button></nav>
    {tab === 'mitre' ? <div className="presentation-scroll"><section className="presentation-section"><div className="presentation-section-head"><div><h3>MITRE ATT&amp;CK</h3><p>Analyst-selected mappings in this investigation.</p></div><span>{mitreGroups.size} tactics · {new Set(mappings.map(item => item.techniqueId)).size} techniques · {new Set(mappings.map(item => item.eventId)).size} events</span></div>{mitreGroups.size ? [...mitreGroups].map(([tacticId, group]) => <section className="mitre-tactic" key={tacticId}><h4>{group.name}</h4>{[...group.techniques.values()].map(technique => { const key = `${tacticId}:${technique.id}`; const expanded = openEvents.has(key); return <article className="mitre-technique" key={technique.id}><button aria-expanded={expanded} onClick={() => setOpenEvents(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next })}><strong>{technique.id} · {technique.name}</strong><small>{technique.events.length} mapped event{technique.events.length === 1 ? '' : 's'}</small></button>{expanded && technique.events.map(eventId => <button className="mitre-event-link" key={eventId} onClick={() => focus(eventId)}>{byId.get(eventId)?.title ?? 'Event'}</button>)}</article>})}</section>) : <p className="presentation-empty">No MITRE mappings yet. Add techniques from an event editor.</p>}</section></div> : <>
    <header className="presentation-head"><div><span className="presentation-kicker">Working view</span><h2>Presentation</h2></div><button className="presentation-icon" aria-label="Collapse Presentation Window" title="Collapse Presentation Window" onClick={() => setCollapsed(true)}><PanelRightClose /></button></header>
    <div className="presentation-scroll">
      <section className="presentation-section presentation-events"><div className="presentation-section-head"><div><h3>Selected events</h3><p>Choose what belongs in the preview.</p></div><span>{new Set([...presentation.timelineNodeIds, ...presentation.eventDetails.map(item => item.nodeId)]).size}/{snapshot.nodes.length}</span></div>
        <div className="presentation-event-list">{snapshot.nodes.map(node => {
          const inTimeline = presentation.timelineNodeIds.includes(node.id), inDetails = !!detailFor(presentation, node.id), open = openEvents.has(node.id)
          return <div className="presentation-event" key={node.id}><div className="presentation-event-row"><button className="presentation-expand" aria-label={(open ? 'Collapse ' : 'Expand ') + node.title} onClick={() => toggleOpen(node.id)}>{open ? <ChevronDown /> : <ChevronRight />}</button><button className="presentation-event-name" onClick={() => focus(node.id)}><strong>{node.title}</strong><small>{node.eventType || 'Event'}</small></button><label className="presentation-check" title="Include in timeline"><input type="checkbox" checked={inTimeline} disabled={locked} onChange={() => toggleTimeline(node)} /><Clock3 /></label><label className="presentation-check" title="Include event details"><input type="checkbox" checked={inDetails} disabled={locked} onChange={() => toggleDetails(node)} /><FileText /></label></div>
            {open && <div className="presentation-options"><button className="presentation-link" onClick={() => toggleTimeline(node)}>{inTimeline ? <><PinOff />Remove from timeline</> : <><Pin />Include in timeline</>}</button><button className="presentation-link" onClick={() => toggleDetails(node)}>{inDetails ? <><EyeOff />Remove event details</> : <><Eye />Include event details</>}</button>{inDetails && <div className="presentation-fields">{node.properties.filter(property => property.semanticRole !== 'observation').map(property => <label key={property.id}><input type="checkbox" checked={detailFor(presentation, node.id)?.propertyIds.includes(property.id) ?? false} disabled={locked} onChange={() => toggleProperty(node, property, false)} />{property.name}</label>)}{node.properties.filter(property => property.semanticRole === 'observation').map(property => <label key={property.id}><input type="checkbox" checked={detailFor(presentation, node.id)?.observationIds.includes(property.id) ?? false} disabled={locked} onChange={() => toggleProperty(node, property, true)} />Observation: {property.name}</label>)}{!node.properties.length && <small>No properties available.</small>}</div>}</div>}
          </div>
        })}</div>
      </section>
      <section className="presentation-section"><div className="presentation-section-head"><div><h3>Timeline preview</h3><p>Only timeline selections appear here.</p></div><span>{summary.nodes} events</span></div><div className="presentation-summary"><span><b>{summary.knownOccurrences}{summary.unknownCounts ? '+' : ''}</b> occurrences</span><span><b>{summary.unknownTimes}</b> unknown times</span></div>{known.length ? <div className="presentation-timeline">{known.map(entry => <article key={entry.node.id}><Clock3 /><button onClick={() => focus(entry.node.id)}><strong>{entry.node.title}</strong><small>{entry.endpoint === 'last' ? 'Last occurrence: ' : ''}{formatTime(entry.timestamp!, timeZone)}</small><small>{occurrenceRangeLabel(entry.node)}{occurrenceDurationLabel(entry.node) ? ` · Duration ${occurrenceDurationLabel(entry.node)}` : ''}</small></button></article>)}</div> : <p className="presentation-empty">No selected events have a known timestamp.</p>}{unknown.length > 0 && <div className="presentation-unknown"><h4>Unknown timestamps</h4>{unknown.map(entry => <button key={entry.node.id} onClick={() => focus(entry.node.id)}><span>{entry.node.title}</span><small>{eventTimeLabel(entry.node)} · {entry.node.occurrenceCount === null ? 'Occurrence count unknown' : `×${entry.node.occurrenceCount}`}</small></button>)}</div>}</section>
      <section className="presentation-section"><div className="presentation-section-head"><div><h3>Event details preview</h3><p>Selected properties and observations only.</p></div><span>{details.length} events</span></div>{details.length ? <div className="presentation-detail-list">{details.map(({ node, selection }) => { const props = node.properties.filter(property => selection.propertyIds.includes(property.id) || selection.observationIds.includes(property.id)); return <article key={node.id}><button className="presentation-detail-title" onClick={() => focus(node.id)}><strong>{node.title}</strong><small>{node.eventType || 'Event'} · {props.length} selected</small></button><div className="presentation-detail-values">{props.map(property => <p key={property.id}><b>{property.semanticRole === 'observation' ? 'Observation · ' : ''}{property.name}</b><span>{valueLabel(property)}</span></p>)}{!props.length && <small>No properties selected.</small>}</div></article>})}</div> : <p className="presentation-empty">No event details selected.</p>}</section>
    </div>
    </>}
  </aside>
}
