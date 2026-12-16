import { describe, expect, it } from 'vitest'
import { createNode } from '../../src/domain/nodeFactory'
import { pivotNodes, searchNodes } from '../../src/domain/search'

const id = () => crypto.randomUUID()
function node(caseId: string, title: string, values: [string, string][]) {
  const result = createNode(caseId, { x: 0, y: 0 }, { kind: 'manual', title }, 1, id)
  result.properties = values.map(([name, value]) => ({ id: id(), definitionId: null, name, dataType: name.includes('IP') ? 'ip' as const : 'text' as const, semanticRole: name === 'Observation' ? 'observation' as const : 'attribute' as const, value, ioc: null }))
  return result
}

describe('search and pivot derivation', () => {
  it('pivots exact values across property names and cases without duplicates', () => {
    const first = id(); const other = id()
    const source = node(first, 'Source', [['Source IP', '192.0.2.15'], ['Destination IP', '192.0.2.15']])
    const match = node(first, 'Match', [['Destination IP', '192.0.2.15']])
    const near = node(first, 'Near', [['Source IP', '192.0.2.150']])
    const foreign = node(other, 'Foreign', [['Source IP', '192.0.2.15']])
    expect(pivotNodes([source, match, near, foreign], '192.0.2.15', first).map(item => item.node.title)).toEqual(['Source', 'Match'])
    expect(pivotNodes([source], '', first)).toEqual([])
  })
  it('searches names, types, values and observation text once per event', () => {
    const caseId = id(); const item = node(caseId, 'Login event', [['Observation', 'Unknown IP after failed attempts'], ['Username', 'alice']])
    item.eventType = 'Authentication'
    expect(searchNodes([item], 'unknown ip', caseId)[0]?.node.id).toBe(item.id)
    expect(searchNodes([item], 'AUTHENTICATION', caseId)[0]?.reasons).toContain('Event type')
    expect(searchNodes([item], 'alice', caseId)).toHaveLength(1)
    expect(searchNodes([item], '', caseId)).toEqual([])
  })
})
