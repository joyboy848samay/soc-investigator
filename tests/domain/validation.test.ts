import { describe, expect, it } from 'vitest'
import type { NodeTemplate, PropertyInstance } from '../../src/domain/model'
import { createNode } from '../../src/domain/nodeFactory'
import { validPropertyValue, validateCase, validateDocuments, validateNode } from '../../src/domain/validation'
import { occurrenceDuration, occurrenceDurationLabel } from '../../src/features/canvas/fields'

describe('Investigation domain', () => {
  const id = () => crypto.randomUUID()
  const caseId = id()
  const position = { x: 0, y: 1 }
  const now = 1_700_000_000_000

  it('validates identifiers, finite scalars and empty values without coercion', () => {
    expect(validPropertyValue('ip', '203.0.113.45')).toBe(true)
    expect(validPropertyValue('ip', '2001:db8::5')).toBe(true)
    expect(validPropertyValue('ip', '203.0.113.256')).toBe(false)
    expect(validPropertyValue('ip', '2001::db8::5')).toBe(false)
    expect(validPropertyValue('hostname', 'INTERNAL-1.example.')).toBe(true)
    expect(validPropertyValue('hostname', 'https://example.test')).toBe(false)
    expect(validPropertyValue('url', 'https://example.test/path')).toBe(true)
    expect(validPropertyValue('url', ' http://example.test')).toBe(false)
    expect(validPropertyValue('url', 'file:///tmp/example')).toBe(false)
    expect(validPropertyValue('hash', 'A'.repeat(64))).toBe(true)
    expect(validPropertyValue('hash', 'G'.repeat(64))).toBe(false)
    expect(validPropertyValue('port', 0)).toBe(true)
    expect(validPropertyValue('port', '0')).toBe(false)
    expect(validPropertyValue('port', 65536)).toBe(false)
    expect(validPropertyValue('number', Infinity)).toBe(false)
    expect(validPropertyValue('boolean', false)).toBe(true)
    expect(validPropertyValue('datetime', 0)).toBe(true)
    expect(validPropertyValue('datetime', Number.MAX_SAFE_INTEGER)).toBe(false)
    expect(validPropertyValue('evidenceRef', null)).toBe(true)
    expect(validPropertyValue('text', ['one'])).toBe(false)
  })

  it('validates structured Query values without coercing drafts', () => {
    expect(validPropertyValue('query', null)).toBe(true)
    expect(validPropertyValue('query', { language: 'AQL', customLanguage: '', text: 'FROM events' })).toBe(true)
    expect(validPropertyValue('query', { language: 'Other', customLanguage: 'XQL', text: 'dataset = xdr_data' })).toBe(true)
    expect(validPropertyValue('query', { language: 'Other', customLanguage: '', text: 'dataset = xdr_data' })).toBe(false)
    expect(validPropertyValue('query', { language: 'SPL', customLanguage: '', text: '   ' })).toBe(false)
    expect(validPropertyValue('query', { language: 'NOPE', customLanguage: '', text: 'query' })).toBe(false)
    expect(validPropertyValue('query', { language: 'KQL', customLanguage: '', text: 'x'.repeat(100001) })).toBe(false)
  })

  it('accepts native image blocks while retaining bounded document validation', () => {
    expect(() => validateDocuments({ analysis: [{ type: 'image', props: { url: 'attachment:image-1', caption: 'Screenshot' } }], roughWork: [{ type: 'paragraph', content: 'note' }] })).not.toThrow()
  })

  it('rejects duplicate and foreign case-owned MITRE mappings', () => {
    const mapping = { id: id(), caseId, eventId: id(), tacticId: 'TA0001', tacticName: 'Initial Access', techniqueId: 'T1566', techniqueName: 'Phishing', subtechnique: false, createdAt: now, updatedAt: now, revision: 0 }
    const record = { id: caseId, createdAt: now, updatedAt: now, name: 'Case', description: '', offenseReference: null, revision: 0, viewport: { x: 0, y: 0, zoom: 1 }, mitreMappings: [mapping] }
    expect(() => validateCase(record)).not.toThrow()
    expect(() => validateCase({ ...record, mitreMappings: [mapping, { ...mapping, id: id() }] })).toThrow()
    expect(() => validateCase({ ...record, mitreMappings: [{ ...mapping, caseId: id() }] })).toThrow()
  })

  it('rejects invalid role/type pairs, unsupported persisted fields and time ranges', () => {
    const node = createNode(caseId, position, { kind: 'manual', title: 'Alert' }, now, id)
    const property: PropertyInstance = {
      id: id(), definitionId: null, name: 'Observation', dataType: 'text',
      semanticRole: 'observation', value: 'Analyst note', ioc: null,
    }
    expect(() => validateNode({ ...node, properties: [{ ...property, dataType: 'boolean', value: false }] }))
      .toThrow('Invalid node')
    expect(() => validateNode({ ...node, properties: [{ ...property, ioc: { markedAt: now } }] }))
      .toThrow('Invalid IOC marker')
    expect(() => validateNode({ ...node, properties: [{ ...property, name: 'Hunt', dataType: 'query', semanticRole: 'attribute', value: { language: 'KQL', customLanguage: '', text: 'DeviceProcessEvents' }, ioc: { markedAt: now } }] }))
      .toThrow('Invalid IOC marker')
    expect(() => validateNode({ ...node, properties: [property, property] })).toThrow('Duplicate property ID')
    expect(() => validateNode({ ...node, selected: true })).toThrow('Invalid node')
    expect(() => validateNode({ ...node, eventTime: { kind: 'unknown', originalText: undefined } })).toThrow('Invalid node')
    const eventTime = { kind: 'approximate', utcMs: now, earliestUtcMs: now - 1, latestUtcMs: now + 1 }
    expect(() => validateNode({ ...node, eventTime })).not.toThrow()
    expect(() => validateNode({ ...node, eventTime: { ...eventTime, earliestUtcMs: now + 10 } })).toThrow('Invalid node')
  })

  it('uses fresh IDs and applies the template, copy and duplication rules', () => {
    const template: NodeTemplate = {
      id: id(), name: 'Authentication', description: '', eventType: 'Authentication',
      fields: [{ definitionId: id(), name: 'Username', dataType: 'username', semanticRole: 'entity' }],
      createdAt: now, updatedAt: now,
    }
    const fromTemplate = createNode(caseId, position, { kind: 'template', title: 'Alert', template }, now, id)
    expect(fromTemplate).toMatchObject({
      provenance: { kind: 'template', templateId: template.id }, eventTime: { kind: 'unknown' },
      significant: false, properties: [{ name: 'Username', value: null, ioc: null }],
    })
    const source = {
      ...fromTemplate,
      eventTime: { kind: 'exact' as const, utcMs: now - 10 },
      significant: true,
      properties: [{ ...fromTemplate.properties[0]!, value: 'synthetic-test', ioc: { markedAt: now } }],
    }
    const copy = createNode(caseId, position, { kind: 'copyStructure', source }, now, id)
    const duplicate = createNode(caseId, position, { kind: 'duplicate', source }, now, id)
    expect(copy).toMatchObject({
      title: 'Alert (copy)', provenance: { kind: 'copy', sourceNodeId: source.id },
      eventTime: { kind: 'unknown' }, significant: false, properties: [{ value: null, ioc: null }],
    })
    expect(duplicate).toMatchObject({
      title: source.title, eventTime: { kind: 'unknown' }, significant: false, properties: [{ value: 'synthetic-test', ioc: { markedAt: now } }],
    })
    expect(new Set([source, copy, duplicate].map(record => record.id)).size).toBe(3)
    expect(new Set([source, copy, duplicate].map(record => record.properties[0]?.id)).size).toBe(3)
    expect(() => createNode(id(), position, { kind: 'duplicate', source }, now, id)).toThrow('another case')
  })

  it('supports occurrence counts, ranges, unknown values and derived duration', () => {
    const node = createNode(caseId, position, { kind: 'manual', title: 'Repeated' }, now, id)
    const repeated = validateNode({ ...node, occurrenceCount: 150,
      eventTime: { kind: 'exact', utcMs: now }, lastOccurrenceTime: { kind: 'exact', utcMs: now + 330_000 } })
    expect(repeated.occurrenceCount).toBe(150)
    expect(occurrenceDuration(repeated)).toBe(330_000)
    expect(occurrenceDurationLabel(repeated)).toBe('0h 5m 30s')
    expect(validateNode({ ...node, occurrenceCount: null }).occurrenceCount).toBeNull()
    expect(occurrenceDuration(validateNode({ ...repeated, lastOccurrenceTime: { kind: 'unknown' } }))).toBeNull()
    expect(occurrenceDuration(validateNode({ ...repeated, eventTime: { kind: 'unknown' } }))).toBeNull()
    for (const count of [0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1, '2']) {
      expect(() => validateNode({ ...node, occurrenceCount: count })).toThrow('Invalid node')
    }
    expect(() => validateNode({ ...repeated, lastOccurrenceTime: { kind: 'exact', utcMs: now - 1 } }))
      .toThrow('Last occurrence cannot precede first occurrence')
    expect(validateNode({ ...repeated, lastOccurrenceTime: { kind: 'exact', utcMs: now } })).toBeTruthy()
  })

  it('normalizes older nodes without occurrence fields and resets duplicated history', () => {
    const node = createNode(caseId, position, { kind: 'manual', title: 'Legacy' }, now, id)
    const { occurrenceCount: _count, lastOccurrenceTime: _last, ...legacy } = node
    expect(validateNode(legacy).occurrenceCount).toBe(1)
    expect(validateNode(legacy).lastOccurrenceTime).toBeNull()
    const source = { ...node, occurrenceCount: 5, eventTime: { kind: 'exact' as const, utcMs: now }, lastOccurrenceTime: { kind: 'exact' as const, utcMs: now + 10 } }
    const duplicate = createNode(caseId, position, { kind: 'duplicate', source }, now, id)
    expect(duplicate).toMatchObject({ occurrenceCount: 1, eventTime: { kind: 'unknown' }, lastOccurrenceTime: null })
  })
})
