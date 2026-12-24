import { propertyValueLabel, type InvestigationNode, type MitreMapping, type PropertyValue, type QueryLibraryRecord, type QueryValue, type StandaloneIndicator } from '../../domain/model'
import { timelineTimestamp } from '../../domain/timeline'

export interface InsertionProperty {
  id: string
  label: string
  value: string
  dataType: string
}

export interface InsertionEvent {
  id: string
  name: string
  kind: string
  time: string
  properties: InsertionProperty[]
}

export interface ValueSuggestion {
  value: string
  properties: string[]
  events: string[]
  rank: number
}

export interface InsertionQuery {
  id: string
  name: string
  language: QueryValue['language']
  customLanguage: string
  text: string
  source: string
  sourceType: 'investigation' | 'library'
}
export interface InsertionTimeline { id: string; name: string; timestamp: string; eventType: string; occurrenceCount: number | null; significant: boolean }
export interface InsertionTimelineOutputRow { timestamp: string; name: string; eventType: string; occurrenceCount?: number | null }
export interface InsertionIOC { id: string; value: string; dataType: string; source: string; sourceKind: 'event' | 'standalone' }
export interface InsertionMitreEvent { id: string; title: string }
export interface InsertionMitre { id: string; tacticId: string; techniqueId: string; techniqueName: string; tactic: string; events: InsertionMitreEvent[] }
export interface InsertionMitreOutputRow { techniqueId: string; techniqueName: string; tactic: string; event?: string }
export const insertionSlashCommands = [
  { command: 'event', label: 'Insert event snapshot', detail: 'Search event fields and insert an editable snapshot.' },
  { command: 'query', label: 'Insert query', detail: 'Choose an investigation query or saved library query.' },
  { command: 'timeline', label: 'Insert timeline', detail: 'Select events and insert chronological details.' },
  { command: 'ioc', label: 'Insert indicators', detail: 'Choose event and standalone indicators.' },
  { command: 'mitre', label: 'Insert MITRE ATT&CK mappings', detail: 'Choose current case mappings.' },
] as const
export type InsertionSlashCommand = typeof insertionSlashCommands[number]
export function parseInsertionSlash(text: string): string | null {
  return text.match(/(?:^|\s)\/([\w-]*)$/)?.[1]?.toLowerCase() ?? null
}
export function filterInsertionSlashCommands(query: string) {
  const lower = query.trim().toLowerCase()
  return insertionSlashCommands.filter(item => `${item.command} ${item.label} ${item.detail}`.toLowerCase().includes(lower))
}
export function buildInsertionMitre(mappings: MitreMapping[], nodes: InvestigationNode[]): InsertionMitre[] {
  const names = new Map(nodes.map(node => [node.id, node.title]))
  const groups = new Map<string, InsertionMitre>()
  for (const mapping of mappings) {
    const id = `${mapping.tacticId}:${mapping.techniqueId}`
    const group = groups.get(id) ?? { id, tacticId: mapping.tacticId, techniqueId: mapping.techniqueId, techniqueName: mapping.techniqueName, tactic: mapping.tacticName, events: [] }
    if (!group.events.some(event => event.id === mapping.eventId)) group.events.push({ id: mapping.eventId, title: names.get(mapping.eventId) ?? 'Event' })
    groups.set(id, group)
  }
  return [...groups.values()]
}
export function filterInsertionMitre(items: InsertionMitre[], query: string) {
  const lower = query.trim().toLowerCase()
  return items.filter(item => `${item.techniqueId} ${item.techniqueName} ${item.tactic} ${item.events.map(event => event.title).join(' ')}`.toLowerCase().includes(lower))
}
export function insertionMitreOutputRows(items: InsertionMitre[], includeSource: boolean): InsertionMitreOutputRow[] {
  const rows: InsertionMitreOutputRow[] = []
  for (const item of items) {
    if (includeSource) for (const event of item.events) rows.push({ techniqueId: item.techniqueId, techniqueName: item.techniqueName, tactic: item.tactic, event: event.title })
    else rows.push({ techniqueId: item.techniqueId, techniqueName: item.techniqueName, tactic: item.tactic })
  }
  return rows
}
export function buildInsertionIOCs(nodes: InvestigationNode[], standalone: StandaloneIndicator[] = []): InsertionIOC[] {
  const eventValues = nodes.flatMap(node => node.properties.filter(property => property.ioc && typeof property.value === 'string' && property.value.trim()).map(property => ({ id: `${node.id}:${property.id}`, value: String(property.value), dataType: property.dataType, source: node.title, sourceKind: 'event' as const })))
  return [...eventValues, ...standalone.map(item => ({ id: item.id, value: item.value, dataType: item.dataType, source: item.source || 'Standalone', sourceKind: 'standalone' as const }))]
}
export function filterInsertionIOCs(items: InsertionIOC[], query: string) { const lower = query.trim().toLowerCase(); return items.filter(item => [item.value, item.dataType, item.source].join(' ').toLowerCase().includes(lower)) }
export function buildInsertionTimeline(nodes: InvestigationNode[]): InsertionTimeline[] { return nodes.map(node => { const point = timelineTimestamp(node); return { id: node.id, name: node.title, timestamp: point.timestamp === null ? 'Unknown' : new Date(point.timestamp).toISOString(), eventType: node.eventType || 'Event', occurrenceCount: node.occurrenceCount, significant: node.significant } }).sort((a, b) => (a.timestamp === 'Unknown' ? Infinity : Date.parse(a.timestamp)) - (b.timestamp === 'Unknown' ? Infinity : Date.parse(b.timestamp)) || a.id.localeCompare(b.id)) }
export function filterInsertionTimeline(items: InsertionTimeline[], query: string, significantOnly = false) { const lower = query.trim().toLowerCase(); return items.filter(item => (!significantOnly || item.significant) && [item.name, item.eventType, item.timestamp].join(' ').toLowerCase().includes(lower)) }
export function insertionTimelineOutputRows(items: InsertionTimeline[], includeCounts: boolean): InsertionTimelineOutputRow[] {
  return items.map(item => ({ timestamp: item.timestamp, name: item.name, eventType: item.eventType, ...(includeCounts ? { occurrenceCount: item.occurrenceCount } : {}) }))
}

