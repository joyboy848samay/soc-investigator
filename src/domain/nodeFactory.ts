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
    title: 'title' in creation ? creation.title : `${creation.source.title} (copy)`,
    eventType: source?.eventType ?? template?.eventType ?? null,
    properties: fields.map(({ definitionId, name, dataType, semanticRole }, index) => ({
      id: newId(), definitionId, name, dataType, semanticRole,
      value: duplicate ? creation.source.properties[index].value : null,
      ioc: null,
    })),
    position: { ...position },
    eventTime: creation.kind === 'duplicate' ? { ...creation.source.eventTime } : { kind: 'unknown' },
    significant: false,
    provenance: source ? { kind: 'copy', sourceNodeId: source.id }
      : template ? { kind: 'template', templateId: template.id } : { kind: 'manual' },
    createdAt: now,
    updatedAt: now,
  })
}

export function templateFields(node: InvestigationNode): FieldSnapshot[] {
  return node.properties.map(({ name, definitionId, dataType, semanticRole }) =>
    ({ name, definitionId, dataType, semanticRole }))
}
