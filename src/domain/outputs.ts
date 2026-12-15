import type { InvestigationNode, PropertyInstance, EvidenceReference } from './model'

function normalized(type: PropertyInstance['dataType'], value: string) {
  if (type === 'ip' && value.includes(':')) return new URL('http://[' + value + ']/').hostname
  if (type === 'hostname') return value.toLowerCase().replace(/\.$/, '')
  if (type === 'hash') return value.toLowerCase()
  return value
}

interface Source {
  node: InvestigationNode
  field: PropertyInstance
  value: string
}

export function outputs(caseId: string, nodes: InvestigationNode[], references: EvidenceReference[]) {
  const groups = new Map<string, Source[]>()
  const observations: Source[] = []
  const significant: InvestigationNode[] = []
  const links = new Map<string, Set<InvestigationNode>>()
  for (const node of nodes) {
    if (node.caseId !== caseId) continue
    if (node.significant) significant.push(node)
    for (const field of node.properties) {
      const { value, dataType } = field
      if (typeof value !== 'string' || !value.trim()) continue
      const source = { node, field, value }
      if (field.ioc) {
        const key = dataType + ':' + normalized(dataType, value)
        const group = groups.get(key) ?? []
        group.push(source)
        groups.set(key, group)
      }
      if (field.semanticRole === 'observation') observations.push(source)
      if (dataType === 'evidenceRef') {
        const sources = links.get(value) ?? new Set()
        sources.add(node)
        links.set(value, sources)
      }
    }
  }
  const evidence = references.filter(item => item.caseId === caseId)
    .map(reference => ({ reference, sources: Array.from(links.get(reference.id) ?? []) }))
  return { indicators: [...groups.values()], observations, significant, evidence }
}
