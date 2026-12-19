import { propertyValueText, type DataType, type InvestigationNode, type PropertyInstance, type PropertyValue } from '../../domain/model'
import { requireValid, validPropertyValue } from '../../domain/validation'

export function inputValue(type: DataType, value: PropertyValue) {
  if (value === null) return ''
  if (type === 'datetime' && typeof value === 'number') return new Date(value).toISOString().slice(0, -1)
  return propertyValueText(value)
}

export function parseValue(type: DataType, raw: string): PropertyValue {
  if (raw === '') return null
  if (type === 'query') throw new Error('Use the query editor')
  let value: PropertyValue = raw
  if (type === 'number' || type === 'port') {
    requireValid(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw), 'Enter a number')
    value = Number(raw)
  }
  if (type === 'boolean') {
    requireValid(raw === 'true' || raw === 'false', 'Select true or false')
    value = raw === 'true'
  }
  if (type === 'datetime') value = Date.parse(raw + 'Z')
  requireValid(validPropertyValue(type, value), 'Invalid ' + type + ' value')
  return value
}

export function suggestionCounts(nodes: InvestigationNode[], field: PropertyInstance, caseId: string) {
  const result = new Map<string, number>()
  if (field.semanticRole === 'observation' || ['longText', 'boolean', 'datetime', 'evidenceRef', 'query'].includes(field.dataType)) return result
  const sensitive = /password|passphrase|secret|token|credential|api[ _-]?key|private[ _-]?key/i
  if (sensitive.test(field.name)) return result
  for (const node of nodes) {
    if (node.caseId !== caseId) continue
    for (const source of node.properties) {
      if (source.id === field.id || source.dataType !== field.dataType || source.semanticRole !== field.semanticRole
        || source.value === null || sensitive.test(source.name)) continue
      const sameDefinition = field.definitionId && source.definitionId === field.definitionId
      if (!sameDefinition && source.name.trim().toLowerCase() !== field.name.trim().toLowerCase()) continue
      const value = String(source.value)
      if (value.trim() && !sensitive.test(value)) result.set(value, (result.get(value) ?? 0) + 1)
    }
  }
  return result
}

export function suggestions(nodes: InvestigationNode[], field: PropertyInstance) {
  return nodes.length ? [...suggestionCounts(nodes, field, nodes[0].caseId).keys()] : []
}

export function eventTimeLabel(node: InvestigationNode) {
  const time = node.eventTime
  return time.kind === 'unknown' ? 'Time unknown'
    : (time.kind === 'approximate' ? '≈ ' : '') + new Date(time.utcMs).toISOString().replace('T', ' ').replace(/\.000Z$/, ' UTC')
}

export function occurrenceDuration(node: InvestigationNode) {
  if (node.eventTime.kind === 'unknown' || !node.lastOccurrenceTime || node.lastOccurrenceTime.kind === 'unknown') return null
  return node.lastOccurrenceTime.utcMs - node.eventTime.utcMs
}

export function occurrenceDurationLabel(node: InvestigationNode) {
  const duration = occurrenceDuration(node)
  if (duration === null) return null
  const seconds = Math.floor(duration / 1000)
  return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m ${seconds % 60}s`
}

export function occurrenceRangeLabel(node: InvestigationNode) {
  if (node.occurrenceCount === 1) return eventTimeLabel(node)
  const end = node.lastOccurrenceTime && node.lastOccurrenceTime.kind !== 'unknown'
    ? eventTimeLabel({ ...node, eventTime: node.lastOccurrenceTime }) : 'Last occurrence unknown'
  return `${eventTimeLabel(node)} – ${end}`
}

