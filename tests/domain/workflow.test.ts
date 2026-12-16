import { expect, it } from 'vitest'
import { extractFields, insertExtracted } from '../../src/domain/extraction'
import { createNode } from '../../src/domain/nodeFactory'
import { parseTimestamp } from '../../src/domain/time'

it('normalizes SIEM timestamps and retains input and zone', () => {
  for (const [input, zone] of [
    ['2026-05-14 09:14:00','UTC'], ['2026-05-14T09:14:00Z',''],
    ['2026-05-14T14:44:00+05:30',''], ['May 14, 2026 09:14:00','UTC'],
  ] as const) {
    expect(parseTimestamp(input, zone)).toMatchObject({ originalText: input, utcMs: Date.UTC(2026,4,14,9,14) })
  }
  expect(parseTimestamp('2026-05-14 09:14:00.012', '-04:00').utcMs).toBe(Date.UTC(2026,4,14,13,14,0,12))
  expect(parseTimestamp('2026-05-14 09:14:00', 'local').utcMs).toBe(new Date(2026,4,14,9,14).getTime())
})
it('rejects ambiguous dates, missing zones, invalid dates and offsets', () => {
  for (const input of ['05/06/2026 06:00Z','2026-05-14 09:14','2026-02-30 05:00Z','2026-05-14 09:14+04:60']) {
    expect(() => parseTimestamp(input, '')).toThrow()
  }
})
it('previews nested JSON and key-value logs; requires explicit conflict resolution', () => {
  const rows = extractFields('{"actor":{"user":"LAB"},"count":0,"ok":false}')
  expect(rows.map(r => r.name)).toEqual(['actor.user','count','ok'])
  expect(extractFields('message="sign in" id=003\nSource IP: 192.0.2.1').map(r => r.raw)).toEqual(['sign in','003','192.0.2.1'])
  expect(() => extractFields('host=workstation unparsed tail')).toThrow()
  const uuid = () => crypto.randomUUID()
  const node = createNode(uuid(), { x: 0, y: 0 }, { kind: 'manual', title: 'Sign in' }, 1, uuid)
  const definition = { id: uuid(), name: 'Actor.User', dataType: 'text' as const, semanticRole: 'entity' as const, createdAt: 1, updatedAt: 1 }
  node.properties = insertExtracted(node, rows, [definition])
  expect(node.properties.map(p => p.value)).toEqual(['LAB',0,false])
  expect(node.properties[0]).toMatchObject({ definitionId: definition.id, ioc: null })
  expect(() => insertExtracted(node, rows, [])).toThrow('Rename or deselect')
  expect(insertExtracted(node, [{ ...rows[0]!, name: 'Second actor' }], [])).toHaveLength(4)
})
it('duplicates ordinary values and flags independently while clearing time, payloads and notes', () => {
  const uuid = () => crypto.randomUUID()
  const node = createNode(uuid(), { x: 0, y: 0 }, { kind: 'manual', title: 'Event' }, 1, uuid)
  const field = { id: uuid(), definitionId: null, name: 'Host', value: 'server', ioc: { markedAt: 1 }, semanticRole: 'entity' as const, dataType: 'hostname' as const }
  node.properties = [field, { ...field, id: uuid(), ioc: null, dataType: 'longText', rawPayload: true },
    { ...field, id: uuid(), ioc: null, dataType: 'datetime', value: 123 }, { ...field, id: uuid(), ioc: null, dataType: 'text', semanticRole: 'observation' }]
  const copy = createNode(node.caseId, node.position, { kind: 'duplicate', source: node }, 2, uuid)
  expect(copy.properties.map(p => p.value)).toEqual(['server',null,null,null])
  expect(copy.properties[0]!.ioc).toEqual(field.ioc)
  expect(copy.properties[0]!.ioc).not.toBe(field.ioc)
})
