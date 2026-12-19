import type { DataType, InvestigationNode, PropertyDefinition, PropertyInstance } from './model'
import { parseTimestamp } from './time'
import { validPropertyValue, requireValid } from './validation'

export interface Candidate { name: string; raw: string; dataType: DataType }
const normalize = (name: string) => name.trim().toLowerCase()

export function extractFields(payload: string): Candidate[] {
  requireValid(payload.length <= 100000, 'Payload exceeds 100,000 characters')
  const fields: Candidate[] = []
  function add(name: string, value: unknown) {
    requireValid(fields.length < 1000, 'Payload exceeds 1,000 fields')
    if (name && value != null) fields.push({ name, raw: String(value), dataType:
      typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number' : 'text' })
  }
  const text = payload.trim()
  if (/^[[{]/.test(text)) {
    function walk(value: unknown, name: string, depth: number) {
      requireValid(depth <= 32, 'Payload nesting exceeds 32 levels')
      if (value && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) walk(child, name ? name + '.' + key : key, depth + 1)
      } else add(name, value)
    }
    walk(JSON.parse(text), '', 0)
  } else if (text.startsWith('<')) {
    requireValid(!/<!DOCTYPE|<!ENTITY/i.test(text), 'XML declarations for entities or document types are unsupported')
    const xml = new DOMParser().parseFromString(text, 'application/xml')
    requireValid(!xml.querySelector('parsererror'), 'Invalid XML')
    function walk(el: Element, path: string, depth: number) {
      requireValid(depth <= 32, 'XML nesting exceeds 32 levels')
      for (const attr of el.attributes) add(path + '.@' + attr.name, attr.value)
      if (!el.children.length) add(el.getAttribute('Name') || path, el.textContent)
      for (const child of el.children) walk(child, path + '.' + child.tagName, depth + 1)
    }
    walk(xml.documentElement, xml.documentElement.tagName, 0)
  } else {
    for (const line of text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)) {
      const colon = /^([\w .-]+):\s+(.+)$/.exec(line)
      if (colon) { add(colon[1]!, colon[2]); continue }
      const token = /([\w.-]+)\s*=\s*("(?:\\.|[^"\\])*"|[^\s"]+)(?:\s+|$)/gy
      let position = 0
      while (position < line.length) {
        const match = token.exec(line)
        requireValid(match, 'Expected JSON, XML, name: value lines or key=value fields. Quote values containing spaces.')
        add(match[1]!, match[2]!.startsWith('"') ? JSON.parse(match[2]!) : match[2])
        position = token.lastIndex
      }
    }
  }
  requireValid(fields.length, 'No scalar fields found in this payload')
  return fields
}

export function insertExtracted(node: InvestigationNode, rows: Candidate[], definitions: PropertyDefinition[]) {
  const names = new Set(node.properties.map(field => normalize(field.name)))
  const additions: PropertyInstance[] = rows.map(row => {
    const name = row.name.trim()
    requireValid(name && !names.has(normalize(name)), 'Rename or deselect conflicting field: ' + name)
    names.add(normalize(name))
    let value: string | number | boolean = row.raw
    if (row.dataType === 'number' || row.dataType === 'port') {
      requireValid(row.raw.trim(), 'Empty number')
      value = Number(row.raw)
    }
    if (row.dataType === 'boolean') {
      requireValid(/^(true|false)$/.test(row.raw), 'Expected true or false for ' + name)
      value = row.raw === 'true'
    }
    const time = row.dataType === 'datetime' ? parseTimestamp(row.raw, '') : undefined
    if (time) value = time.utcMs
    requireValid(row.dataType !== 'evidenceRef' && row.dataType !== 'query' && validPropertyValue(row.dataType, value), 'Invalid ' + row.dataType + ' for ' + name)
    const def = definitions.find(d => normalize(d.name) === normalize(name) && d.dataType === row.dataType)
    return { id: crypto.randomUUID(), name, definitionId: def?.id ?? null, dataType: row.dataType,
      semanticRole: def?.semanticRole ?? 'attribute', value, ioc: null,
      ...(time ? { timeSource: { originalText: time.originalText, sourceZone: time.sourceZone } } : {}) }
  })
  return [...node.properties, ...additions]
}
