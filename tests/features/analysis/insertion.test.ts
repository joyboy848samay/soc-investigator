import { describe, expect, it } from 'vitest'
import { buildInsertionEvents, buildInsertionIOCs, buildInsertionMitre, buildInsertionQueries, buildInsertionTimeline, filterInsertionEvents, filterInsertionIOCs, filterInsertionMitre, filterInsertionProperties, filterInsertionQueries, filterInsertionTimeline, filterInsertionSlashCommands, insertionMitreOutputRows, insertionTimelineOutputRows, parseInsertionSlash, rankValueSuggestions, selectVisibleIds } from '../../../src/features/analysis/insertion'
import type { InvestigationNode, MitreMapping, QueryLibraryRecord, StandaloneIndicator } from '../../../src/domain/model'

const nodes: InvestigationNode[] = [
  {
    id: 'one', caseId: 'case-a', title: 'Windows logon', eventType: 'Authentication', properties: [
      { id: 'host-1', definitionId: null, name: 'Host', dataType: 'hostname', semanticRole: 'entity', value: 'WIN-DC01', ioc: null },
      { id: 'ip-1', definitionId: null, name: 'Source IP', dataType: 'ip', semanticRole: 'attribute', value: '192.168.1.45', ioc: null },
      { id: 'empty', definitionId: null, name: 'Ticket', dataType: 'text', semanticRole: 'attribute', value: '', ioc: null },
      { id: 'hunt', definitionId: null, name: 'Endpoint hunt', dataType: 'query', semanticRole: 'attribute', value: { language: 'KQL', customLanguage: '', text: 'DeviceProcessEvents\n| where FileName == "powershell.exe"' }, ioc: null },
    ], position: { x: 0, y: 0 }, eventTime: { kind: 'unknown' }, occurrenceCount: null, lastOccurrenceTime: null, significant: false, provenance: { kind: 'manual' }, createdAt: 0, updatedAt: 0,
  },
  {
    id: 'two', caseId: 'case-a', title: 'Process start', eventType: 'Process', properties: [
      { id: 'host-2', definitionId: null, name: 'Host', dataType: 'hostname', semanticRole: 'entity', value: 'WIN-DC02', ioc: null },
      { id: 'ip-2', definitionId: null, name: 'Destination IP', dataType: 'ip', semanticRole: 'attribute', value: '192.168.1.45', ioc: null },
      { id: 'proc', definitionId: null, name: 'Process', dataType: 'text', semanticRole: 'attribute', value: 'powershell.exe', ioc: null },
    ], position: { x: 0, y: 0 }, eventTime: { kind: 'exact', utcMs: 0 }, occurrenceCount: 1, lastOccurrenceTime: null, significant: false, provenance: { kind: 'manual' }, createdAt: 0, updatedAt: 0,
  },
]

describe('slash command discovery', () => {
  it('matches partial slash input and keeps command matching case-insensitive', () => {
    expect(parseInsertionSlash('/tim')).toBe('tim')
    expect(parseInsertionSlash('notes /IOC')).toBe('ioc')
    expect(parseInsertionSlash('notes/ti')).toBeNull()
    expect(filterInsertionSlashCommands('tim').map(item => item.command)).toEqual(['timeline'])
    expect(filterInsertionSlashCommands('q').map(item => item.command)).toEqual(['query'])
    expect(filterInsertionSlashCommands('').map(item => item.command)).toEqual(['event', 'query', 'timeline', 'ioc', 'mitre'])
    expect(filterInsertionSlashCommands('MITRE').map(item => item.command)).toEqual(['mitre'])
  })
})

