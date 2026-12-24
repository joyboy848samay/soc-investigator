import type { DataType, EvidenceReference, InvestigationNode, PropertyInstance, StandaloneIndicator } from './model'

export function normalizeIndicatorValue(type: DataType, value: string) {
  if (type === 'ip' && value.includes(':')) {
    try { return new URL('http://[' + value + ']/').hostname }
    catch { return value }
  }
  if (type === 'hostname') return value.toLowerCase().replace(/\.$/, '')
  if (type === 'hash') return value.toLowerCase()
  return value
}

interface Source {
  node: InvestigationNode
  field: PropertyInstance
  value: string
}

export interface IndicatorGroup {
  key: string
  dataType: DataType
  value: string
  events: Source[]
  standalone: StandaloneIndicator[]
}

export function indicatorGroups(caseId: string, nodes: InvestigationNode[], standalone: StandaloneIndicator[] = []): IndicatorGroup[] {
  const groups = new Map<string, IndicatorGroup>()
  function group(dataType: DataType, value: string) {
    const key = `${dataType}:${normalizeIndicatorValue(dataType, value)}`
    let result = groups.get(key)
    if (!result) {
      result = { key, dataType, value, events: [], standalone: [] }
      groups.set(key, result)
    }
    return result
  }

  for (const node of nodes) {
    if (node.caseId !== caseId) continue
    for (const field of node.properties) {
      if (field.ioc && typeof field.value === 'string' && field.value.trim()) {
        group(field.dataType, field.value).events.push({ node, field, value: field.value })
      }
    }
  }
  for (const item of standalone) {
    if (item.caseId === caseId) group(item.dataType, item.value).standalone.push(item)
  }
  return [...groups.values()]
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
        const key = dataType + ':' + normalizeIndicatorValue(dataType, value)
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
