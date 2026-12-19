import type { QueryLibraryRecord } from '../domain/model'

export function newQueryLibraryRecord(): QueryLibraryRecord {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    revision: 0,
    name: '',
    query: { language: 'AQL', customLanguage: '', text: '' },
    description: '',
    category: 'Detection',
    tags: [],
  }
}
