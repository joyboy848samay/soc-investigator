export interface MitrePickerTechnique {
  id: string
  name: string
  subtechnique: boolean
  tactics: string[]
}

export interface MitrePickerGroup {
  parent: MitrePickerTechnique
  children: MitrePickerTechnique[]
}

export function groupMitrePickerTechniques(techniques: MitrePickerTechnique[], query: string): MitrePickerGroup[] {
  const term = query.trim().toLocaleLowerCase()
  const byId = new Map(techniques.map(technique => [technique.id, technique]))
  const matches = techniques.filter(technique => !term || `${technique.id} ${technique.name}`.toLocaleLowerCase().includes(term))
  const roots = new Set(matches.map(technique => technique.subtechnique ? technique.id.split('.')[0]! : technique.id))
  return [...roots].flatMap(rootId => {
    const parent = byId.get(rootId)
    if (!parent) return []
    const children = techniques.filter(technique => technique.subtechnique && technique.id.startsWith(`${rootId}.`) && (!term || matches.some(match => match.id === technique.id)))
      .sort((left, right) => left.id.localeCompare(right.id, undefined, { numeric: true }))
    return [{ parent, children }]
  }).sort((left, right) => left.parent.id.localeCompare(right.parent.id, undefined, { numeric: true }))
}
