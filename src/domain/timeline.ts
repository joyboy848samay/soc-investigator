import type { EventTime, InvestigationNode } from './model'

export interface TimelineEntry { node: InvestigationNode; timestamp: number | null; endpoint: 'first' | 'last' | 'none'; day: string }

function known(time: EventTime | null) {
  return time && time.kind !== 'unknown' ? time.utcMs : null
}

export function timelineTimestamp(node: InvestigationNode) {
  const first = known(node.eventTime)
  if (first !== null) return { timestamp: first, endpoint: 'first' as const }
  const last = known(node.lastOccurrenceTime)
  return last === null ? { timestamp: null, endpoint: 'none' as const } : { timestamp: last, endpoint: 'last' as const }
}

export function timelineEntries(nodes: InvestigationNode[], timeZone = 'UTC') {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  return nodes.map(node => {
    const point = timelineTimestamp(node)
    return { node, ...point, day: point.timestamp === null ? 'Unknown date' : format.format(point.timestamp) }
  }).sort((a, b) => (a.timestamp ?? Infinity) - (b.timestamp ?? Infinity) || a.node.id.localeCompare(b.node.id))
}

export function timelineSummary(nodes: InvestigationNode[]) {
  let knownOccurrences = 0
  let unknownCounts = 0
  let unknownTimes = 0
  for (const node of nodes) {
    if (node.occurrenceCount === null) unknownCounts++
    else knownOccurrences += node.occurrenceCount
    if (timelineTimestamp(node).timestamp === null) unknownTimes++
  }
  return { nodes: nodes.length, knownOccurrences, unknownCounts, unknownTimes }
}
