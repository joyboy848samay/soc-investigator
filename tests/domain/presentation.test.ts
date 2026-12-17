import { describe, expect, it } from 'vitest'
import { createNode } from '../../src/domain/nodeFactory'
import { encodeBackup, parseBackup, type WorkspaceData } from '../../src/domain/backup'
import { validatePresentation } from '../../src/domain/validation'

const id = () => crypto.randomUUID()
function fixture(): { data: WorkspaceData; presentation: NonNullable<WorkspaceData['presentationSelections']>[number] } {
  const caseId = id(); const node = createNode(caseId, { x: 0, y: 0 }, { kind: 'manual', title: 'Event' }, 1, id)
  const property = { id: id(), definitionId: null, name: 'IP', dataType: 'ip' as const, semanticRole: 'attribute' as const, value: '192.0.2.1', ioc: null }
  const observation = { id: id(), definitionId: null, name: 'Observation', dataType: 'text' as const, semanticRole: 'observation' as const, value: 'note', ioc: null }
  node.properties = [property, observation]
  const presentation = { id: caseId, caseId, timelineNodeIds: [node.id], eventDetails: [{ nodeId: node.id, propertyIds: [property.id], observationIds: [observation.id] }], createdAt: 1, updatedAt: 1 }
  return { data: { cases: [{ ...{ id: caseId, createdAt: 1, updatedAt: 1 }, name: 'Case', description: '', offenseReference: null, revision: 0, viewport: { x: 0, y: 0, zoom: 1 } }], nodes: [node], relationships: [], evidenceReferences: [], propertyDefinitions: [], nodeTemplates: [], presentationSelections: [presentation] }, presentation }
}

describe('presentation selection foundation', () => {
  it('validates independent event, property and observation references', () => {
    const { data, presentation } = fixture()
    expect(validatePresentation(presentation, data.nodes)).toEqual(presentation)
    expect(() => validatePresentation({ ...presentation, caseId: id() }, data.nodes)).toThrow()
    expect(() => validatePresentation({ ...presentation, eventDetails: [{ ...presentation.eventDetails[0]!, observationIds: [presentation.eventDetails[0]!.propertyIds[0]!] }] }, data.nodes)).toThrow()
  })
  it('round-trips selections and accepts older backups without them', () => {
    const { data } = fixture()
    expect(parseBackup(encodeBackup(data)).presentationSelections).toEqual(data.presentationSelections)
    const older = JSON.parse(encodeBackup(data))
    delete older.data.presentationSelections
    delete older.data.attachments
    delete older.data.eventTypes
    older.formatVersion = older.databaseSchemaVersion = 1
    expect(parseBackup(JSON.stringify(older)).presentationSelections).toBeUndefined()
  })

  it('rejects orphan and duplicate presentation records before restore', () => {
    const { data } = fixture()
    const backup = JSON.parse(encodeBackup(data))
    backup.data.presentationSelections.push({ ...backup.data.presentationSelections[0], id: id(), caseId: id() })
    expect(() => parseBackup(JSON.stringify(backup))).toThrow('Invalid presentation case ownership')
    const duplicate = JSON.parse(encodeBackup(data))
    duplicate.data.presentationSelections.push({ ...duplicate.data.presentationSelections[0] })
    expect(() => parseBackup(JSON.stringify(duplicate))).toThrow('Duplicate presentation selection')
  })
})
