import { propertyValueText, type InvestigationNode, type PropertyInstance } from './model'

export interface Match { node: InvestigationNode; fields: PropertyInstance[]; reasons: string[] }
function searchable(field: PropertyInstance) {
  if (field.dataType === 'query' && field.value && typeof field.value === 'object') {
    return [field.name, field.value.language, field.value.customLanguage, field.value.text].join(' ')
  }
  return [field.name, propertyValueText(field.value)].join(' ')
}
export function searchNodes(nodes: InvestigationNode[], query: string, caseId: string) {
  const term = query.trim().toLowerCase()
  if (!term) return []
  return nodes.filter(node => node.caseId === caseId).flatMap(node => {
    const fields = node.properties.filter(field => searchable(field).toLowerCase().includes(term))
    const reasons = [...fields.map(field => field.name), ...(node.title.toLowerCase().includes(term) ? ['Event name'] : []), ...(node.eventType?.toLowerCase().includes(term) ? ['Event type'] : [])]
    return reasons.length ? [{ node, fields, reasons }] : []
  })
}

export function pivotNodes(nodes: InvestigationNode[], value: string, caseId: string) {
  const target = value.trim().toLowerCase()
  if (!target) return []
  return nodes.filter(node => node.caseId === caseId).flatMap(node => {
    const fields = node.properties.filter(field => field.dataType !== 'query' && propertyValueText(field.value).trim() && propertyValueText(field.value).trim().toLowerCase() === target)
    return fields.length ? [{ node, fields, reasons: fields.map(field => field.name) }] : []
  })
}
