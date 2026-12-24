import type { InvestigationDocumentBlock } from '../../domain/model'

/** Removes undefined BlockNote props before the document crosses the JSON persistence boundary. */
export function serializeDocumentBlocks(value: InvestigationDocumentBlock[]): InvestigationDocumentBlock[] {
  const json = JSON.stringify(value)
  if (json === undefined) throw new Error('The document cannot be serialized.')
  return JSON.parse(json) as InvestigationDocumentBlock[]
}
