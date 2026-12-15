import type { DataType, InvestigationNode, PropertyInstance, PropertyValue } from '../../domain/model'
import { requireValid, validPropertyValue } from '../../domain/validation'

export function inputValue(type: DataType, value: PropertyValue) {
  if (value === null) return ''
  if (type === 'datetime' && typeof value === 'number') return new Date(value).toISOString().slice(0, -1)
  return String(value)
}

export function parseValue(type: DataType, raw: string): PropertyValue {
  if (raw === '') return null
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

export function suggestions(nodes: InvestigationNode[], field: PropertyInstance) {
  const result = new Set<string>()
  if (field.semanticRole === 'observation' || ['longText', 'boolean', 'datetime', 'evidenceRef'].includes(field.dataType)) return []
  const sensitive = /password|passphrase|secret|token|credential|api[ _-]?key|private[ _-]?key/i
  if (sensitive.test(field.name)) return []
  for (const node of nodes) {
    for (const source of node.properties) {
      if (source.id === field.id || source.dataType !== field.dataType || source.semanticRole !== field.semanticRole
        || source.value === null || sensitive.test(source.name)) continue
      const sameDefinition = field.definitionId && source.definitionId === field.definitionId
      if (!sameDefinition && source.name.trim().toLowerCase() !== field.name.trim().toLowerCase()) continue
      const value = String(source.value)
      if (value.trim()) result.add(value)
    }
  }
  return [...result]
}

export function eventTimeLabel(node: InvestigationNode) {
  const time = node.eventTime
  return time.kind === 'unknown' ? 'Time unknown'
    : (time.kind === 'approximate' ? '≈ ' : '') + new Date(time.utcMs).toISOString().replace('T', ' ').replace(/\.000Z$/, ' UTC')
}

