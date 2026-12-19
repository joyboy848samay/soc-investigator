import { useCallback, useEffect, useRef, useState } from 'react'
import { BlockNoteSchema, defaultBlockSpecs, type PartialBlock } from '@blocknote/core'
import { BlockNoteView } from '@blocknote/mantine'
import { useCreateBlockNote } from '@blocknote/react'
import type { Graph } from '../../application/graph'
import type { InvestigationDocumentBlock, InvestigationDocuments } from '../../domain/model'
import { validateDocuments } from '../../domain/validation'
import type { DocumentKind } from './types'
import '@blocknote/core/fonts/inter.css'
import '@blocknote/mantine/style.css'

const safeBlockSpecs = {
  paragraph: defaultBlockSpecs.paragraph,
  heading: defaultBlockSpecs.heading,
  bulletListItem: defaultBlockSpecs.bulletListItem,
  numberedListItem: defaultBlockSpecs.numberedListItem,
  checkListItem: defaultBlockSpecs.checkListItem,
  quote: defaultBlockSpecs.quote,
  codeBlock: defaultBlockSpecs.codeBlock,
  table: defaultBlockSpecs.table,
  toggleListItem: defaultBlockSpecs.toggleListItem,
}
const schema = BlockNoteSchema.create({ blockSpecs: safeBlockSpecs })

interface Props {
  graph: Graph
  documents: InvestigationDocuments
  kind: DocumentKind
}

export function BlockNoteEditor({ graph, documents, kind }: Props) {
  const initial = documents[kind] as PartialBlock[]
  const editor = useCreateBlockNote({ schema, initialContent: initial })
  const pending = useRef<InvestigationDocuments | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef(documents)
  const [saveError, setSaveError] = useState<string>()

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = undefined
    const next = pending.current
    pending.current = undefined
    if (!next) return
    try {
      validateDocuments(next)
      if (!graph.documents(next)) throw new Error('The document could not be queued for saving.')
      setSaveError(undefined)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The document could not be saved.')
    }
  }, [graph])

  useEffect(() => () => flush(), [flush])

  const onChange = useCallback(() => {
    const next = { ...latest.current, [kind]: editor.document as InvestigationDocumentBlock[] }
    latest.current = next
    pending.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, 450)
  }, [editor, flush, kind])

  return <div className="analysis-editor-shell">
    <BlockNoteView editor={editor} theme="light" onChange={onChange} />
    <div className="analysis-editor-footer">
      <span>{saveError ? <span role="alert">{saveError} Your draft remains in the editor.</span> : 'Saved through the local workspace'}</span>
      <span>Native editor history · type / for commands · Cmd/Ctrl+Z to undo</span>
    </div>
  </div>
}
