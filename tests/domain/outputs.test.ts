import { expect, it } from 'vitest'
import { indicatorGroups, outputs } from '../../src/domain/outputs'
import { createNode, templateFields } from '../../src/domain/nodeFactory'
import type { DataType, PropertyInstance, StandaloneIndicator } from '../../src/domain/model'

const id = () => crypto.randomUUID()
const caseId = id()
function event(owner = caseId) {
  return createNode(owner, { x: 0, y: 0 }, { kind: 'manual', title: 'Synthetic' }, 1, id)
}

function field(dataType: DataType, value: string): PropertyInstance {
  return { id: id(), definitionId: null, name: 'Indicator', value, dataType, semanticRole: 'entity', ioc: { markedAt: 1 } }
}

it('groups marked equivalents and retains original source identities and exact strings', () => {
  const first = event()
  first.properties = [
    field('ip', '2001:db8::1'), field('ip', '2001:0db8:0:0:0:0:0:1'),
    field('hostname', 'Host.test.'), field('hostname', 'host.test'),
    field('hash', 'A'.repeat(32)), field('hash', 'a'.repeat(32)),
    field('username', 'User'), field('username', 'user'), field('text', 'user'),
    field('url', 'https://example.test/A'), field('url', 'https://example.test/a'),
    { ...field('hostname', 'host.test'), ioc: null },
  ]
  const other = event(id())
  other.properties = [field('text', 'foreign')]
  const groups = outputs(caseId, [first, other], []).indicators
  expect(groups.map(group => group.length)).toEqual([2, 2, 2, 1, 1, 1, 1, 1])
  expect(groups[0]?.[1]).toMatchObject({ field: { id: first.properties[1]!.id }, value: '2001:0db8:0:0:0:0:0:1' })
  expect(outputs(caseId, [], []).indicators).toEqual([])
})

it('groups event and standalone sources by normalized type/value while preserving every source record', () => {
  const source = event()
  source.properties = [field('hostname', 'HOST.test.')]
  const standalone: StandaloneIndicator = {
    id: id(), caseId, dataType: 'hostname', value: 'host.test', description: 'First note', source: 'Analyst', createdAt: 1, updatedAt: 1, revision: 0,
  }
  const duplicate = { ...standalone, id: id(), value: 'Host.test.', description: 'Separate note' }
  const foreign = { ...standalone, id: id(), caseId: id() }
  const groups = indicatorGroups(caseId, [source], [standalone, duplicate, foreign])
  expect(groups).toHaveLength(1)
  expect(groups[0]).toMatchObject({ dataType: 'hostname', events: [{ node: { id: source.id } }], standalone: [standalone, duplicate] })
  expect(new Set(groups[0]!.events.map(item => item.node.id)).size).toBe(1)
})

it('keeps distinct observations, shared and unlinked evidence, and only analyst-selected events', () => {
  const ref = { id: id(), caseId, label: 'Log', locator: 'SYN', kind: 'note' as const, description: '', createdAt: 1, updatedAt: 1 }
  const first = event()
  const second = event()
  first.significant = true
  for (const node of [first, second]) {
    node.properties = [
      { ...field('longText', 'Hypothesis'), semanticRole: 'observation', ioc: null },
      { ...field('text', '   '), semanticRole: 'observation', ioc: null },
      { ...field('evidenceRef', ref.id), semanticRole: 'evidence', ioc: null },
    ]
  }
  const result = outputs(caseId, [first, second], [ref, { ...ref, id: id() }, { ...ref, caseId: id() }])
  expect(result.observations.map(item => item.node.id)).toEqual([first.id, second.id])
  expect(result.significant).toEqual([first])
  expect(result.evidence.map(item => item.sources.length)).toEqual([2, 0])
  expect(templateFields(first)).toEqual(first.properties.map(({ name, semanticRole, dataType, definitionId }) =>
    ({ name, semanticRole, dataType, definitionId })))
})
