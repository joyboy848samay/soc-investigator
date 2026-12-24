import { describe, expect, it } from 'vitest'
import { groupMitrePickerTechniques } from '../../../src/features/canvas/mitrePickerTree'

const techniques = [
  { id: 'T1003', name: 'OS Credential Dumping', subtechnique: false, tactics: ['credential-access'] },
  { id: 'T1003.001', name: 'LSASS Memory', subtechnique: true, tactics: ['credential-access'] },
  { id: 'T1003.002', name: 'Security Account Manager', subtechnique: true, tactics: ['credential-access'] },
  { id: 'T1059', name: 'Command and Scripting Interpreter', subtechnique: false, tactics: ['execution'] },
]

describe('MITRE picker hierarchy', () => {
  it('nests independent sub-technique choices under their parent', () => {
    expect(groupMitrePickerTechniques(techniques, '')).toEqual([
      { parent: techniques[0], children: [techniques[1], techniques[2]] },
      { parent: techniques[3], children: [] },
    ])
  })

  it('keeps the parent visible as context when a search matches a sub-technique', () => {
    expect(groupMitrePickerTechniques(techniques, 'T1003.001')).toEqual([
      { parent: techniques[0], children: [techniques[1]] },
    ])
  })
})
