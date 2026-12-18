import { describe, expect, it } from 'vitest'
import { shouldOpenNodeEditor } from '../../src/features/canvas/selection'

describe('canvas selection clicks', () => {
  it('does not open an editor for modifier selection clicks', () => {
    expect(shouldOpenNodeEditor({ altKey: false, ctrlKey: true, metaKey: false, shiftKey: false })).toBe(false)
    expect(shouldOpenNodeEditor({ altKey: false, ctrlKey: false, metaKey: true, shiftKey: false })).toBe(false)
    expect(shouldOpenNodeEditor({ altKey: false, ctrlKey: false, metaKey: false, shiftKey: true })).toBe(false)
  })

  it('opens an editor for an ordinary node click', () => {
    expect(shouldOpenNodeEditor({ altKey: false, ctrlKey: false, metaKey: false, shiftKey: false })).toBe(true)
  })
})
