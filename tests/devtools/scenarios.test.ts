import { describe, expect, it } from 'vitest'
import { buildScenario, scenarios } from '../../src/devtools/scenarios'
import { validateNode, validateRelationship } from '../../src/domain/validation'

describe('developer scenarios', () => {
  it('builds every scenario as validated connected synthetic data', () => {
    for (const definition of scenarios) {
      const result = buildScenario(definition.id, crypto.randomUUID(), 1_700_000_000_000)
      expect(result.nodes).toHaveLength(definition.nodeCount)
      result.nodes.forEach(node => validateNode(node))
      result.relationships.forEach(relationship => validateRelationship(relationship))
      expect(result.relationships).toHaveLength(result.nodes.length - 1)
    }
  })
  it('exercises incomplete and repeated activity explicitly', () => {
    const incomplete = buildScenario('incomplete-telemetry', crypto.randomUUID(), 1)
    expect(incomplete.nodes.some(node => node.occurrenceCount === null)).toBe(true)
    expect(incomplete.nodes.some(node => node.eventTime.kind === 'unknown')).toBe(true)
    const ssh = buildScenario('ssh-bruteforce', crypto.randomUUID(), 1)
    expect(ssh.nodes[0]).toMatchObject({ occurrenceCount: 150, lastOccurrenceTime: { kind: 'exact' } })
  })
  it('provides a presentation scenario with selectable properties and observations', () => {
    const scenario = buildScenario('presentation-window', crypto.randomUUID(), 1)
    expect(scenario.nodes.some(node => node.properties.some(property => property.semanticRole === 'observation'))).toBe(true)
    expect(scenario.nodes.some(node => node.eventTime.kind === 'unknown')).toBe(true)
  })
})
