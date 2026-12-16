import { useEffect, useState } from 'react'
import type { Graph } from '../application/graph'
import type { Attachment } from '../domain/model'
import { Button, Dialog } from '../components/ui'

function FileRow({ graph, file }: { graph: Graph; file: Attachment }) {
  const [url, setUrl] = useState('')
  const [expanded, expand] = useState(false)
  const [error, setError] = useState('')
  const image = /^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(file.mediaType)
  useEffect(() => {
    if (!image) return
    let active = true
    let objectUrl = ''
    async function load() {
      const blob = await graph.readAttachment(file.id)
      if (active) {
        objectUrl = URL.createObjectURL(blob.slice(0, blob.size, file.mediaType))
        setUrl(objectUrl)
      }
    }
    void load().catch(() => { if (active) setError('Preview unavailable.') })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [graph, file.id, file.mediaType, image])
  return <article className="property">
    <strong>{file.filename}</strong><small> · {file.size.toLocaleString()} bytes</small>
    {url && <button className="attachment-preview" aria-label={'Enlarge ' + file.filename} onClick={() => expand(true)}><img src={url} alt={file.filename}/></button>}
    {expanded && <Dialog title={file.filename} busy={false} cancel={() => expand(false)}>
      <img className="attachment-full" src={url} alt={file.description || file.filename}/>
      <Button data-focus onClick={() => expand(false)}>Close</Button>
    </Dialog>}
    {file.description && <p>{file.description}</p>}
    <div className="editor-row"><Button onClick={() => {
      const text = window.prompt('Attachment description', file.description)
      if (text !== null) graph.changeAttachment(file.id, text)
    }}>{file.description ? 'Edit description' : 'Add description'}</Button>
    <Button onClick={async () => {
      try {
        const blob = await graph.readAttachment(file.id)
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob.slice(0, blob.size, 'application/octet-stream'))
        link.download = file.filename
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      } catch { setError('Could not read this file from local storage.') }
    }}>Download</Button>
    <Button onClick={() => { if (window.confirm('Remove ' + file.filename + '?')) graph.changeAttachment(file.id) }}>Remove</Button></div>
    {error && <p role="alert">{error}</p>}
  </article>
}

export function Attachments({ graph, nodeId, files, pending }: {
  graph: Graph; nodeId: string | null; files: Attachment[]; pending: boolean
}) {
  const [error, setError] = useState('')
  function attach(items: FileList) {
    setError('')
    try { for (const file of items) if (!graph.attach(nodeId, file)) throw new Error('Finish the pending operation and try again.') }
    catch (reason) { setError((reason as Error).message) }
  }
  return <section onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
    onDrop={e => { e.preventDefault(); e.stopPropagation(); attach(e.dataTransfer.files) }}>
    <label className="attachment-drop">Choose files or drop them here · 8 MiB per file
      <input type="file" multiple onChange={e => { if (e.target.files) attach(e.target.files); e.target.value = '' }}/></label>
    {error && <p role="alert">{error}</p>}
    {files.filter(f => f.nodeId === nodeId).map(file => pending
      ? <p key={file.id}>{file.filename} · Saving…</p> : <FileRow key={file.id} file={file} graph={graph}/>)}
  </section>
}
