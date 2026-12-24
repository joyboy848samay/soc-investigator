import { describe, expect, it } from 'vitest'
import { filterLibraryFields } from '../../../src/features/canvas/libraryFieldSearch'
import type { PropertyDefinition } from '../../../src/domain/model'

const definitions: PropertyDefinition[] = [
  { id: 'query', name: 'Endpoint hunt', dataType: 'query', semanticRole: 'attribute', createdAt: 0, updatedAt: 0 },
  { id: 'ip', name: 'Source address', dataType: 'ip', semanticRole: 'attribute', createdAt: 0, updatedAt: 0 },
  { id: 'evidence', name: 'Packet capture', dataType: 'evidenceRef', semanticRole: 'evidence', createdAt: 0, updatedAt: 0 },
]

describe('library field search', () => {
  it('searches names and data types without offering evidence-only fields', () => {
    expect(filterLibraryFields(definitions, 'query').map(item => item.id)).toEqual(['query'])
    expect(filterLibraryFields(definitions, 'address').map(item => item.id)).toEqual(['ip'])
    expect(filterLibraryFields(definitions, '').map(item => item.id)).toEqual(['query', 'ip'])
  })
})
