import { useState } from 'react'
import { useStore } from 'zustand'
import { Download, FileUp } from 'lucide-react'
import { workspace } from '../app/bootstrap'
import { Button, Dialog } from '../components/ui'
import { parseBackup } from '../domain/backup'
import { downloadBackup, readLocalFile } from '../platform/files'

export function Backup() {
  const { phase, error } = useStore(workspace.store)
  const [preview, setPreview] = useState<{ json: string; cases: number; nodes: number; queries: number; name: string }>()
  const [failure, setFailure] = useState('')
  const [reading, setReading] = useState(false)
  const busy = reading || phase === 'exporting' || phase === 'saving'
  async function download() {
    setFailure('')
    try { downloadBackup(await workspace.exportBackup()) }
    catch (reason) { setFailure(reason instanceof Error ? reason.message : 'Could not export workspace.') }
  }
  function cancel() {
    workspace.dismissError()
    setPreview(undefined)
    setFailure('')
  }
  const backup = <Button disabled={busy} onClick={download}><Download />Export workspace</Button>
  return <div className="page"><div className="page-inner">
    <header className="page-head"><div><h1>Backup and settings</h1>
      <p>Keep a portable copy of this local workspace.</p></div></header>
    <section className="note">
      <h3>Export workspace</h3>
      <p>Download all cases, events, relationships, attachments, custom event types, legacy references, property definitions, templates and global Query Library records as plaintext JSON.
        Keep the file secure. Clearing browser data or removing the extension can erase your local workspace.</p>
      {backup}
    </section>
    <section className="note">
      <h3>Restore workspace</h3>
      <p>Choose a backup to validate it locally before replacing all workspace data.</p>
      <label className="button primary"><FileUp />{reading ? 'Checking file…' : 'Choose backup'}
        <input type="file" className="sr-only" accept=".json,application/json" disabled={busy} onChange={async event => {
          const file = event.target.files?.[0]
          if (!file) return
          event.target.value = ''
          setReading(true)
          setFailure('')
          try {
            const json = await readLocalFile(file)
            const data = parseBackup(json)
            setPreview({ json, name: file.name, cases: data.cases.length, nodes: data.nodes.length, queries: data.queryLibrary?.length ?? 0 })
          } catch (reason) {
            setFailure(reason instanceof SyntaxError ? 'Invalid JSON file.' : reason instanceof Error ? reason.message : 'Cannot read backup.')
          } finally { setReading(false) }
        }} />
      </label>
    </section>
    <p>Import and export limits are 25 MiB, 50,000 records, 1,000 fields per event or template and 100,000 characters per string.</p>
    {failure && !preview && <p role="alert">{failure}</p>}
    {preview && <Dialog title="Replace entire workspace?" busy={busy} cancel={cancel}>
      <p className="confirmation">{preview.name} contains {preview.cases} cases, {preview.nodes} events and {preview.queries} global queries.
        This permanently replaces all local cases, evidence, definitions and templates and clears undo history.</p>
      {backup}
      {(failure || error) && <p role="alert">{failure || error}</p>}
      <footer><Button data-focus disabled={busy} onClick={cancel}>Cancel</Button>
        <Button primary disabled={busy} onClick={() => workspace.restoreBackup(preview.json)}>Replace workspace</Button>
      </footer>
    </Dialog>}
  </div></div>
}
