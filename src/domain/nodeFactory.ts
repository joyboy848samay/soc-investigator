import type { FieldSnapshot, InvestigationNode, NodeTemplate, Position } from './model'
import { requireValid, validateNode } from './validation'

type NodeCreation =
  | { kind: 'manual'; title: string }
  | { kind: 'template'; title: string; template: NodeTemplate }
  | { kind: 'copyStructure' | 'duplicate'; source: InvestigationNode }

export function createNode(
  caseId: string,
  position: Position,
  creation: NodeCreation,
  now: number,
  newId: () => string,
): InvestigationNode {
  const source = 'source' in creation ? creation.source : undefined
  const template = 'template' in creation ? creation.template : undefined
  requireValid(!source || source.caseId === caseId, 'Cannot copy a node from another case')

  const fields: FieldSnapshot[] = source?.properties ?? template?.fields ?? []
  const duplicate = creation.kind === 'duplicate'

  return validateNode({
    id: newId(),
    caseId,
    title: 'title' in creation ? creation.title : duplicate ? creation.source.title : `${creation.source.title} (copy)`,
    eventType: source?.eventType ?? template?.eventType ?? null,
    properties: fields.map(({ definitionId, name, dataType, semanticRole, rawPayload }, index) => {
      const original = source?.properties[index]
      const retain = duplicate && original && semanticRole !== 'observation' && semanticRole !== 'evidence'
        && dataType !== 'datetime' && !original.rawPayload
      return {
        id: newId(), definitionId, name, dataType, semanticRole,
        ...(rawPayload ? { rawPayload: true } : {}),
        value: retain ? (original.value && typeof original.value === 'object' ? { ...original.value } : original.value) : null,
        ioc: retain && original.ioc ? { ...original.ioc } : null,
      }
    }),
    position: { ...position },
    eventTime: { kind: 'unknown' },
    occurrenceCount: 1,
    lastOccurrenceTime: null,
    significant: false,
    provenance: source ? { kind: 'copy', sourceNodeId: source.id }
      : template ? { kind: 'template', templateId: template.id } : { kind: 'manual' },
    createdAt: now,
    updatedAt: now,
  })
}

export function templateFields(node: InvestigationNode): FieldSnapshot[] {
  return node.properties.map(({ name, definitionId, dataType, semanticRole, rawPayload }) =>
    ({ name, definitionId, dataType, semanticRole, ...(rawPayload ? { rawPayload } : {}) }))
}
