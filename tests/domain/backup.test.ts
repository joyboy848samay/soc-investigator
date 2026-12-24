import { expect, it } from 'vitest'
import { encodeBackup, parseBackup, type WorkspaceData } from '../../src/domain/backup'
import { createNode } from '../../src/domain/nodeFactory'
import type { QueryLibraryRecord } from '../../src/domain/model'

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
  nodes[0]!.properties.push({
    id: uuid(), definitionId: null, dataType: 'query', semanticRole: 'attribute', name: 'Authentication hunt',
    value: { language: 'AQL', customLanguage: '', text: 'FROM events\n| WHERE outcome == "failure"' }, ioc: null,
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

it('rejects MITRE mappings with duplicate identities or foreign event ownership', () => {
  const data = fixture()
  const owner = data.cases[0]!
  const mapping = { ...metadata(), caseId: owner.id, eventId: data.nodes[0]!.id, tacticId: 'TA0001', tacticName: 'Initial Access', techniqueId: 'T1566', techniqueName: 'Phishing', subtechnique: false, revision: 0 }
  owner.mitreMappings = [mapping]
  expect(parseBackup(encodeBackup(data)).cases[0]?.mitreMappings).toEqual([mapping])

  const foreign = structuredClone(data)
  foreign.cases[0]!.mitreMappings![0]!.eventId = data.nodes[0]!.id
  foreign.cases[0]!.mitreMappings![0]!.caseId = data.cases[1]!.id
  expect(() => encodeBackup(foreign)).toThrow()

  const duplicate = structuredClone(data)
  duplicate.cases[0]!.mitreMappings!.push({ ...mapping, id: uuid() })
  expect(() => encodeBackup(duplicate)).toThrow()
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

it('round-trips structured Query properties without changing legacy backup format', () => {
  const data = fixture()
  const parsed = parseBackup(encodeBackup(data))
  expect(parsed.nodes[0]!.properties.find(field => field.dataType === 'query')).toEqual(expect.objectContaining({
    value: { language: 'AQL', customLanguage: '', text: 'FROM events\n| WHERE outcome == "failure"' },
  }))
  expect(JSON.parse(encodeBackup(data)).formatVersion).toBe(1)
})

it('uses backup version 5 for global Query Library records and validates them', () => {
  const data = fixture()
  const query: QueryLibraryRecord = {
    ...metadata(), revision: 0, name: 'Shared hunt',
    query: { language: 'Other', customLanguage: 'XQL', text: 'dataset = endpoint' },
    description: 'Global record', category: 'Threat hunting', tags: ['endpoint'],
  }
  data.queryLibrary = [query]
  expect(JSON.parse(encodeBackup(data)).formatVersion).toBe(5)
  expect(parseBackup(encodeBackup(data)).queryLibrary).toEqual([query])
  const invalid = structuredClone(data)
  invalid.queryLibrary![0]!.query.text = ''
  expect(() => encodeBackup(invalid)).toThrow()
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