export function buildInsertionQueries(nodes: InvestigationNode[], records: QueryLibraryRecord[]): InsertionQuery[] {
  const eventQueries = nodes.flatMap(node => node.properties.flatMap(property => {
    if (property.dataType !== 'query' || !property.value || typeof property.value !== 'object') return []
    const value = property.value as QueryValue
    return [{ id: `${node.id}:${property.id}`, name: property.name, language: value.language, customLanguage: value.customLanguage, text: value.text, source: node.title, sourceType: 'investigation' as const }]
  }))
  const libraryQueries = records.map(record => ({ id: record.id, name: record.name, language: record.query.language, customLanguage: record.query.customLanguage, text: record.query.text, source: `${record.category} · ${record.description} · ${record.tags.join(', ')} · Query Library`, sourceType: 'library' as const }))
  return [...eventQueries, ...libraryQueries]
}

export function filterInsertionQueries(queries: InsertionQuery[], query: string, sourceType?: InsertionQuery['sourceType']) {
  const lower = query.trim().toLowerCase()
  return queries.filter(item => (!sourceType || item.sourceType === sourceType) && [item.name, item.language, item.customLanguage, item.text, item.source].join(' ').toLowerCase().includes(lower))
}

export function selectVisibleIds(selected: string[], visible: string[]) {
  return [...new Set([...selected, ...visible])]
}

function displayValue(value: PropertyValue) {
  return value === null ? '' : propertyValueLabel(value)
}

function displayTime(node: InvestigationNode) {
  return node.eventTime.kind === 'unknown' ? 'Time unknown' : new Date(node.eventTime.utcMs).toISOString()
}

export function buildInsertionEvents(nodes: InvestigationNode[]): InsertionEvent[] {
  return nodes.map(node => ({
    id: node.id,
    name: node.title,
    kind: node.eventType || 'Event',
    time: displayTime(node),
    properties: node.properties.map(property => ({
      id: property.id,
      label: property.name,
      value: displayValue(property.value),
      dataType: property.dataType,
    })),
  }))
}

export function rankValueSuggestions(events: InsertionEvent[], query: string, limit = 12): ValueSuggestion[] {
  const lower = query.toLowerCase()
  const values = new Map<string, ValueSuggestion>()
  for (const event of events) {
    for (const property of event.properties) {
      if (property.dataType === 'query') continue
      if (!property.value || !property.value.toLowerCase().includes(lower)) continue
      const propertyLower = property.value.toLowerCase()
      const rank = propertyLower === lower ? 0 : propertyLower.startsWith(lower) ? 1 : 2
      const suggestion = values.get(property.value) ?? { value: property.value, properties: [], events: [], rank }
      if (!suggestion.properties.includes(property.label)) suggestion.properties.push(property.label)
      if (!suggestion.events.includes(event.name)) suggestion.events.push(event.name)
      suggestion.rank = Math.min(suggestion.rank, rank)
      values.set(property.value, suggestion)
    }
  }
  return [...values.values()]
    .sort((left, right) => left.rank - right.rank || left.value.localeCompare(right.value))
    .slice(0, limit)
}

export function filterInsertionEvents(events: InsertionEvent[], query: string) {
  const lower = query.toLowerCase()
  return events.filter(event => [event.name, event.kind, ...event.properties.flatMap(property => [property.label, property.value])]
    .join(' ').toLowerCase().includes(lower))
}

export function filterInsertionProperties(properties: InsertionProperty[], query: string) {
  const lower = query.toLowerCase()
  return properties.filter(property => `${property.label} ${property.value}`.toLowerCase().includes(lower))
}
