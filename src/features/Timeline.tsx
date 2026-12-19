import { useMemo, useState } from 'react'
import { ArrowUpRight, Clock3, Network, Search } from 'lucide-react'
import { workspace } from '../app/bootstrap'
import type { CaseSnapshot } from '../application/ports'
import { timelineEntries, timelineSummary } from '../domain/timeline'
import { propertyValueLabel } from '../domain/model'
import { eventTimeLabel, occurrenceDurationLabel, occurrenceRangeLabel } from './canvas/fields'
import { Message } from '../components/ui'
import './canvas/Canvas.css'

function zone() { try { return localStorage.getItem('soc-input-timezone') || 'UTC' } catch { return 'UTC' } }
function formatTime(value: number, timeZone: string) { return new Intl.DateTimeFormat(undefined, { timeZone, dateStyle: 'medium', timeStyle: 'medium' }).format(value) }

export function Timeline({ snapshot }: { snapshot: CaseSnapshot }) {
  const [view, setView] = useState<'chronological' | 'activity'>('chronological')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const timeZone = zone()
  const entries = useMemo(() => timelineEntries(snapshot.nodes, timeZone), [snapshot.nodes, timeZone])
  const summary = useMemo(() => timelineSummary(snapshot.nodes), [snapshot.nodes])
  const unknown = entries.filter(entry => entry.timestamp === null)
  const toggle = (id: string) => setOpen(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const inspect = (id: string) => workspace.focus(id)
  const known = entries.filter(entry => entry.timestamp !== null)
  const min = known[0]?.timestamp ?? 0
  const max = known.at(-1)?.timestamp ?? min + 1
  const span = Math.max(max - min, 1)
  return <div className="page timeline-page"><div className="page-inner">
    <header className="page-head"><div><h1>Timeline</h1><p>{snapshot.case.name} · Display timezone: {timeZone}</p></div>
      <div className="timeline-tabs"><button className="button" aria-pressed={view === 'chronological'} onClick={() => setView('chronological')}>Chronological</button><button className="button" aria-pressed={view === 'activity'} onClick={() => setView('activity')}>Activity ranges</button></div>
    </header>
    <div className="timeline-summary"><span><strong>{summary.nodes}</strong> nodes</span><span><strong>{summary.knownOccurrences}</strong>{summary.unknownCounts ? '+' : ''} known occurrences</span>{summary.unknownCounts > 0 && <span><strong>{summary.unknownCounts}</strong> unknown counts</span>}<span><strong>{summary.unknownTimes}</strong> unknown times</span></div>
    {view === 'chronological' ? <div className="timeline-list">{known.length ? [...new Set(known.map(entry => entry.day))].map(day => <section key={day}><h2>{day}</h2>{known.filter(entry => entry.day === day).map(entry => <article className="timeline-entry" key={entry.node.id}><Clock3 /><div><button className="timeline-title" onClick={() => toggle(entry.node.id)}><strong>{entry.node.title}</strong>{entry.node.significant && <b> Significant</b>}<small>{entry.node.eventType || 'Event'} · {entry.endpoint === 'last' ? 'Last occurrence: ' : ''}{formatTime(entry.timestamp!, timeZone)} · {occurrenceRangeLabel(entry.node)}</small></button><div className="timeline-actions"><button onClick={() => inspect(entry.node.id)}><ArrowUpRight /> Open event</button></div>{open.has(entry.node.id) && <div className="timeline-detail">{entry.node.properties.filter(field => field.value !== null).map(field => <p key={field.id}><b>{field.name}:</b> {propertyValueLabel(field.value)}</p>)}{occurrenceDurationLabel(entry.node) && <p>Duration: {occurrenceDurationLabel(entry.node)}</p>}<button onClick={() => inspect(entry.node.id)}>Locate on canvas</button></div>}</div></article>)}</section>) : <Message icon={Search} title="No known timestamps" />}</div> : <div className="activity-chart" aria-label="Activity ranges">{known.length ? known.map(entry => { const left = ((entry.timestamp! - min) / span) * 100; const end = entry.node.lastOccurrenceTime?.kind !== 'unknown' && entry.node.lastOccurrenceTime ? entry.node.lastOccurrenceTime.utcMs : entry.timestamp!; const width = Math.max(((end - entry.timestamp!) / span) * 100, 1); return <div className="activity-row" key={entry.node.id}><button onClick={() => inspect(entry.node.id)}>{entry.node.title} ×{entry.node.occurrenceCount ?? '?'}</button><span style={{ left: left + '%', width: width + '%' }} title={formatTime(entry.timestamp!, timeZone)} /></div> }) : <Message icon={Search} title="No known timestamps" />}</div>}
    {unknown.length > 0 && <section className="unknown-timeline"><h2>Unknown timestamps</h2>{unknown.map(entry => <button key={entry.node.id} onClick={() => inspect(entry.node.id)}><Network />{entry.node.title} · {eventTimeLabel(entry.node)}</button>)}</section>}
  </div></div>
}
