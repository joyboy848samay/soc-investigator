import { describe, expect, it } from 'vitest'
import type { NodeTemplate, PropertyInstance } from '../../src/domain/model'
import { createNode } from '../../src/domain/nodeFactory'
import { validPropertyValue, validateNode } from '../../src/domain/validation'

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
})