describe('investigation insertion index', () => {
  const events = buildInsertionEvents(nodes)

  it('deduplicates values, excludes empty values and reports associated events', () => {
    const suggestions = rankValueSuggestions(events, '192')
    expect(suggestions).toHaveLength(1)
    expect(suggestions[0]).toMatchObject({ value: '192.168.1.45', events: ['Windows logon', 'Process start'] })
    expect(rankValueSuggestions(events, '').some(suggestion => suggestion.value === '')).toBe(false)
  })

  it('ranks exact before prefix before substring and matches case-insensitively', () => {
    const ranked = rankValueSuggestions(events, 'powershell')
    expect(ranked[0]?.value).toBe('powershell.exe')
    expect(rankValueSuggestions(events, 'WIN-DC01')[0]?.value).toBe('WIN-DC01')
  })

  it('filters events by event, property name or property value and properties independently', () => {
    expect(filterInsertionEvents(events, 'process')).toHaveLength(2)
    expect(filterInsertionEvents(events, '192.168.1.45')).toHaveLength(2)
    expect(filterInsertionProperties(events[0]!.properties, 'ip')[0]?.label).toBe('Source IP')
  })

  it('keeps Query properties in /event snapshots but excludes them from @ value suggestions', () => {
    const event = buildInsertionEvents(nodes)[0]!
    expect(event.properties.find(property => property.label === 'Endpoint hunt')?.value).toContain('KQL\nDeviceProcessEvents')
    expect(rankValueSuggestions([event], 'powershell')).toEqual([])
    expect(filterInsertionProperties(event.properties, 'KQL')).toHaveLength(1)
  })

  it('combines case Query properties and library records and searches source context', () => {
    const library: QueryLibraryRecord = { id: 'saved', createdAt: 0, updatedAt: 0, revision: 0, name: 'Saved hunt', description: 'Endpoint triage', category: 'Threat hunting', tags: ['endpoint'], query: { language: 'KQL', customLanguage: '', text: 'DeviceNetworkEvents' } }
    const queries = buildInsertionQueries(nodes, [library])
    expect(queries).toHaveLength(2)
    expect(queries.find(query => query.id === 'one:hunt')).toMatchObject({ name: 'Endpoint hunt', source: 'Windows logon', sourceType: 'investigation' })
    expect(filterInsertionQueries(queries, 'triage')[0]).toMatchObject({ id: 'saved', sourceType: 'library' })
    expect(filterInsertionQueries(queries, 'DeviceNetworkEvents')).toHaveLength(1)
    expect(filterInsertionQueries(queries, '', 'investigation').map(query => query.id)).toEqual(['one:hunt'])
    expect(filterInsertionQueries(queries, '', 'library').map(query => query.id)).toEqual(['saved'])
  })

  it('adds visible selections without dropping items hidden by a filter or source tab', () => {
    expect(selectVisibleIds(['library-query', 'previously-selected'], ['case-query', 'library-query']))
      .toEqual(['library-query', 'previously-selected', 'case-query'])
  })

  it('orders timeline snapshots chronologically and keeps unknown times explicit', () => {
    const timeline = buildInsertionTimeline(nodes)
    expect(timeline[0]).toMatchObject({ name: 'Process start', timestamp: '1970-01-01T00:00:00.000Z' })
    expect(timeline[1]).toMatchObject({ name: 'Windows logon', timestamp: 'Unknown' })
    expect(filterInsertionTimeline(timeline, 'process')).toHaveLength(1)
    expect(filterInsertionTimeline(timeline, '', true)).toHaveLength(0)
    expect(insertionTimelineOutputRows(timeline, false)).toEqual([
      { timestamp: '1970-01-01T00:00:00.000Z', name: 'Process start', eventType: 'Process' },
      { timestamp: 'Unknown', name: 'Windows logon', eventType: 'Authentication' },
    ])
    expect(insertionTimelineOutputRows(timeline, true)[0]).toMatchObject({ name: 'Process start', occurrenceCount: 1 })
    expect(insertionTimelineOutputRows(timeline, true)[1]).toMatchObject({ name: 'Windows logon', occurrenceCount: null })
  })

  it('groups mappings by tactic and technique and preserves distinct source events', () => {
    const mappings: MitreMapping[] = [
      { id: 'map-1', caseId: 'case-a', eventId: 'one', tacticId: 'TA0001', tacticName: 'Initial Access', techniqueId: 'T1566', techniqueName: 'Phishing', subtechnique: false, revision: 1, createdAt: 1, updatedAt: 1 },
      { id: 'map-2', caseId: 'case-a', eventId: 'two', tacticId: 'TA0001', tacticName: 'Initial Access', techniqueId: 'T1566', techniqueName: 'Phishing', subtechnique: false, revision: 1, createdAt: 2, updatedAt: 2 },
      { id: 'map-3', caseId: 'case-a', eventId: 'two', tacticId: 'TA0002', tacticName: 'Execution', techniqueId: 'T1566', techniqueName: 'Phishing', subtechnique: false, revision: 1, createdAt: 3, updatedAt: 3 },
    ]
    const items = buildInsertionMitre(mappings, nodes)
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ tactic: 'Initial Access', techniqueId: 'T1566', events: [{ id: 'one', title: 'Windows logon' }, { id: 'two', title: 'Process start' }] })
    expect(filterInsertionMitre(items, 'Process start')).toHaveLength(2)
    expect(insertionMitreOutputRows(items, false)).toHaveLength(2)
    expect(insertionMitreOutputRows(items, true)).toEqual([
      { techniqueId: 'T1566', techniqueName: 'Phishing', tactic: 'Initial Access', event: 'Windows logon' },
      { techniqueId: 'T1566', techniqueName: 'Phishing', tactic: 'Initial Access', event: 'Process start' },
      { techniqueId: 'T1566', techniqueName: 'Phishing', tactic: 'Execution', event: 'Process start' },
    ])
  })

  it('combines event-marked and standalone indicators without losing source context', () => {
    const marked = structuredClone(nodes)
    marked[0]!.properties[0]!.ioc = { markedAt: 1 }
    const standalone: StandaloneIndicator = { id: 'ioc-1', caseId: 'case-a', dataType: 'hash', value: 'A'.repeat(64), description: 'watch', source: 'analyst', createdAt: 0, updatedAt: 0, revision: 0 }
    const items = buildInsertionIOCs(marked, [standalone])
    expect(items).toHaveLength(2)
    expect(items.map(item => item.sourceKind)).toEqual(['event', 'standalone'])
    expect(items.filter(item => item.sourceKind === 'event')).toHaveLength(1)
    expect(items.filter(item => item.sourceKind === 'standalone')).toHaveLength(1)
    expect(filterInsertionIOCs(items, 'analyst')[0]).toMatchObject({ id: 'ioc-1', source: 'analyst', sourceKind: 'standalone' })
  })
})
