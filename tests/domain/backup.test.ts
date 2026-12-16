import { expect, it } from 'vitest'
import { encodeBackup, parseBackup, type WorkspaceData } from '../../src/domain/backup'
import { createNode } from '../../src/domain/nodeFactory'

const uuid = () => crypto.randomUUID()
const metadata = () => ({ id: uuid(), createdAt: 1, updatedAt: 1 })

function fixture(): WorkspaceData {
  const cases = ['A', 'B'].map(name => ({
    ...metadata(), name, description: '', offenseReference: null, revision: 0, viewport: { x: 0, y: 0, zoom: 1 },
  }))
  const caseId = cases[0]!.id
  const nodes = ['First', 'Second'].map(title =>
    createNode(caseId, { x: 0, y: 0 }, { kind: 'manual', title }, 1, uuid))
  const evidence = { ...metadata(), caseId, kind: 'note' as const, label: 'Note', locator: 'SYN-1', description: '' }
  nodes[0]!.properties.push({
    id: uuid(), definitionId: uuid(), dataType: 'evidenceRef', semanticRole: 'evidence', value: evidence.id,
    name: 'Evidence', ioc: null,
  })
  return {
    cases, nodes, propertyDefinitions: [], nodeTemplates: [], evidenceReferences: [evidence],
    relationships: [{
      ...metadata(), caseId, sourceNodeId: nodes[0]!.id, targetNodeId: nodes[1]!.id, kind: 'association', label: null,
    }],
  }
}

it('requires the exact versioned envelope and rejects malformed input and unexpected keys', () => {
  const data = fixture()
  const text = encodeBackup(data)
  expect(parseBackup(text)).toEqual(data)
  expect(() => parseBackup('{')).toThrow()
  for (const field of ['format', 'formatVersion', 'databaseSchemaVersion', 'exportedAt', 'extra']) {
    expect(() => parseBackup(JSON.stringify({ ...JSON.parse(text), [field]: 'unsupported' }))).toThrow()
  }
  expect(() => parseBackup(text.replace('"name":"A"', '"__proto__":{},"name":"A"'))).toThrow()
  expect(() => parseBackup(text.replace('"revision":0', '"revision":1e999'))).toThrow()
})

it('round-trips occurrence ranges and accepts older nodes without occurrence fields', () => {
  const data = fixture()
  data.nodes[0] = { ...data.nodes[0]!, occurrenceCount: 150,
    eventTime: { kind: 'exact', utcMs: 100 }, lastOccurrenceTime: { kind: 'exact', utcMs: 4300 } }
  expect(parseBackup(encodeBackup(data)).nodes[0]).toMatchObject({ occurrenceCount: 150, lastOccurrenceTime: { utcMs: 4300 } })
  const legacy = structuredClone(data)
  for (const node of legacy.nodes) {
    delete (node as Partial<typeof node>).occurrenceCount
    delete (node as Partial<typeof node>).lastOccurrenceTime
  }
  expect(parseBackup(encodeBackup(legacy)).nodes.every(node => node.occurrenceCount === 1 && node.lastOccurrenceTime === null)).toBe(true)
})

it('rejects invalid ownership, duplicates, invalid markers, unsafe structures and oversized strings', () => {
  const mutations: ((data: WorkspaceData) => void)[] = [
    data => { data.cases.push(data.cases[0]!) },
    data => { data.nodes[0]!.caseId = uuid() },
    data => { data.nodes[1]!.caseId = data.cases[1]!.id },
    data => { data.nodes[1]!.properties = data.nodes[0]!.properties },
    data => { data.nodes[0]!.properties[0]!.ioc = { markedAt: 1 } },
    data => { data.evidenceReferences[0]!.caseId = data.cases[1]!.id },
    data => { data.evidenceReferences = [] },
    data => { data.relationships[0]!.targetNodeId = data.nodes[0]!.id },
    data => { data.relationships.push({ ...data.relationships[0]!, id: uuid() }) },
    data => { data.nodes[0]!.title = 'a'.repeat(100001) },
    data => { data.nodeTemplates.push({
      ...metadata(), name: 'Unsafe', eventType: null, description: '', fields: data.nodes[0]!.properties,
    }) },
  ]
  for (const mutate of mutations) {
    const data = fixture()
    mutate(data)
    expect(() => parseBackup(JSON.stringify({
      format: 'soc-investigator-backup', formatVersion: 1, databaseSchemaVersion: 1, exportedAt: 1, data,
    }))).toThrow()
    expect(() => encodeBackup(data)).toThrow()
  }
})
