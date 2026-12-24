import type { PropertyDefinition } from '../../domain/model'

export function filterLibraryFields(definitions: PropertyDefinition[], query: string) {
  const term = query.trim().toLocaleLowerCase()
  return definitions.filter(definition => definition.dataType !== 'evidenceRef'
    && (!term || `${definition.name} ${definition.dataType}`.toLocaleLowerCase().includes(term)))
}
