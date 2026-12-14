import { describe, it, expect } from 'vitest'
import Dexie from 'dexie'

describe('Database environment', () => {
  it('stores and retrieves a case', async () => {
    const db = new Dexie('environment-test')

    db.version(1).stores({
      cases: 'id,name',
    })

    try {
      await db.table('cases').put({
        id: 'case-001',
        name: 'Test Investigation',
      })

      const result = await db.table('cases').get('case-001')

      expect(result?.name).toBe('Test Investigation')
    } finally {
      await db.delete()
    }
  })
})
