import { describe, expect, it } from 'vitest'
import { createNode } from '../../src/domain/nodeFactory'
import { timelineEntries, timelineSummary } from '../../src/domain/timeline'

const id = () => crypto.randomUUID()
const node = (caseId: string, title: string, eventTime: any, count: number | null = 1, lastOccurrenceTime: any = null) => ({
  ...createNode(caseId, { x: 0, y: 0 }, { kind: 'manual', title }, 1, id), eventTime, occurrenceCount: count, lastOccurrenceTime,
})

describe('timeline derivation', () => {
  it('sorts known first timestamps deterministically and keeps unknown events', () => {
    const caseId = id()
    const sameA = node(caseId, 'A', { kind: 'exact', utcMs: 1000 })
    const sameB = node(caseId, 'B', { kind: 'exact', utcMs: 1000 })
    const lastOnly = node(caseId, 'Last', { kind: 'unknown' }, 2, { kind: 'exact', utcMs: 500 })
    const unknown = node(caseId, 'Unknown', { kind: 'unknown' })
    const entries = timelineEntries([sameB, unknown, lastOnly, sameA])
    expect(entries.slice(1, 3).map(item => item.node.id)).toEqual([sameA.id, sameB.id].sort())
    expect(entries[0]?.endpoint).toBe('last')
  })

  it('uses the display timezone for date grouping and counts unknown values separately', () => {
    const caseId = id()
    const entry = node(caseId, 'Boundary', { kind: 'exact', utcMs: Date.UTC(2024, 0, 2, 0, 30) }, 3, { kind: 'exact', utcMs: Date.UTC(2024, 0, 2, 1) })
    const unknownCount = node(caseId, 'Unknown count', { kind: 'exact', utcMs: 2 }, null)
    const unknownTime = node(caseId, 'Unknown time', { kind: 'unknown' })
    expect(timelineEntries([entry], 'America/Los_Angeles')[0]?.day).toBe('2024-01-01')
    expect(timelineSummary([entry, unknownCount, unknownTime])).toEqual({ nodes: 3, knownOccurrences: 4, unknownCounts: 1, unknownTimes: 1 })
  })
})
