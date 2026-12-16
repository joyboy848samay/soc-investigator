import type { InvestigationNode, PropertyInstance } from './model'

export interface Match { node: InvestigationNode; fields: PropertyInstance[]; reasons: string[] }
function text(value: unknown) { return value === null || value === undefined ? '' : String(value) }
export function searchNodes(nodes: InvestigationNode[], query: string, caseId: string) {
  const term = query.trim().toLowerCase()
  if (!term) return []
  return nodes.filter(node => node.caseId === caseId).flatMap(node => {
    const fields = node.properties.filter(field => text(field.name).toLowerCase().includes(term) || text(field.value).toLowerCase().includes(term))
    const reasons = [...fields.map(field => field.name), ...(node.title.toLowerCase().includes(term) ? ['Event name'] : []), ...(node.eventType?.toLowerCase().includes(term) ? ['Event type'] : [])]
    return reasons.length ? [{ node, fields, reasons }] : []
  })
}

export function pivotNodes(nodes: InvestigationNode[], value: string, caseId: string) {
  const target = value.trim().toLowerCase()
  if (!target) return []
  return nodes.filter(node => node.caseId === caseId).flatMap(node => {
    const fields = node.properties.filter(field => text(field.value).trim() && text(field.value).trim().toLowerCase() === target)
    return fields.length ? [{ node, fields, reasons: fields.map(field => field.name) }] : []
  })
}
